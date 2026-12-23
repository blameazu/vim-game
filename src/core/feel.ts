import type { MoveLevel } from './types';
import { goalProgress } from './goals';
import { simulate } from './motions';

export { streakNote } from './note';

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

/** Target lines that match now and did not before (edit levels), by index. */
export function newlyMatched(before: readonly string[], after: readonly string[], target: readonly string[]): number[] {
  const out: number[] = [];
  target.forEach((line, i) => {
    if (after[i] === line && before[i] !== line) out.push(i);
  });
  return out;
}
