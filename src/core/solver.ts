import { applyMotion, initialCursor, isSticky, samePos, type CursorState, type MotionCommand, type MotionName } from './motions';
import type { Key, Level, Pos } from './types';

export interface Solution {
  keys: Key[];
  length: number;
  /** True when the search was exhaustive, so no shorter path exists with these commands. */
  proven: boolean;
}

export const MOTIONS: readonly MotionName[] = ['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E', '0', '^', '$', 'gg', 'G', '{', '}', '%', ';', ',', 'n', '*', '#', 'ge', 'gE', '_', '+', '-', '|', '<C-d>', '<C-u>', '<C-o>', '<C-i>', 'gd'];
export const FINDS = ['f', 'F', 't', 'T'] as const;
/** Motions where a count equals repeating the motion. */
export const REPEATABLE: ReadonlySet<MotionName> = new Set(['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E', 'ge', 'gE', '{', '}']);

export function motionKeys(cmd: MotionCommand): Key[] {
  const count = cmd.count !== undefined ? [...String(cmd.count)] : [];
  let body: Key[];
  if (cmd.motion === 'gg') body = ['g', 'g'];
  else if (cmd.motion === 'ge' || cmd.motion === 'gE' || cmd.motion === 'gd') body = ['g', cmd.motion[1]!];
  else if (cmd.motion === '/') body = ['/', ...[...(cmd.pattern ?? '')].map((c) => (c === ' ' ? '<Space>' : c)), '<CR>'];
  else if (cmd.char !== undefined) body = [cmd.motion, cmd.char === ' ' ? '<Space>' : cmd.char];
  else body = [cmd.motion];
  return [...count, ...body];
}

// The same text is searched many times (every round on it, every try): one frozen copy each.
const frozen = new WeakMap<readonly string[], readonly string[]>();
function frozenText(lines: readonly string[]): readonly string[] {
  let f = frozen.get(lines);
  if (!f || f.length !== lines.length || f.some((l, i) => l !== lines[i])) frozen.set(lines, (f = Object.freeze([...lines])));
  return f;
}

/** motionKeys(cmd).length, without building the keys. */
function keyCount(cmd: MotionCommand): number {
  const count = cmd.count !== undefined ? String(cmd.count).length : 0;
  if (cmd.motion === '/') return count + 2 + [...(cmd.pattern ?? '')].length;
  if (cmd.char !== undefined) return count + 2;
  return count + (cmd.motion === 'gg' || cmd.motion === 'ge' || cmd.motion === 'gE' || cmd.motion === 'gd' ? 2 : 1);
}

interface Options {
  /** Extra `/` patterns to try (search is never proven shortest). */
  searchPatterns?: readonly string[];
  maxStates?: number;
  /** Give up on paths longer than this many keys (null result, quickly). */
  maxCost?: number;
  /** Only paths that begin with this motion. */
  first?: MotionCommand;
  /** Internal: called for each settled state in cost order; 'stop' ends the search. */
  visit?: (pos: Pos, cost: number, path: () => Key[]) => 'go' | 'stop';
}

/** A path that ends where finishing costs least: `finish` gives the extra keys at a position, or null where it cannot finish. */
export interface FinishSolution {
  /** The motion keys. */
  keys: Key[];
  at: Pos;
  /** Motion keys plus the finish cost. */
  total: number;
  proven: boolean;
}

/**
 * The cheapest motion path plus finish (edit rounds: move, then an edit whose
 * length depends on where it starts). Same search as `solveShortest` with no goals.
 */
export function solveToFinish(
  lines: readonly string[],
  start: Pos,
  finish: (p: Pos) => number | null,
  allowed: readonly string[],
  opts: Options = {},
): FinishSolution | null {
  let found: FinishSolution | null = null;
  solveShortest(lines, start, [], allowed, { ...opts, visit: (pos, cost, path) => {
    if (found && cost >= found.total) return 'stop';
    const f = finish(pos);
    if (f !== null && (!found || cost + f < found.total)) found = { keys: path(), at: { line: pos.line, ch: pos.ch }, total: cost + f, proven: true };
    return 'go';
  } });
  return found;
}

/**
 * Dijkstra over (line, ch, remembered column, last f/t search, last / search, goal index).
 * Edge cost = keys typed, including count digits. Commands are single motions,
 * optionally with a count. Without `/`, the search is exhaustive.
 */
