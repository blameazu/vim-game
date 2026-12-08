import { describe, expect, it } from 'vitest';
import { GOLF_AFTER, GOLF_SEEDS, GOLF_TARGETS, golfDate, golfForDate, golfFromId, golfId, golfSeedFor, makeGolf } from './golf';
import { makeKata } from './kata';
import { simulate } from '../core/motions';
import { goalProgress } from '../core/goals';
import { gateAccepts } from './checkLevel';
import { levelById } from './index';
import { golfResult, golfShareText } from '../core/golf';
import { addDays } from '../core/daily';
import { solveShortest } from '../core/solver';
import { emptySave } from '../core/storage';
import type { PlayRecord } from '../core/types';

describe('daily shortest', () => {
  it('opens after a real level and has a pool of at least 30 puzzles', () => {
    expect(levelById(GOLF_AFTER)).toBeDefined();
    expect(GOLF_SEEDS.length).toBeGreaterThanOrEqual(30);
  });

  // The generator proved every path shortest; here each one must still reach the five targets on its last key.
  it('every pool path reaches all targets with allowed commands only', () => {
    for (const seed of GOLF_SEEDS) {
      const level = makeGolf('2026-12-08', seed);
      expect(level.goals).toHaveLength(GOLF_TARGETS);
      const keys = level.best.keys;
      expect(level.best.proven).toBe(true);
      expect(gateAccepts(level, keys), `seed ${seed}`).toBeNull();
      const progress = goalProgress(level, simulate(level.text, level.start, keys));
      expect(progress.at(-1), `seed ${seed} reaches every target`).toBe(GOLF_TARGETS);
      expect(progress.at(-2) ?? 0, `seed ${seed} ends on the last key`).toBeLessThan(GOLF_TARGETS);
      expect(level.intro[0]!.en).toContain(`${keys.length} keys`);
    }
  });

  // Proof takes seconds per puzzle; the generator proved all of them, so re-check one.
  it('the stored path of the first puzzle is the proven shortest', () => {
    const level = makeGolf('2026-12-08', GOLF_SEEDS[0]!);
    const solved = solveShortest(level.text, level.start, level.goals, level.allowed)!;
    expect(solved.proven).toBe(true);
    expect(level.best.keys.length).toBe(solved.length);
  }, 180_000);

  it('puzzles never repeat a kata round', () => {
    const golf = makeGolf('2026-12-08', GOLF_SEEDS[0]!);
    const kata = makeKata('jumps', GOLF_SEEDS[0]!).level;
    expect(golf.goals).not.toEqual(kata.goals);
  });

  it('one puzzle a day, the same for everyone, no repeat within the pool', () => {
    const start = '2026-12-01';
    const seen = new Set<number>();
    for (let i = 0; i < GOLF_SEEDS.length; i++) seen.add(golfSeedFor(addDays(start, i)));
    expect(seen.size).toBe(GOLF_SEEDS.length);
    expect(golfForDate('2026-12-08')).toBe(golfForDate('2026-12-08'));
    expect(golfFromId(golfId('2026-12-08'))).toBe(golfForDate('2026-12-08'));
    expect(golfDate('golf-2026-12-08')).toBe('2026-12-08');
    expect(golfDate('golf-x')).toBeNull();
    expect(golfFromId('kata-jumps-1')).toBeUndefined();
  });

  it('result and share text', () => {
    const rec = (keys: number, date: string, completed = true): PlayRecord => ({
      levelId: golfId(date),
      levelVersion: 1,
      startedAt: `${date}T12:00:00.000Z`,
      hintsUsed: 0,
      keys: Array.from({ length: keys }, (_, i) => ({ key: 'w', t: i })),
      totalKeys: keys,
      stars: 1,
      completed,
      mode: { kind: 'golf', date },
    });
    const save = { ...emptySave(), records: [rec(14, '2026-12-08'), rec(11, '2026-12-08'), rec(5, '2026-12-08', false), rec(3, '2026-12-07')] };
    const r = golfResult(save, '2026-12-08');
    expect(r.tries).toBe(2);
    expect(r.best?.totalKeys).toBe(11);
    const url = 'https://example.test/';
    expect(golfShareText({ date: '2026-12-08', keys: 11, shortest: 9, tries: 2, url })).toBe(
      'Vim Path Coach daily shortest 2026-12-08\n11 keys (+2, shortest 9) · 2 tries\nhttps://example.test/',
    );
    expect(golfShareText({ date: '2026-12-08', keys: 9, shortest: 9, tries: 1, url })).toContain('9 keys (✓ shortest, shortest 9) · 1 try');
  });
});
