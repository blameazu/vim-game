import { applyKey, initialCursor, samePos, type CursorState } from './motions';
import type { Key, Level, Pos } from './types';

/** Why the better path works. Each code maps to one short sentence in i18n. */
export type WhyCode = 'w' | 'b' | 'e' | 'dollar' | 'zero' | 'sticky' | 'wrapW' | 'direct';

export type CoachTip =
  | { kind: 'beat'; player: number; recommended: number; isShortest: boolean }
  | { kind: 'matched'; player: number; isShortest: boolean }
  | {
      kind: 'improve';
      /** 1-based target number. */
      goal: number;
      pattern: 'repeat' | 'backtrack' | 'generic';
      repeatKey?: Key;
      repeatCount?: number;
      playerKeys: Key[];
      betterKeys: Key[];
      why: WhyCode;
    };

export interface KeyRange {
  from: number; // index of first key (inclusive)
  to: number; // index after last key (exclusive)
}

export interface CoachReport {
  tip: CoachTip;
  /** Key ranges to highlight in the replays, when the tip is about one target. */
  playerRange?: KeyRange;
  betterRange?: KeyRange;
}

interface Step {
  key: Key;
  before: CursorState;
  after: Pos;
}

/** Split a key sequence into one segment per goal (keys pressed while that goal was current). */
export function segmentByGoal(level: Level, keys: readonly Key[]): { ranges: KeyRange[]; steps: Step[] } {
  let s = initialCursor(level.start);
  let goal = 0;
  let segStart = 0;
  const ranges: KeyRange[] = [];
  const steps: Step[] = [];
  keys.forEach((key, i) => {
    const before = s;
    s = applyKey(level.text, s, key);
    const after = { line: s.line, ch: s.ch };
    steps.push({ key, before, after });
    if (goal < level.goals.length && samePos(after, level.goals[goal]!)) {
      ranges.push({ from: segStart, to: i + 1 });
      segStart = i + 1;
      goal++;
    }
  });
  return { ranges, steps };
}

const STEP_KEYS = new Set(['h', 'j', 'k', 'l', 'w', 'b', 'e']);

function longestRun(keys: readonly Key[]): { key: Key; count: number } | null {
  let best: { key: Key; count: number } | null = null;
  let i = 0;
  while (i < keys.length) {
    let j = i;
    while (j < keys.length && keys[j] === keys[i]) j++;
    const key = keys[i]!;
    if (STEP_KEYS.has(key) && (!best || j - i > best.count)) best = { key, count: j - i };
    i = j;
  }
  return best;
}

function hasBacktrack(start: Pos, steps: readonly Step[]): boolean {
  const seen = new Set([`${start.line},${start.ch}`]);
  let prev = `${start.line},${start.ch}`;
  for (const st of steps) {
    const k = `${st.after.line},${st.after.ch}`;
    if (k !== prev && seen.has(k)) return true;
    seen.add(k);
    prev = k;
  }
  return false;
}

function explain(steps: readonly Step[]): WhyCode {
  const has = (k: Key) => steps.some((s) => s.key === k);
  if (steps.some((s) => (s.key === 'j' || s.key === 'k') && s.before.lastMotion === 'eol')) return 'sticky';
  if (steps.some((s) => s.key === 'w' && s.after.line !== s.before.line)) return 'wrapW';
  if (has('$')) return 'dollar';
  if (has('0')) return 'zero';
  if (has('e')) return 'e';
  if (has('w')) return 'w';
  if (has('b')) return 'b';
  return 'direct';
}

/**
 * Compare the player's keys with a better path and pick the single most useful tip.
 * `better` is normally the recommended path; `shortestLength` is the proven
 * shortest length, when known.
 */
export function coach(
  level: Level,
  playerKeys: readonly Key[],
  better: readonly Key[],
  shortestLength?: number,
): CoachReport {
  const p = playerKeys.length;
  const r = better.length;
  const isShortest = shortestLength !== undefined && p <= shortestLength;
  if (p < r) return { tip: { kind: 'beat', player: p, recommended: r, isShortest } };
  if (p === r) return { tip: { kind: 'matched', player: p, isShortest } };

  const mine = segmentByGoal(level, playerKeys);
  const ref = segmentByGoal(level, better);
  let focus = 0;
  let bestDiff = -Infinity;
  for (let g = 0; g < level.goals.length; g++) {
    const a = mine.ranges[g];
    const b = ref.ranges[g];
    if (!a || !b) continue;
    const diff = a.to - a.from - (b.to - b.from);
    if (diff > bestDiff) {
      bestDiff = diff;
      focus = g;
    }
  }
  const playerRange = mine.ranges[focus];
  const betterRange = ref.ranges[focus];
  if (!playerRange || !betterRange) {
    // Should not happen for finished levels; fall back to a whole-path tip.
    return {
      tip: {
        kind: 'improve',
        goal: 1,
        pattern: 'generic',
        playerKeys: [...playerKeys],
        betterKeys: [...better],
        why: explain(ref.steps),
      },
    };
  }

  const segKeys = playerKeys.slice(playerRange.from, playerRange.to);
  const segSteps = mine.steps.slice(playerRange.from, playerRange.to);
  const segStart = playerRange.from === 0 ? level.start : mine.steps[playerRange.from - 1]!.after;
  const run = longestRun(segKeys);
  const backtrack = hasBacktrack(segStart, segSteps);
  let pattern: 'repeat' | 'backtrack' | 'generic' = 'generic';
  if (run && run.count >= 4) pattern = 'repeat';
  else if (backtrack) pattern = 'backtrack';
  else if (run && run.count >= 3) pattern = 'repeat';

  return {
    tip: {
      kind: 'improve',
      goal: focus + 1,
      pattern,
      ...(pattern === 'repeat' && run ? { repeatKey: run.key, repeatCount: run.count } : {}),
      playerKeys: segKeys,
      betterKeys: better.slice(betterRange.from, betterRange.to),
      why: explain(ref.steps.slice(betterRange.from, betterRange.to)),
    },
    playerRange,
    betterRange,
  };
}
