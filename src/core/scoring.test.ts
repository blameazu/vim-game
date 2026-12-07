import { describe, expect, it } from 'vitest';
import { keysForStars, starsFor } from './scoring';

describe('starsFor', () => {
  it('gives 0 stars when not finished', () => expect(starsFor(false, 3, 10)).toBe(0));
  it('gives 3 stars at or under the recommended count', () => {
    expect(starsFor(true, 10, 10)).toBe(3);
    expect(starsFor(true, 7, 10)).toBe(3);
  });
  it('gives 2 stars up to 1.5x', () => {
    expect(starsFor(true, 11, 10)).toBe(2);
    expect(starsFor(true, 15, 10)).toBe(2);
    expect(starsFor(true, 7, 5)).toBe(2); // 7 <= 7.5
  });
  it('gives 1 star above 1.5x', () => {
    expect(starsFor(true, 16, 10)).toBe(1);
    expect(starsFor(true, 8, 5)).toBe(1);
  });
  it('keysForStars matches starsFor', () => {
    for (const rec of [3, 5, 8, 9]) {
      expect(starsFor(true, keysForStars(2, rec), rec)).toBeGreaterThanOrEqual(2);
      expect(starsFor(true, keysForStars(2, rec) + 1, rec)).toBe(1);
      expect(starsFor(true, keysForStars(3, rec), rec)).toBe(3);
    }
  });
});
