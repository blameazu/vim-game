import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import type { MoveLevel } from './types';
import { newlyMatched, nextStreak, recommendedLegs, streakNote } from './feel';

describe('feel', () => {
  it('splits every recommended path into one leg per target, using all its keys', () => {
    for (const l of LEVELS.filter((x): x is MoveLevel => x.kind === 'move')) {
      const legs = recommendedLegs(l);
      expect(legs.length, l.id).toBe(l.goals.length);
      expect(legs.every((n) => n > 0), l.id).toBe(true);
      expect(legs.reduce((a, b) => a + b, 0), l.id).toBe(l.recommended.keys.length);
    }
  });
  it('keeps the streak while no key is wasted, and starts over after one', () => {
    expect(nextStreak(0, 2, 2)).toBe(1);
    expect(nextStreak(3, 1, 2)).toBe(4);
    expect(nextStreak(3, 3, 2)).toBe(0);
  });
  it('raises the note with the streak, up to a limit that is not shrill', () => {
    for (let n = 1; n <= 14; n++) expect(streakNote(n)).toBeGreaterThan(streakNote(n - 1));
    expect(streakNote(500)).toBe(streakNote(14));
    expect(streakNote(500)).toBeLessThan(3600);
    expect(streakNote(-1)).toBe(streakNote(0));
  });
  it('finds the lines a change made right', () => {
    expect(newlyMatched(['a', 'x'], ['a', 'b'], ['a', 'b'])).toEqual([1]);
    expect(newlyMatched(['a', 'b'], ['a', 'b'], ['a', 'b'])).toEqual([]);
    // Deleting an extra line moves the lines after it into place.
    expect(newlyMatched(['x', 'a', 'b'], ['a', 'b'], ['a', 'b'])).toEqual([0, 1]);
  });
});
