import { describe, expect, it } from 'vitest';
import { KATA_SETS, KATA_TARGETS, KATA_TEXTS, kataFromId, kataSeeds, makeKata, newKataSeed } from './kata';
import { KATA_POOL } from './kataPool';
import { simulate } from '../core/motions';
import { goalProgress } from '../core/goals';
import { solveShortest } from '../core/solver';
import { gateAccepts } from './checkLevel';
import { levelById } from './index';

describe('kata', () => {
  it('every set opens after a real level and has a pool', () => {
    for (const s of KATA_SETS) {
      expect(levelById(s.after), s.id).toBeDefined();
      expect(kataSeeds(s.id).length, s.id).toBeGreaterThanOrEqual(20);
    }
  });

  it('texts fit the editor and have no tabs or trailing spaces', () => {
    for (const t of KATA_TEXTS) for (const line of t) expect(line).toMatch(/^[^\t]*\S$|^$/);
  });

  it('the same seed gives the same kata, and ids round-trip', () => {
    const a = makeKata('lines', 3);
    expect(makeKata('lines', 3)).toEqual(a);
    expect(kataFromId(a.level.id)).toEqual(a);
    // The same object every time: a new level object would restart the game screen.
    expect(kataFromId(a.level.id)).toBe(kataFromId(a.level.id));
    expect(kataFromId('kata-nope-1')).toBeNull();
    expect(kataSeeds('lines')).toContain(newKataSeed('lines'));
    expect(newKataSeed('lines', 1)).not.toBe(1);
  });

  // Every stored path: reaches the four targets on its last key, with only the set's commands.
  for (const s of KATA_SETS) {
    it(`${s.id}: every pool path reaches all targets with allowed commands only`, () => {
      for (const seed of kataSeeds(s.id)) {
        const { level } = makeKata(s.id, seed);
        expect(level.goals).toHaveLength(KATA_TARGETS);
        const keys = level.recommended.keys;
        expect(gateAccepts(level, keys), `${s.id} ${seed}`).toBeNull();
        const progress = goalProgress(level, simulate(level.text, level.start, keys));
        expect(progress.at(-1), `${s.id} ${seed} reaches every target`).toBe(KATA_TARGETS);
        expect(progress.at(-2) ?? 0, `${s.id} ${seed} ends on the last key`).toBeLessThan(KATA_TARGETS);
      }
    });
  }

  // Proof is slow (seconds for f/t and counts), so re-check a few seeds; the generator checked all.
  for (const [set, seed] of [['lines', 1], ['lines', 2], ['lines', 3], ['finds', 2]] as const) {
    it(`${set} ${seed}: the stored path is the solver's proven shortest`, { timeout: 30_000 }, () => {
      const { level } = makeKata(set, seed);
      const solved = solveShortest(level.text, level.start, level.goals, level.allowed)!;
      expect(solved.proven).toBe(true);
      expect(level.recommended.keys.length).toBe(solved.length);
      expect(KATA_POOL[set]![seed]).toBeDefined();
    });
  }
});
