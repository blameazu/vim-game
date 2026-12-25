import { describe, expect, it } from 'vitest';
import { LEVELS, TASKS } from '../levels';
import { BY_NUMBER, BY_NUMBER_ASKING, exName } from './commands';
import { lineCommand, linesOf, placeLines } from './lineCommand';

describe('`:` commands on lines by their numbers', () => {
  it('are all one name, apart from the forms that a level teaches', () => {
    for (const c of ['12', '$', '.+3', '2,5d', 'd', '%d', '7m3', 'm0', '2,5t.', 'co $', '2,5s/a/b/g', '.,+3s/a/b/', '3,8g/x/d', '5norm A;', '2,9sort', "'<,'>t0", "'<,'>norm A;"]) expect(exName(c), c).toBe(BY_NUMBER);
    expect(exName('2,5s/a/b/gc')).toBe(BY_NUMBER_ASKING);
    for (const [c, name] of [['s/a/b/', ':s'], ['%s/a/b/', ':%s'], ["'<,'>s/a/b/", ":'<,'>s"], ["'<,'>sort", ":'<,'>sort"], ['g/x/d', ':g'], ['v/x/d', ':v'], ['2,5norm A;', ':norm'], ['sort', ':sort'], ['wq', ':wq'], ['q!', ':q!'], ['w', ':w']]) expect(exName(c!), c).toBe(name);
    for (const c of ['2,5', 'm', 't', 'dx', '2,5x', '1,2,3d', 'move', 'delete it']) expect(lineCommand(c)?.verb ?? null, c).toBe(c === '2,5' ? '' : null);
  });

  it('are taken by the long tasks only', () => {
    const takes = [...LEVELS, ...TASKS].filter((l) => l.allowed.includes(BY_NUMBER));
    expect(takes.length).toBe(8);
    for (const l of takes) expect(l.kind === 'edit' && l.scroll, l.id).toBe(true);
  });

  it('mean the lines that Vim takes', () => {
    const at = (range: string) => linesOf(range, 3, 10, { from: 6, to: 8 });
    expect(at('')).toEqual({ from: 3, to: 3 });
    expect(at('2,5')).toEqual({ from: 1, to: 4 });
    expect(at('.,+2')).toEqual({ from: 3, to: 5 });
    expect(at('$-1,$')).toEqual({ from: 8, to: 9 });
    expect(at("'<,'>")).toEqual({ from: 6, to: 8 });
    expect(at('%')).toEqual({ from: 0, to: 9 });
    expect(at('0')).toEqual({ from: 0, to: 0 });
    expect(at('5,2')).toBeNull();
    expect(at('5,11')).toBeNull();
  });

  it('copy and move lines below another one', () => {
    const text = ['a', 'b', 'c', 'd'];
    const put = (verb: 't' | 'm', from: number, to: number, below: number) => {
      const r = placeLines(text, verb, { from, to }, below);
      return r && `${r.text.join('')} ${r.cursor}`;
    };
    expect(put('t', 0, 1, 4)).toBe('abcdab 5');
    expect(put('t', 3, 3, 0)).toBe('dabcd 0');
    expect(put('m', 0, 0, 3)).toBe('bcad 2');
    expect(put('m', 2, 3, 0)).toBe('cdab 1');
    expect(put('m', 1, 2, 3)).toBe('abcd 2');
    expect(put('m', 0, 2, 2)).toBeNull();
    expect(put('t', 0, 0, 5)).toBeNull();
  });
});
