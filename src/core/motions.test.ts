import { describe, expect, it } from 'vitest';
import { applyKeys, initialCursor, simulate } from './motions';
import { parseKeys } from './keys';

function run(lines: string[], line: number, ch: number, keys: string): { line: number; ch: number } {
  const s = applyKeys(lines, initialCursor({ line, ch }), parseKeys(keys));
  return { line: s.line, ch: s.ch };
}

describe('h and l', () => {
  const t = ['abc'];
  it('stop at line edges', () => {
    expect(run(t, 0, 0, 'h')).toEqual({ line: 0, ch: 0 });
    expect(run(t, 0, 2, 'l')).toEqual({ line: 0, ch: 2 });
    expect(run(t, 0, 0, 'll')).toEqual({ line: 0, ch: 2 });
  });
});

describe('j and k', () => {
  const t = ['long line here', 'ab', '', 'another long line'];
  it('clip to short lines and remember the column', () => {
    expect(run(t, 0, 10, 'j')).toEqual({ line: 1, ch: 1 });
    expect(run(t, 0, 10, 'jj')).toEqual({ line: 2, ch: 0 });
    expect(run(t, 0, 10, 'jjj')).toEqual({ line: 3, ch: 10 });
  });
  it('forget the column after h/l', () => {
    expect(run(t, 0, 10, 'jhj')).toEqual({ line: 2, ch: 0 });
    expect(run(t, 0, 10, 'jhjj')).toEqual({ line: 3, ch: 0 });
  });
  it('do not move past the first or last line (real Vim)', () => {
    expect(run(t, 0, 5, 'k')).toEqual({ line: 0, ch: 5 });
    expect(run(t, 3, 5, 'j')).toEqual({ line: 3, ch: 5 });
  });
  it('stay at line end after $', () => {
    expect(run(t, 1, 0, '$k')).toEqual({ line: 0, ch: 13 });
    expect(run(t, 0, 0, '$jjj')).toEqual({ line: 3, ch: 16 });
  });
});

describe('0 and $', () => {
  it('jump to line edges', () => {
    expect(run(['hello world'], 0, 4, '$')).toEqual({ line: 0, ch: 10 });
    expect(run(['hello world'], 0, 4, '0')).toEqual({ line: 0, ch: 0 });
    expect(run([''], 0, 0, '$')).toEqual({ line: 0, ch: 0 });
  });
});

describe('w b e', () => {
  const t = ['foo bar.baz', '', '  qux'];
  it('w stops at words, punctuation and empty lines', () => {
    expect(run(t, 0, 0, 'w')).toEqual({ line: 0, ch: 4 });
    expect(run(t, 0, 4, 'w')).toEqual({ line: 0, ch: 7 });
    expect(run(t, 0, 7, 'w')).toEqual({ line: 0, ch: 8 });
    expect(run(t, 0, 8, 'w')).toEqual({ line: 1, ch: 0 });
    expect(run(t, 1, 0, 'w')).toEqual({ line: 2, ch: 2 });
  });
  it('w at the end of the document goes to the last character', () => {
    expect(run(t, 2, 2, 'w')).toEqual({ line: 2, ch: 4 });
  });
  it('e skips empty lines', () => {
    expect(run(t, 0, 0, 'e')).toEqual({ line: 0, ch: 2 });
    expect(run(t, 0, 2, 'e')).toEqual({ line: 0, ch: 6 });
    expect(run(t, 0, 8, 'e')).toEqual({ line: 0, ch: 10 });
    expect(run(t, 0, 10, 'e')).toEqual({ line: 2, ch: 4 });
  });
  it('b stops at empty lines and goes to the document start', () => {
    expect(run(t, 2, 2, 'b')).toEqual({ line: 1, ch: 0 });
    expect(run(t, 1, 0, 'b')).toEqual({ line: 0, ch: 8 });
    expect(run(t, 0, 2, 'b')).toEqual({ line: 0, ch: 0 });
    expect(run(t, 0, 0, 'b')).toEqual({ line: 0, ch: 0 });
  });
});

describe('simulate', () => {
  it('records one frame per key plus the start', () => {
    const frames = simulate(['abcdef'], { line: 0, ch: 0 }, parseKeys('lllhh'));
    expect(frames.map((f) => f.cursor.ch)).toEqual([0, 1, 2, 3, 2, 1]);
    expect(frames.every((f) => f.mode === 'normal')).toBe(true);
  });
  it('ignores non-motion keys like <Esc>', () => {
    const frames = simulate(['abc'], { line: 0, ch: 1 }, parseKeys('<Esc>'));
    expect(frames[1]!.cursor).toEqual({ line: 0, ch: 1 });
  });
  it('shows the / prompt while typing a search', () => {
    const frames = simulate(['abc', 'xyz'], { line: 0, ch: 0 }, parseKeys('/yz<CR>'));
    expect(frames[2]).toMatchObject({ mode: 'prompt', prompt: '/y' });
    expect(frames.at(-1)!.cursor).toEqual({ line: 1, ch: 1 });
  });
});

describe('counts, finds and jumps', () => {
  const t = ['one two three', '', 'four (five) six', 'seven'];
  it('apply counts', () => {
    expect(run(t, 0, 0, '2w')).toEqual({ line: 0, ch: 8 });
    expect(run(t, 0, 0, '3j')).toEqual({ line: 3, ch: 0 });
  });
  it('find, till and repeat', () => {
    expect(run(t, 0, 0, 'fe')).toEqual({ line: 0, ch: 2 });
    expect(run(t, 0, 0, 'fe;')).toEqual({ line: 0, ch: 11 });
    expect(run(t, 0, 0, 'fe;,')).toEqual({ line: 0, ch: 2 });
    expect(run(t, 0, 0, 'tw')).toEqual({ line: 0, ch: 4 });
    expect(run(t, 0, 12, 'To')).toEqual({ line: 0, ch: 7 });
  });
  it('gg, G, paragraphs and %', () => {
    expect(run(t, 2, 3, 'gg')).toEqual({ line: 0, ch: 0 });
    expect(run(t, 0, 3, 'G')).toEqual({ line: 3, ch: 0 });
    expect(run(t, 0, 3, '}')).toEqual({ line: 1, ch: 0 });
    expect(run(t, 2, 0, '%')).toEqual({ line: 2, ch: 10 });
  });
});