export function solveShortest(
  lines: readonly string[],
  start: Pos,
  goals: readonly Pos[],
  allowed: readonly string[],
  opts: Options = {},
): Solution | null {
  if (goals.length === 0 && !opts.visit) return { keys: [], length: 0, proven: true };
  // A frozen copy lets the motions cache what they work out about this text (stage 72).
  if (!Object.isFrozen(lines)) lines = frozenText(lines);
  const A = new Set(allowed);
  const counts = A.has('count');
  const useFind = A.has(';') || A.has(',');
  const useSearch = A.has('n');
  const searchKey = (s: CursorState) => (useSearch ? `${s.lastSearch ?? ''}${s.searchBack ? '<' : '>'}${s.searchIgnoreCase ? 'i' : ''}` : '');
  // Where Ctrl-o and Ctrl-i would go depends on every jump so far: far too many states to try them all.
  // Paths that differ only in jumps from places away from the targets count as the same, so the
  // answer is good but not proven.
  const useJumps = A.has('<C-o>') || A.has('<C-i>');
  const goalLines = new Set(goals.map((g) => g.line));
  const jumpKey = ({ jumps }: CursorState) =>
    useJumps ? `${jumps.marks.map((m) => (goalLines.has(m.line) ? `${m.line}:${m.ch}` : '')).join(' ')}@${jumps.at}` : '';
  const maxStates = opts.maxStates ?? 400_000;
  const docChars = [...new Set(lines.join(''))];

  // A state's key is a number (stage 72: string keys were a third of the time). The parts kept only
  // with some commands (last f/t, last search, jumps) become a small id: the find as a number, the rest
  // by a table, so a state is the same key exactly when the old string key was the same.
  const findChars = new Map(docChars.map((c, i) => [c, i + 1]));
  const findPart = (s: CursorState) => {
    if (!useFind) return 0;
    const f = s.lastFind;
    let c = findChars.get(f.char);
    if (c === undefined) {
      c = findChars.size + 1;
      findChars.set(f.char, c);
    }
    return ((f.forward ? 1 : 0) * 3 + f.increment + 1) * 1024 + c;
  };
  const useText = useSearch || useJumps;
  const texts = new Map<string, number>();
  const maxLen = Math.max(1, ...lines.map((l) => l.length));
  // lastHPos: '-' when not kept, Infinity after $, else the column (at least -1; | with a count goes to 199).
  const HB = Math.max(maxLen, 200) + 4;
  const PB = (maxLen + 1) * HB * lines.length * (goals.length + 1);
  const hpOf = (s: CursorState) => (!isSticky(s) ? 0 : s.lastHPos === Infinity ? 1 : s.lastHPos + 3);
  /** The key, or -1 for a state never seen (its text part has no id yet). */
  const keyOf = (s: CursorState, goal: number, add = false): number => {
    let extra = findPart(s);
    if (useText) {
      const t = `${extra},${searchKey(s)},${jumpKey(s)}`;
      let id = texts.get(t);
      if (id === undefined) {
        if (!add) return -1;
        id = texts.size;
        texts.set(t, id);
      }
      extra = id;
    }
    return extra * PB + ((goal * lines.length + s.line) * (maxLen + 1) + s.ch) * HB + hpOf(s);
  };

  // Worked out once per search, in the same order as before (the order decides which of two equal paths is kept).
  const moves = MOTIONS.filter((m) => A.has(m));
  const finds = FINDS.filter((f) => A.has(f));
  const lineChars: string[][] = [];
  // Each edge carries the state it leads to, so no motion is computed twice.
  type Edge = { cmd: MotionCommand; ns: CursorState };
  const edges = (s: CursorState, budget: number): Edge[] => {
    const out: Edge[] = [];
    const line = lines[s.line]!;
    for (const m of moves) {
      let prev = applyMotion(lines, s, { motion: m });
      out.push({ cmd: { motion: m }, ns: prev });
      if (!counts || m === '0' || m === '%' || m === '<C-d>' || m === '<C-u>' || m === 'gd') continue;
      const limit = m === 'j' || m === 'k' || m === 'gg' || m === 'G' || m === '$' || m === '+' || m === '-' || m === '_' ? lines.length : 200;
      const step = REPEATABLE.has(m);
      // Searches wrap around: once a count lands where one search did, every larger count repeats an
      // earlier place for at least as many keys, so none of them can be on a shortest path (stage 72).
      const wraps = m === 'n' || m === '*' || m === '#';
      const once = prev;
      for (let k = m === 'G' ? 1 : 2; k <= limit; k++) {
        // Longer counts cost more digits: past the budget none of them can be used.
        if (String(k).length + m.length > budget) break;
        // A count on these motions is the same as pressing them k times (checked in tests).
        const r = step ? applyMotion(lines, prev, { motion: m }) : applyMotion(lines, s, { motion: m, count: k });
        if (m !== 'G' && m !== 'gg' && samePos(r, prev)) break;
        if (wraps && samePos(r, once)) break;
        out.push({ cmd: { motion: m, count: k }, ns: r });
        prev = r;
      }
    }
    for (const f of finds) {
      const chars = useFind ? docChars : (lineChars[s.line] ??= [...new Set(line)]);
      for (const c of chars) {
        // A find that does not move only resets ; and , which is never cheaper than finding later.
        let prev = applyMotion(lines, s, { motion: f, char: c });
        if (samePos(prev, s)) continue;
        out.push({ cmd: { motion: f, char: c }, ns: prev });
        if (!counts) continue;
        for (let k = 2; k <= line.length; k++) {
          if (String(k).length + 2 > budget) break;
          const r = applyMotion(lines, s, { motion: f, char: c, count: k });
          if (samePos(r, prev) || samePos(r, s)) break;
          out.push({ cmd: { motion: f, char: c, count: k }, ns: r });
          prev = r;
        }
      }
    }
    if (A.has('/')) {
      for (const p of opts.searchPatterns ?? []) {
        const cmd: MotionCommand = { motion: '/', pattern: p };
        out.push({ cmd, ns: applyMotion(lines, s, cmd) });
      }
    }
    return out;
  };

  // Bucket queue: costs are small integers.
  const buckets: { s: CursorState; goal: number; key: number }[][] = [];
  const dist = new Map<number, number>();
  const parent = new Map<number, { prev: number; cmd: MotionCommand } | null>();
  const s0 = opts.first ? applyMotion(lines, initialCursor(start), opts.first) : initialCursor(start);
  const firstKeys = opts.first ? motionKeys(opts.first) : [];
  const k0 = keyOf(s0, 0, true);
  dist.set(k0, firstKeys.length);
  parent.set(k0, null);
  buckets[firstKeys.length] = [{ s: s0, goal: 0, key: k0 }];
  let exceeded = false;

  const maxCost = opts.maxCost ?? Infinity;
  for (let cost = 0; cost < buckets.length && cost <= maxCost; cost++) {
    const bucket = buckets[cost];
    if (!bucket) continue;
    for (let bi = 0; bi < bucket.length; bi++) {
      const { s, goal, key } = bucket[bi]!;
      if (dist.get(key) !== cost) continue;
      const pathTo = () => {
        const cmds: MotionCommand[] = [];
        let at: number | undefined = key;
        for (;;) {
          const p = parent.get(at!);
          if (!p) break;
          cmds.push(p.cmd);
          at = p.prev;
        }
        cmds.reverse();
        return [...firstKeys, ...cmds.flatMap(motionKeys)];
      };
      if (opts.visit) {
        if (opts.visit(s, cost, pathTo) === 'stop') return null;
      } else if (goal === goals.length) {
        const keys = pathTo();
        return { keys, length: keys.length, proven: !exceeded && !A.has('/') && !useJumps };
      }
      for (const { cmd, ns } of edges(s, maxCost - cost)) {
        const ng = goal < goals.length && samePos(ns, goals[goal]!) ? goal + 1 : goal;
        let nk = keyOf(ns, ng);
        const nc = cost + keyCount(cmd);
        if (nc > maxCost) continue;
        const old = nk < 0 ? undefined : dist.get(nk);
        if (old !== undefined && old <= nc) continue;
        if (dist.size > maxStates) {
          exceeded = true;
          continue;
        }
        if (nk < 0) nk = keyOf(ns, ng, true);
        dist.set(nk, nc);
        parent.set(nk, { prev: key, cmd });
        (buckets[nc] ??= []).push({ s: ns, goal: ng, key: nk });
      }
    }
  }
  return null;
}

/** Search patterns worth trying for a level: short substrings starting at each goal. */
export function goalPatterns(lines: readonly string[], goals: readonly Pos[]): string[] {
  const out = new Set<string>();
  for (const g of goals) {
    const line = lines[g.line]!;
    for (let len = 1; len <= 4 && g.ch + len <= line.length; len++) {
      const p = line.slice(g.ch, g.ch + len);
      if (/^[\w ]+$/.test(p) && !p.endsWith(' ')) out.add(p);
    }
  }
  return [...out];
}

export function solveLevel(level: Level): Solution | null {
  if (level.kind !== 'move') return null;
  return solveShortest(level.text, level.start, level.goals, level.allowed, {
    searchPatterns: goalPatterns(level.text, level.goals),
    // With / or Ctrl-o the answer is never proven, so a smaller search is enough for a "best known".
    ...(level.allowed.includes('/') || level.allowed.includes('<C-o>') ? { maxStates: 100_000 } : {}),
  });
}
