import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import { checkScore, MAX_SCORE_KEYS } from './verify';
import { parseKeys } from './keys';
import type { Level, MoveLevel } from './types';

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

  const level = (id: string): Level => LEVELS.find((l) => l.id === id)!;

  it('accepts a finish after a half-typed command was given up with Esc', () => {
    const l = level('jump-challenge');
    for (const detour of ['3<Esc>', 'f<Esc>', '2t<Esc>', 'g<Esc>', '/x<Esc>', '3/<Esc>']) {
      expect(checkScore(l, [...parseKeys(detour), ...l.best.keys]), detour).toBe('verified');
    }
    const edit = LEVELS.find((x) => x.kind === 'edit' && x.allowed.includes('d') && x.allowed.includes('gg'))!;
    for (const detour of ['d<Esc>', 'd2<Esc>', 'dg<Esc>', 'df<Esc>']) expect(checkScore(edit, [...parseKeys(detour), 'j']), detour).toBe('unverified');
  });

  it('follows Backspace in the search prompt, which closes the prompt when it is empty', () => {
    const l = level('jump-challenge');
    expect(checkScore(l, [...parseKeys('/<BS>'), ...l.best.keys])).toBe('verified');
    expect(checkScore(l, [...parseKeys('/ab<BS><BS><BS>'), ...l.best.keys])).toBe('verified');
    const s = level('search');
    const at = s.recommended.keys.indexOf('<CR>');
    expect(checkScore(s, [...s.recommended.keys.slice(0, at), 'q', '<BS>', ...s.recommended.keys.slice(at)])).toBe('verified');
  });

  it('knows that c with a search starts typing, and that Visual mode survives a search', () => {
    const edit = LEVELS.find((x) => x.kind === 'edit' && ['c', '/', 'v', 'd', 'f'].every((a) => x.allowed.includes(a)))!;
    expect(edit.allowed).not.toContain('R');
    expect(checkScore(edit, parseKeys('c/end<CR>RRR<Esc>j'))).toBe('unverified');
    expect(checkScore(edit, parseKeys('v/end<CR>dfe'))).toBe('unverified');
    expect(checkScore(edit, parseKeys('/end<CR>R'))).toBe('rejected');
  });

  it('stays in Normal mode after gn when nothing was searched for', () => {
    const l = level('cgn-dot');
    expect(checkScore(l, parseKeys('gnxgnix<Esc>'))).toBe('unverified');
    expect(checkScore(l, parseKeys('*gnd'))).toBe('unverified');
    expect(checkScore(l, parseKeys('*gnix'))).toBe('rejected');
  });

  it('does not refuse keys pressed after a command that did nothing in the editor', () => {
    const l = { ...level('cgn-dot'), allowed: [...level('cgn-dot').allowed, ':s', 'gv', 'v', '<C-a>', 'i"'] };
    // :s looks for something too, so cgn after it types.
    expect(checkScore(l, parseKeys(':s/a/b/<CR>cgnQ<Esc>'))).toBe('unverified');
    // gv with nothing selected before stays in Normal mode.
    expect(checkScore(l, parseKeys('gv.'))).toBe('unverified');
    expect(checkScore(l, parseKeys('vd' + 'gv.'))).toBe('rejected');
    // ci" with no quotes does not start typing.
    expect(checkScore(l, parseKeys('ci"<C-a>'))).toBe('unverified');
    expect(checkScore(l, parseKeys('i<C-a>'))).toBe('rejected');
  });
});
