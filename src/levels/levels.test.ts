import { describe, expect, it } from 'vitest';
import { LEVELS } from './index';
import { simulate, samePos } from '../core/motions';
import { solveLevel } from '../core/solver';
import { CommandGate } from '../core/commands';

describe('level data', () => {
  it('has unique ids', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
  });

  for (const level of LEVELS) {
    describe(level.id, () => {
      it('has valid start and goals', () => {
        const inside = (p: { line: number; ch: number }) =>
          p.line >= 0 && p.line < level.text.length && p.ch >= 0 && p.ch < level.text[p.line]!.length;
        expect(inside(level.start)).toBe(true);
        expect(level.goals.length).toBeGreaterThan(0);
        level.goals.forEach((g, i) => {
          expect(inside(g), `goal ${i + 1} is on a character`).toBe(true);
          expect(level.text[g.line]![g.ch], `goal ${i + 1} is not a space`).not.toBe(' ');
          const prev = i === 0 ? level.start : level.goals[i - 1]!;
          expect(samePos(g, prev), `goal ${i + 1} differs from the previous position`).toBe(false);
        });
        const keys = level.goals.map((g) => `${g.line},${g.ch}`);
        expect(new Set(keys).size, 'goals do not overlap').toBe(keys.length);
      });

      it('has a tutorial and a reason for the recommended path', () => {
        expect(level.intro.length).toBeGreaterThan(0);
        expect(level.recommended.reason.en.length).toBeGreaterThan(10);
      });

      it('recommended path uses only allowed commands', () => {
        const gate = new CommandGate(level.allowed);
        for (const k of level.recommended.keys) expect(gate.feed(k), k).toBe('accept');
      });

      it('recommended path finishes exactly on its last key', () => {
        const frames = simulate(level.text, level.start, level.goals, level.recommended.keys);
        expect(frames.at(-1)!.goalsDone).toBe(level.goals.length);
        expect(frames.at(-2)!.goalsDone).toBe(level.goals.length - 1);
      });

      it('the solver finds a proven shortest path no longer than the recommended one', () => {
        const s = solveLevel(level);
        expect(s).not.toBeNull();
        expect(s!.length).toBeLessThanOrEqual(level.recommended.keys.length);
        const frames = simulate(level.text, level.start, level.goals, s!.keys);
        expect(frames.at(-1)!.goalsDone).toBe(level.goals.length);
      });
    });
  }
});
