import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import { checkScore, MAX_SCORE_KEYS } from './verify';
import type { MoveLevel } from './types';

const moves = LEVELS.filter((l): l is MoveLevel => l.kind === 'move');

describe('checkScore', () => {
  it('verifies the recommended and best paths of every movement level', () => {
    for (const l of moves) {
      expect(checkScore(l, l.recommended.keys), `${l.id} recommended`).toBe('verified');
      expect(checkScore(l, l.best.keys), `${l.id} best`).toBe('verified');
    }
  });

  it('rejects plays that stop short, go on after the last goal, or claim fewer keys', () => {
    for (const l of moves) {
      const keys = l.best.keys;
      expect(checkScore(l, keys.slice(0, -1)), `${l.id} short`).toBe('rejected');
      expect(checkScore(l, [...keys, 'h']), `${l.id} extra`).toBe('rejected');
    }
  });

  it('rejects commands the level does not allow', () => {
    const first = moves[0]!;
    expect(first.allowed).not.toContain('G');
    expect(checkScore(first, ['G', ...first.best.keys])).toBe('rejected');
  });

  it('rejects malformed key lists', () => {
    const l = moves[0]!;
    expect(checkScore(l, [])).toBe('rejected');
    expect(checkScore(l, ['jj'])).toBe('rejected');
    expect(checkScore(l, Array.from({ length: MAX_SCORE_KEYS + 1 }, () => 'l'))).toBe('rejected');
  });

  it('cannot replay editing levels: allowed commands pass as unverified', () => {
    const edit = LEVELS.find((l) => l.kind === 'edit')!;
    expect(checkScore(edit, edit.recommended.keys)).toBe('unverified');
    expect(checkScore(edit, ['Z', 'Z'])).toBe('rejected');
  });
});
