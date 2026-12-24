/**
 * The searches endless practice builds rounds from, remembered (stage 78). Each search gives every place
 * reachable within MAX_PATH keys, the first time it settles, in the order the solver settles them, with the
 * cost and the path. A round is then picked from that list exactly as it was picked during the search, so a
 * remembered search gives the very same rounds (and the same daily set) as one done again.
 *
 * Searches can be done ahead in a worker (src/ui/prefetch.ts) and handed over with primeReach.
 */
import type { Key, Pos } from './types';
import { solveShortest } from './solver';
import type { MotionCommand } from './motions';

/** Longest shortest path a round may have. */
export const MAX_PATH = 8;
/** States one search may try. */
export const MAX_STATES = 80_000;

/** One place, the first time the search settled it. */
export interface Reached {
  line: number;
  ch: number;
  cost: number;
  keys: Key[];
}

export interface ReachJob {
  text: readonly string[];
  from: Pos;
  allowed: readonly string[];
  /** Only paths that begin with this motion (tied rounds). */
  first?: MotionCommand;
}

export const reachKey = (j: ReachJob) =>
  `${j.from.line},${j.from.ch}|${j.allowed.join(' ')}|${j.first ? `${j.first.motion}${j.first.char ?? ''}` : ''}|${j.text.join('\n')}`;

/** Places kept in all (a long text gives about 2,000 a search): about 20 MB at most. */
const LIMIT = 200_000;
let kept = 0;
const cache = new Map<string, readonly Reached[]>();
let recorder: ((key: string, r: readonly Reached[]) => void) | null = null;
/** Searches done, and of those, found already done (for tests and measuring). */
export const reachStats = { done: 0, hits: 0 };

/** Every search done from now on is also passed to `f` (the worker sends them to the page). */
export function recordReach(f: ((key: string, r: readonly Reached[]) => void) | null) {
  recorder = f;
}

/** A search done elsewhere (the worker): the same as doing it here. */
export function primeReach(key: string, r: readonly Reached[]) {
  if (cache.has(key)) return;
  remember(key, r);
}

export const hasReach = (key: string) => cache.has(key);

/** Forgets every search (tests). */
export function clearReach() {
  cache.clear();
  kept = 0;
}

/** Every place a round may start from when the first start does not suit the move (makeRound's other tries). */
export function spots(lines: readonly string[]): Pos[] {
  const out: Pos[] = [];
  lines.forEach((line, i) => {
    for (let ch = 0; ch < line.length; ch++) if (line[ch] !== ' ') out.push({ line: i, ch });
  });
  return out;
}

function remember(key: string, r: readonly Reached[]) {
  cache.set(key, r);
  kept += r.length;
  // The oldest go first.
  while (kept > LIMIT && cache.size > 1) {
    const [k, old] = cache.entries().next().value!;
    cache.delete(k);
    kept -= old.length;
  }
}

export function reach(j: ReachJob): readonly Reached[] {
  const key = reachKey(j);
  const had = cache.get(key);
  if (had) {
    reachStats.hits++;
    return had;
  }
  reachStats.done++;
  const out: Reached[] = [];
  const seen = new Set<number>();
  solveShortest(j.text, j.from, [], j.allowed, {
    maxStates: MAX_STATES,
    maxCost: MAX_PATH,
    ...(j.first ? { first: j.first } : {}),
    visit: (p, cost, path) => {
      const k = p.line * 100_000 + p.ch;
      if (seen.has(k)) return 'go';
      seen.add(k);
      out.push({ line: p.line, ch: p.ch, cost, keys: path() });
      return 'go';
    },
  });
  remember(key, out);
  recorder?.(key, out);
  return out;
}
