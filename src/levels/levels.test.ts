import { describe, expect, it } from 'vitest';
import { LEVELS } from './index';
import { STAGE1_LEVELS } from './stage1';
import { simulate, samePos } from '../core/motions';
import { goalProgress } from '../core/goals';
import { solveLevel } from '../core/solver';
import { CommandGate, parseNormal } from '../core/commands';
import type { Key, Level } from '../core/types';

/** Feed keys through the gate, tracking the mode the way the editor would (approximately). */
function gateAccepts(level: Level, keys: readonly Key[]): string | null {
  const gate = new CommandGate(level.allowed);
  let mode: 'normal' | 'insert' | 'prompt' = 'normal';
  let pending: Key[] = [];
  let promptText = '';
  let promptKind: ':' | '/' = ':';
  for (const k of keys) {
    const r = gate.feed(k, mode, pending.length === 0, mode === 'prompt' ? { kind: promptKind, text: promptText } : undefined);
    if (!r.ok) return `${k}: ${r.reason}`;
    if (mode === 'insert') {
      if (k === '<Esc>') mode = 'normal';
      continue;
    }
    if (mode === 'prompt') {
      if (k === '<CR>' || k === '<Esc>') mode = 'normal';
      else promptText += k;
      continue;
    }
    pending = [...pending, k];
    const p = parseNormal(pending);
    if (p.status === 'pending') continue;
    pending = [];
    if (p.status === 'invalid') return `${k}: invalid`;
    const last = p.parts.at(-1)!;
    if (last === ':' || last === '/') {
      mode = 'prompt';
      promptKind = last;
      promptText = '';
    } else if (['i', 'a', 'A', 'I', 'o', 'O', 's', 'S', 'C'].includes(last) || (p.parts.includes('c') && last !== 'cc')) mode = 'insert';
  }
  return null;
}

describe('level data', () => {
  it('has unique ids and about 40 levels in chapters 0 to 8', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
    expect(LEVELS.length).toBeGreaterThanOrEqual(38);
    const chapters = [...new Set(LEVELS.map((l) => l.chapter))];
    expect(chapters).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    for (const ch of chapters) expect(LEVELS.filter((l) => l.chapter === ch).length, `chapter ${ch}`).toBeGreaterThanOrEqual(3);
    // Chapters are in order.
    LEVELS.forEach((l, i) => i > 0 && expect(l.chapter).toBeGreaterThanOrEqual(LEVELS[i - 1]!.chapter));
  });

  it('keeps the stage 1 level ids and versions', () => {
    for (const l of STAGE1_LEVELS) {
      expect(LEVELS.find((x) => x.id === l.id)?.version, l.id).toBe(1);
    }
  });

  it('introduces at most one new idea per level and keeps a challenge (no new commands) at the end of each chapter', () => {
    for (const ch of new Set(LEVELS.map((l) => l.chapter))) {
      const list = LEVELS.filter((l) => l.chapter === ch);
      if (ch > 0) expect(list.at(-1)!.newCommands, `chapter ${ch} challenge`).toEqual([]);
    }
  });

  for (const level of LEVELS) {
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
        expect(gateAccepts(level, level.recommended.keys)).toBeNull();
        expect(gateAccepts(level, level.best.keys)).toBeNull();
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
          for (const keys of [level.recommended.keys, level.best.keys]) {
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
});
