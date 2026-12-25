import { BY_NUMBER, splitCommands } from './commands';
import type { Key, Level } from './types';

/**
 * Two commands that are easily mixed up: what the player pressed, and the command that fits better here. The result
 * screen compares them, because knowing what a command does is not yet knowing when to choose it.
 */
export type InsteadId =
  | 'appendEnd' | 'insertStart' | 'openLine' | 'restOfLine' | 'changeRest' | 'wholeLine' | 'lineGone' | 'lineStays'
  | 'wordInside' | 'inside' | 'paragraphInside' | 'stopBefore' | 'oneLetter' | 'append'
  | 'bigWord' | 'wordEnd' | 'sameLetter' | 'sameSearch' | 'wordHere' | 'nextMatch'
  | 'everyLine' | 'linesWith' | 'macro' | 'sameKeys' | 'onEachLine' | 'justRepeat' | 'sameChange';

export interface Instead {
  id: InsteadId;
  /** The command that fits better, as the levels name it. */
  better: string;
  /** What the player pressed for it, command by command, without the text they typed. */
  mine: string[];
}

interface Use {
  parts: readonly string[];
  keys: Key[];
  /** All keys from here up to the next command: the typed text and its <Esc>, or a search. */
  rest: Key[];
}

interface Rule {
  id: InsteadId;
  better: readonly string[];
  /** The keys that show it, from this command on, or null. */
  find: (at: number, uses: readonly Use[], better: string, level: Level) => string[] | null;
}

const is = (use: Use | undefined, ...names: string[]): use is Use => use?.parts.length === 1 && names.includes(use.parts[0]!);
const verb = (use: Use | undefined, verbs: readonly string[], motions: readonly string[]): use is Use =>
  use?.parts.length === 2 && verbs.includes(use.parts[0]!) && motions.includes(use.parts[1]!);
const shown = (...uses: readonly Use[]): string[] => uses.map((u) => u.keys.join(''));
/** What `.` would repeat. */
const changes = (use: Use): boolean => use.rest.includes('<Esc>') || ['x', 'X', 'dd', 'D', 'J', 'p', 'P', '~', 'r', 'd'].includes(use.parts[0]!);
const same = (a: Use, b: Use): boolean => a.keys.join() === b.keys.join() && a.rest.join() === b.rest.join();
const typed = (use: Use): Key[] => use.rest.filter((k) => k !== '<Esc>');

const MORE_CHANGES = new Set(['>>', '<<', '>', '<', '=', '==', '.', '@', '@@', '@:', '&', 'g~', 'g~~', 'gu', 'guu', 'gU', 'gUU', '<C-a>', '<C-x>', ':s', ':%s', ':norm', ':g', ':v', ':sort', BY_NUMBER]);
const canUndo = (use: Use): boolean => changes(use) || use.parts.some((p) => MORE_CHANGES.has(p));
/** The commands without those that `u` took back. A redo brings the last one back. */
function withoutUndone(uses: readonly Use[]): Use[] {
  const kept: Use[] = [];
  const undone: Use[] = [];
  for (const use of uses) {
    const step = use.parts.at(-1);
    if (step !== 'u' && step !== '<C-r>') {
      kept.push(use);
      continue;
    }
    for (let n = Number.parseInt(use.keys.join(''), 10) || 1; n > 0; n--) {
      if (step === '<C-r>') kept.push(...undone.splice(-1));
      else undone.push(...kept.splice(kept.map(canUndo).lastIndexOf(true) >>> 0, 1));
    }
  }
  return kept;
}

/** The letter a text object ends at, for a player who changed up to it. */
const CLOSING: Record<string, string> = { 'i"': '"', "i'": "'", 'i`': '`', 'i(': ')', 'i[': ']', 'i{': '}', 'i<': '>', it: '<' };

/** The command `count` times or more, as one of them. */
const often = (count: number, test: (use: Use) => boolean) => (at: number, uses: readonly Use[]): string[] | null =>
  test(uses[at]!) && uses.filter(test).length >= count ? shown(uses[at]!) : null;
