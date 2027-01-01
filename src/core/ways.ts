import { splitCommands } from './commands';
import type { EditLevel, Key, Level, Way } from './types';

/** Moving about, typing and undoing say nothing about which way the player chose. */
const COMMON = new Set(['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E', '0', '^', '$', 'f', 'F', 't', 'T', ';', ',', 'gg', 'G', '{', '}', '+', '-', 'count', 'i', 'a', 'A', 'I', 'u', '<Esc>', '<C-r>']);

const toolsOf = (keys: readonly Key[]): Set<string> => new Set(splitCommands(keys).flatMap((c) => c.parts).filter((p) => !COMMON.has(p)));

/** How much two sets of commands have in common, from 0 to 1. */
function likeness(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  const shared = [...a].filter((x) => b.has(x)).length;
  return shared / Math.max(1, a.size + b.size - shared);
}

/** Below this the player went a way of their own. */
const ALIKE = 0.6;

/** The other sensible way the player went, or null when it was more like the recommended one, or like none. */
export function wayTaken(level: Pick<EditLevel, 'recommended' | 'ways'>, played: readonly Key[]): Way | null {
  const used = toolsOf(played);
  let best = likeness(used, toolsOf(level.recommended.keys));
  let taken: Way | null = null;
  for (const way of level.ways ?? []) {
    const like = likeness(used, toolsOf(way.keys));
    if (like >= ALIKE && like > best) {
      best = like;
      taken = way;
    }
  }
  return taken;
}

interface Command {
  keys: Key[];
  /** The keys without the text typed after them. */
  name: Key[];
}

/** Keys cut into commands, each with what is typed after it. */
function commandsOf(keys: readonly Key[]): Command[] {
  const uses = splitCommands(keys);
  return uses.map((c, i) => {
    const all = keys.slice(i === 0 ? 0 : c.from, uses[i + 1]?.from ?? keys.length);
    const last = c.parts.at(-1)!;
    return { keys: all, name: last === '/' || last === '?' ? all.slice(0, all.indexOf('<CR>') + 1) : keys.slice(c.from, c.to) };
  });
}

/** The recommended way and its longer form, cut where they part: a stretch of commands is the same in both, or differs. */
function pieces(short: readonly Key[], long: readonly Key[]): { short: Command[]; long: Command[]; same: boolean }[] {
  const a = commandsOf(short);
  const b = commandsOf(long);
  const same = (i: number, j: number) => a[i]!.keys.join('') === b[j]!.keys.join('');
  // The longest list of commands that both have from i and j on.
  const len = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i]![j] = same(i, j) ? 1 + len[i + 1]![j + 1]! : Math.max(len[i + 1]![j]!, len[i]![j + 1]!);
  const out: ReturnType<typeof pieces> = [];
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    const from = [i, j] as const;
    if (i < a.length && j < b.length && same(i, j)) {
      out.push({ short: [a[i++]!], long: [b[j++]!], same: true });
      continue;
    }
    while ((i < a.length || j < b.length) && !(i < a.length && j < b.length && same(i, j))) {
      if (j >= b.length || (i < a.length && len[i + 1]![j]! >= len[i]![j + 1]!)) i++;
      else j++;
    }
    const [x, y] = [a.slice(from[0], i), b.slice(from[1], j)];
    // As many commands on both sides: one stands for the other, and the player may have mixed them.
    if (x.length === y.length) x.forEach((c, n) => out.push({ short: [c], long: [y[n]!], same: false }));
    else out.push({ short: x, long: y, same: false });
  }
  return out;
}

const join = (commands: readonly Command[], part: keyof Command) => commands.flatMap((c) => c[part]);

/**
 * The places where the player used the longer, just as good keys of `level.alike`, when the rest was the recommended
 * way. Null for any other play.
 */
export function alikeTaken(level: Pick<Level, 'recommended' | 'alike'>, played: readonly Key[]): { mine: Key[]; recommended: Key[] }[] | null {
  if (!level.alike || played.length <= level.recommended.keys.length) return null;
  const parts = pieces(level.recommended.keys, level.alike);
  const fits = (at: number, keys: readonly Key[]) => keys.every((k, i) => played[at + i] === k);
  const walk = (n: number, at: number): { mine: Key[]; recommended: Key[] }[] | null => {
    const part = parts[n];
    if (!part) return at === played.length ? [] : null;
    const short = join(part.short, 'keys');
    const rest = fits(at, short) ? walk(n + 1, at + short.length) : null;
    const long = join(part.long, 'keys');
    if (rest || part.same || !fits(at, long)) return rest;
    const after = walk(n + 1, at + long.length);
    return after && [{ mine: join(part.long, 'name'), recommended: join(part.short, 'name') }, ...after];
  };
  const found = walk(0, 0);
  const once = new Set<string>();
  return found && found.filter((x) => !once.has(x.mine.join('')) && once.add(x.mine.join('')));
}
