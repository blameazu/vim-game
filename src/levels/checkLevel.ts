import { describe, expect, it } from 'vitest';
import { simulate, samePos } from '../core/motions';
import { goalProgress } from '../core/goals';
import { solveLevel } from '../core/solver';
import { alikeTaken, wayTaken } from '../core/ways';
import { parOf } from '../core/scoring';
import { gateAccepts } from '../core/verify';
export { gateAccepts };
import type { Level } from '../core/types';

/** Data checks shared by every level: main path, daily pool and real tasks. */
export function checkLevel(level: Level) {
  describe(level.id, () => {
    const inside = (p: { line: number; ch: number }) =>
      p.line >= 0 && p.line < level.text.length && p.ch >= 0 && p.ch < Math.max(1, level.text[p.line]!.length);

    it('has a valid start', () => expect(inside(level.start)).toBe(true));

    if (level.kind === 'move') {
      it('has valid goals', () => {
        expect(level.goals.length).toBeGreaterThan(0);
        level.goals.forEach((g, i) => {
          expect(inside(g), `goal ${i + 1} is on a character`).toBe(true);
          expect(level.text[g.line]![g.ch] ?? '', `goal ${i + 1} is not a space`).not.toBe(' ');
          const prev = i === 0 ? level.start : level.goals[i - 1]!;
          expect(samePos(g, prev), `goal ${i + 1} differs from the previous position`).toBe(false);
        });
      });
    } else {
      it('has a target that differs from the start text', () => {
        expect(level.target.join('\n')).not.toBe(level.text.join('\n'));
      });
    }

    it('has a tutorial, a reason, two hints and only allowed new commands', () => {
      expect(level.intro.length).toBeGreaterThan(0);
      expect(level.recommended.reason.en.length).toBeGreaterThan(10);
      expect(level.hints).toHaveLength(2);
      level.hints.forEach((h) => expect(h.en.length).toBeGreaterThan(5));
      for (const c of level.newCommands) {
        const name = c.keys === '1-9' ? 'count' : c.keys;
        if (name !== '<Esc>') expect(level.allowed, c.keys).toContain(name);
      }
    });

    it('recommended and best paths use only allowed commands', () => {
      // A space is written <Space>, as the game records it.
      expect(level.recommended.keys, 'recommended').not.toContain(' ');
      expect(level.best.keys, 'best').not.toContain(' ');
      expect(gateAccepts(level, level.recommended.keys)).toBeNull();
      expect(gateAccepts(level, level.best.keys)).toBeNull();
      for (const way of (level.kind === 'edit' && level.ways) || []) {
        expect(gateAccepts(level, way.keys), way.name.en).toBeNull();
        expect(way.keys.length, `${way.name.en} is no shorter than the recommended path`).toBeGreaterThanOrEqual(level.recommended.keys.length);
        expect(wayTaken(level, way.keys), 'recognized').toBe(way);
      }
    });

    if (level.alike)
      it('the longer form of the recommended path is allowed, longer, and known to the coach', () => {
        expect(level.alike).not.toContain(' ');
        expect(gateAccepts(level, level.alike!)).toBeNull();
        expect(level.alike!.length).toBeGreaterThan(level.recommended.keys.length);
        expect(parOf(level)).toBeGreaterThanOrEqual(level.alike!.length);
        expect(alikeTaken(level, level.alike!)).not.toBeNull();
      });

    it('a recommended path longer than the best known one says why', () => {
      expect(level.best.keys.length).toBeLessThanOrEqual(level.recommended.keys.length);
      if (level.recommended.keys.length > level.best.keys.length) {
        expect(level.recommended.whyLonger?.en.length ?? 0).toBeGreaterThan(10);
      } else {
        expect(level.recommended.whyLonger).toBeUndefined();
      }
    });

    if (level.kind === 'move') {
      it('recommended and best paths finish exactly on their last key (model)', () => {
        for (const keys of [level.recommended.keys, level.best.keys, level.alike ?? level.best.keys]) {
          const progress = goalProgress(level, simulate(level.text, level.start, keys));
          expect(progress.at(-1), keys.join('')).toBe(level.goals.length);
          expect(progress.at(-2), keys.join('')).toBe(level.goals.length - 1);
        }
      });

      it('stored best matches the solver (proven only when exhaustive)', { timeout: 120_000 }, () => {
        const s = solveLevel(level)!;
        expect(s).not.toBeNull();
        expect(level.best.proven).toBe(s.proven);
        if (s.proven) expect(level.best.keys.join('')).toBe(s.keys.join(''));
        else expect(level.best.keys.length).toBeLessThanOrEqual(s.length);
      });
    } else {
      it('best known is not claimed as proven for edit levels', () => {
        expect(level.best.proven).toBe(false);
      });
    }
  });
}