/** The same command this many times in a row. */
const inARow = (count: number, name: string) => (at: number, uses: readonly Use[]): string[] | null =>
  Array.from({ length: count }, (_, i) => uses[at + i]).every((u) => is(u, name)) ? shown(uses[at]!) : null;

/** In order: a pair further up is the more exact one. What each says must be true from the player's own keys alone. */
const RULES: readonly Rule[] = [
  { id: 'appendEnd', better: ['A'], find: (i, u) => (is(u[i], '$') && is(u[i + 1], 'a') ? shown(u[i], u[i + 1] as Use) : null) },
  {
    id: 'insertStart',
    better: ['I'],
    // 0 goes to the first letter only where nothing is indented.
    find: (i, u, _, level) => ((is(u[i], '^') || (is(u[i], '0') && !level.text.some((l) => /^\s/.test(l)))) && is(u[i + 1], 'i') ? shown(u[i]!, u[i + 1]!) : null),
  },
  { id: 'openLine', better: ['o'], find: (i, u) => (is(u[i], 'A') && u[i]!.rest[0] === '<CR>' ? [...shown(u[i]!), '<CR>'] : null) },
  { id: 'openLine', better: ['O'], find: (i, u) => (is(u[i], 'k') && is(u[i + 1], 'o') ? shown(u[i], u[i + 1] as Use) : null) },
  { id: 'changeRest', better: ['C'], find: (i, u) => ((is(u[i], 'D') || verb(u[i], ['d'], ['$'])) && is(u[i + 1], 'a', 'A') ? shown(u[i]!, u[i + 1]!) : verb(u[i], ['c'], ['$']) ? shown(u[i]) : null) },
  { id: 'restOfLine', better: ['D'], find: (i, u) => (verb(u[i], ['d'], ['$']) ? shown(u[i]) : null) },
  { id: 'wholeLine', better: ['cc', 'S'], find: (i, u) => (is(u[i], 'dd') && is(u[i + 1], 'O', 'o') ? shown(u[i], u[i + 1] as Use) : is(u[i], '^', '0') && (is(u[i + 1], 'C') || verb(u[i + 1], ['c'], ['$'])) ? shown(u[i]!, u[i + 1]!) : null) },
  { id: 'lineStays', better: ['D', 'C'], find: (i, u) => (is(u[i], 'dd') && is(u[i + 1], 'O', 'o') ? shown(u[i], u[i + 1] as Use) : null) },
  { id: 'lineGone', better: ['dd'], find: (i, u) => (is(u[i], '0', '^') && (is(u[i + 1], 'D') || verb(u[i + 1], ['d'], ['$'])) ? shown(u[i]!, u[i + 1]!) : null) },
  { id: 'wordInside', better: ['iw', 'aw'], find: (i, u) => (is(u[i], 'b') && verb(u[i + 1], ['c', 'd', 'y'], ['w', 'e']) ? shown(u[i], u[i + 1] as Use) : null) },
  {
    id: 'inside',
    better: Object.keys(CLOSING),
    find: (i, u, better) => (verb(u[i], ['c', 'd', 'y'], ['t']) && u[i].keys.at(-1) === CLOSING[better] ? shown(u[i]) : null),
  },
  { id: 'paragraphInside', better: ['ip', 'ap'], find: (i, u) => (is(u[i], '{') && (verb(u[i + 1], ['c', 'd', 'y', '='], ['}']) || (is(u[i + 1], 'V') && is(u[i + 2], '}'))) ? shown(u[i], u[i + 1]!, ...(is(u[i + 2], '}') ? [u[i + 2]!] : [])) : null) },
  // cf, takes the comma too, and the player typed it once more.
  { id: 'stopBefore', better: ['t'], find: (i, u) => (verb(u[i], ['c'], ['f']) && typed(u[i]).at(-1) === u[i].keys.at(-1) ? shown(u[i]) : null) },
  {
    id: 'oneLetter',
    better: ['r'],
    find: (i, u) => (is(u[i], 's') && typed(u[i]).length === 1 ? shown(u[i]) : is(u[i], 'x') && is(u[i + 1], 'i') && typed(u[i + 1] as Use).length === 1 ? shown(u[i], u[i + 1] as Use) : null),
  },
  { id: 'append', better: ['a'], find: (i, u) => (is(u[i], 'l') && is(u[i + 1], 'i') ? shown(u[i], u[i + 1] as Use) : null) },
  { id: 'nextMatch', better: ['gn'], find: (i, u) => (is(u[i], 'n') && is(u[i + 1], '.') ? shown(u[i], u[i + 1] as Use) : null) },
  { id: 'wordHere', better: ['*', '#'], find: (i, u) => (is(u[i], '/', '?') ? shown(u[i]) : null) },
  {
    id: 'sameSearch',
    better: ['n'],
    find: (i, u) => (is(u[i], '/', '?') && u.slice(i + 1).some((x) => same(x, u[i]!)) ? shown(u[i]) : null),
  },
  { id: 'sameLetter', better: [';'], find: (i, u) => (is(u[i], 'f', 'F', 't', 'T') && u[i + 1]?.keys.join() === u[i].keys.join() ? shown(u[i], u[i + 1]!) : null) },
  ...(['W', 'B', 'E'] as const).map((b): Rule => ({ id: 'bigWord', better: [b], find: inARow(3, b.toLowerCase()) })),
  { id: 'wordEnd', better: ['ge'], find: (i, u) => (is(u[i], 'b') && is(u[i + 1], 'e') ? shown(u[i], u[i + 1] as Use) : null) },
  { id: 'everyLine', better: [':%s'], find: often(2, (u) => u.parts.at(-1) === ':s') },
  { id: 'linesWith', better: [':g', ':v'], find: often(3, (u) => is(u, 'dd')) },
  { id: 'onEachLine', better: [':norm'], find: often(3, (u) => is(u, '.')) },
  { id: 'macro', better: ['q'], find: often(3, (u) => is(u, '.')) },
  { id: 'sameKeys', better: ['q'], find: (i, u) => (u[i]!.rest.includes('<Esc>') && u.filter((x) => same(x, u[i]!)).length >= 3 ? shown(u[i]!) : null) },
  { id: 'justRepeat', better: ['.'], find: often(1, (u) => is(u, 'q')) },
  // Only when nothing else was changed in between: `.` would repeat that one.
  {
    id: 'sameChange',
    better: ['.'],
    find: (i, u) => {
      const next = u.slice(i + 1).find(changes);
      return changes(u[i]!) && next && same(next, u[i]!) ? shown(u[i]!) : null;
    },
  },
];

/**
 * The best pair for a finished level: the recommended way uses `better`, the player did not, and pressed something
 * else for it. `first` are the commands to look at first, such as the one the level teaches.
 */
export function insteadOf(level: Level, played: readonly Key[], first: readonly string[] = []): Instead | null {
  const commands = splitCommands(played);
  const used = new Set(commands.flatMap((c) => c.parts));
  // What the player took back is not what they did: a second try after u is no repetition.
  const uses = withoutUndone(commands.map((c, i): Use => ({ parts: c.parts, keys: played.slice(c.from, c.to), rest: played.slice(c.to, commands[i + 1]?.from ?? played.length) })));
  const missing = [...new Set(splitCommands(level.recommended.keys).flatMap((c) => c.parts))].filter((c) => !used.has(c));
  for (const better of [...first.filter((c) => missing.includes(c)), ...missing])
    for (const rule of RULES) {
      if (!rule.better.includes(better)) continue;
      for (const i of uses.keys()) {
        const mine = rule.find(i, uses, better, level);
        if (mine) return { id: rule.id, better, mine };
      }
    }
  return null;
}
