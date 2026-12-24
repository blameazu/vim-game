import { describe, expect, it } from 'vitest';
import { answerOf, paceOf, strugglesWith } from './answer';
import type { PlayRecord } from './types';

const play = (stars: number, keys: number, completed = true, more: Partial<PlayRecord> = {}): PlayRecord => ({
  levelId: 'a', levelVersion: 1, startedAt: '', hintsUsed: 0, completed, stars, totalKeys: keys, keys: Array.from({ length: keys }, (_, i) => ({ key: 'l', t: i * 200 })), ...more,
});
const left = (keys: number) => play(0, keys, false);

describe('answerOf', () => {
  it('a first finish is neither', () => {
    expect(answerOf(play(3, 6), undefined, [])).toEqual({ atLast: false, again: false });
    expect(answerOf(play(3, 6), undefined, [left(6), left(5)])).toEqual({ atLast: false, again: false });
  });
  it('three real tries before it: at last. A restart after a key or two is no try, nor is another level', () => {
    expect(answerOf(play(1, 6), undefined, [left(6), left(9), left(3)]).atLast).toBe(true);
    expect(answerOf(play(1, 6), undefined, [left(6), left(1), left(2), left(6)]).atLast).toBe(false);
    expect(answerOf(play(1, 6), undefined, [1, 2, 3].map(() => play(0, 6, false, { levelId: 'b' }))).atLast).toBe(false);
  });
  it('more stars count from when the stars last went up', () => {
    const best = { levelVersion: 1, stars: 2, keys: 8 };
    const tries = [left(6), left(6), left(6), play(2, 8), play(2, 8), play(2, 9)];
    expect(answerOf(play(3, 6), best, tries).atLast).toBe(false);
    expect(answerOf(play(3, 6), best, [...tries, play(2, 8)]).atLast).toBe(true);
  });
  it('done before with as few keys: again. Fewer keys are news, and so is a new version of the level', () => {
    const best = { levelVersion: 1, stars: 3, keys: 6 };
    expect(answerOf(play(3, 6), best, [play(3, 6)])).toEqual({ atLast: false, again: true });
    expect(answerOf(play(2, 9), best, [play(3, 6)]).again).toBe(true);
    expect(answerOf(play(3, 5), best, [play(3, 6)]).again).toBe(false);
    expect(answerOf(play(3, 6), { ...best, levelVersion: 0 }, []).again).toBe(false);
  });
});

it('the pace is the usual time between keys: one long thought does not count', () => {
  const run = play(3, 5);
  run.keys[4]!.t = 9000;
  expect(paceOf(run)).toBe(200);
  expect(paceOf(play(3, 1))).toBeGreaterThan(0);
});

describe('strugglesWith', () => {
  it('three tries without a finish, on a level never finished', () => {
    expect(strugglesWith('a', undefined, [left(6), left(1)])).toBe(false);
    expect(strugglesWith('a', undefined, [left(6), left(1), left(2)])).toBe(true);
    expect(strugglesWith('b', undefined, [left(6), left(1), left(2)])).toBe(false);
    expect(strugglesWith('a', { levelVersion: 1, stars: 1, keys: 9 }, [left(6), left(1), left(2), play(1, 9)])).toBe(false);
  });
});
