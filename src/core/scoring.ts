import type { LevelInfo } from './types';

/** The most keys that earn 3 stars: the recommended path, or the longest of the other sensible ways. */
export const parOf = (level: Pick<LevelInfo, 'par' | 'recommended'>): number => level.par ?? level.recommended.keys.length;

/** Using a hint caps the result at this many stars. */
export const HINT_STAR_CAP = 2;

/** Stars for a level. 0 means not finished. */
export function starsFor(completed: boolean, keyCount: number, recommendedCount: number, hintsUsed = 0): number {
  if (!completed) return 0;
  let stars = 1;
  if (keyCount <= recommendedCount) stars = 3;
  else if (keyCount <= recommendedCount * 1.5) stars = 2;
  return hintsUsed > 0 ? Math.min(stars, HINT_STAR_CAP) : stars;
}

/** Highest key count that still earns the given stars (for "next star" hints). */
export function keysForStars(stars: 2 | 3, recommendedCount: number): number {
  return stars === 3 ? recommendedCount : Math.floor(recommendedCount * 1.5);
}
