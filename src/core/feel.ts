import type { MoveLevel } from './types';
import { goalProgress } from './goals';
import { simulate } from './motions';

/**
 * Pure rules behind the feedback while playing (stage 32): which targets were
 * reached without a wasted key, and how sounds rise with the streak.
 */

/** Keys the recommended path uses for each target, counted from the target before it. */
export function recommendedLegs(level: MoveLevel): number[] {
  const progress = goalProgress(level, simulate(level.text, level.start, level.recommended.keys));
  let last = 0;
  return level.goals.map((_, i) => {
    const at = progress.findIndex((done) => done > i);
    const leg = at < 0 ? 0 : at - last;
    if (at >= 0) last = at;
    return leg;
  });
}

/** The streak after reaching a target: one more when no key was wasted, else it starts over. */
export function nextStreak(streak: number, usedKeys: number, recommendedKeys: number): number {
  return usedKeys <= recommendedKeys ? streak + 1 : 0;
}

/** Major pentatonic: any two notes sound fine together, so fast play never clashes. */
const STEPS = [0, 2, 4, 7, 9];
const BASE_HZ = 523.25; // C5
const TOP = 14;

/** The note for the nth success in a row (0 = the first). It rises, then stays at the top. */
export function streakNote(n: number): number {
  const i = Math.min(Math.max(0, Math.floor(n)), TOP);
  const semitones = 12 * Math.floor(i / STEPS.length) + STEPS[i % STEPS.length]!;
  return BASE_HZ * 2 ** (semitones / 12);
}

/** Target lines that match now and did not before (edit levels), by index. */
export function newlyMatched(before: readonly string[], after: readonly string[], target: readonly string[]): number[] {
  const out: number[] = [];
  target.forEach((line, i) => {
    if (after[i] === line && before[i] !== line) out.push(i);
  });
  return out;
}
