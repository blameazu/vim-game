/** Stars for a finished level. 0 means not finished. */
export function starsFor(completed: boolean, keyCount: number, recommendedCount: number): number {
  if (!completed) return 0;
  if (keyCount <= recommendedCount) return 3;
  if (keyCount <= recommendedCount * 1.5) return 2;
  return 1;
}

/** Highest key count that still earns the given stars (for "next star" hints). */
export function keysForStars(stars: 2 | 3, recommendedCount: number): number {
  return stars === 3 ? recommendedCount : Math.floor(recommendedCount * 1.5);
}
