import { describe, expect, it } from 'vitest';
import { simulate, samePos } from '../core/motions';
import { goalProgress } from '../core/goals';
import { solveLevel } from '../core/solver';
import { CommandGate, parseNormal } from '../core/commands';
import type { Key, Level } from '../core/types';

/** Feed keys through the gate, tracking the mode the way the editor would (approximately). */
export function gateAccepts(level: Level, keys: readonly Key[]): string | null {
  const gate = new CommandGate(level.allowed);
  let mode: 'normal' | 'insert' | 'prompt' = 'normal';
  let pending: Key[] = [];
  let promptText = '';
  let promptKind: ':' | '/' = ':';
  let recording = false;
  for (const k of keys) {
    const r = gate.feed(k, mode, pending.length === 0, mode === 'prompt' ? { kind: promptKind, text: promptText } : undefined);
    if (!r.ok) return `${k}: ${r.reason}`;
    if (mode === 'insert') {
      if (k === '<Esc>') mode = 'normal';
      continue;
    }
    if (mode === 'prompt') {
      if (k === '<CR>' || k === '<Esc>') mode = 'normal';
      else if (k === '<BS>') promptText = promptText.slice(0, -1);
      else promptText += k === '<Space>' ? ' ' : k;
      continue;
    }
    pending = [...pending, k];
    const p = parseNormal(pending, recording);
    if (p.status === 'pending') continue;
    pending = [];
    if (p.status === 'invalid') return `${k}: invalid`;
    const last = p.parts.at(-1)!;
    if (last === 'q') recording = !recording;
    if (last === ':' || last === '/') {
      mode = 'prompt';
      promptKind = last;
      promptText = '';
    } else if (['i', 'a', 'A', 'I', 'o', 'O', 's', 'S', 'C'].includes(last) || (p.parts.includes('c') && last !== 'cc')) mode = 'insert';
  }
  return null;
}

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
