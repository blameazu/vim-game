import { describe, expect, it } from 'vitest';
import { rng } from '../levels/kata';
import { KATA_TEXTS } from '../levels/kata';
import { MORE_TEXTS } from '../levels/endlessTexts';
import { EDIT_LADDER, LADDER, addRound, emptyEndless, type Round } from './endless';
import { makeChoiceRound, waysToFix } from './endlessChoice';

const ways = (from: string, to: string, at: number) =>
  Object.fromEntries(waysToFix(0, from, to).flatMap((f) => (f.at({ line: 0, ch: at }) ? [[f.skill, f.at({ line: 0, ch: at })!.join('')]] : [])));

describe('ways to fix a line (stage 141)', () => {
  it('finds the plain ways and where each works from', () => {
    expect(ways('total = count', 'total = sum', 9)).toMatchObject({ ciw: 'ciwsum<Esc>' });
    expect(ways('total = count', 'total = sum', 8)).toMatchObject({ cw: 'cwsum<Esc>', ciw: 'ciwsum<Esc>', C: 'Csum<Esc>' });
    expect(ways('let x = 1', 'let x = 1;', 2)).toMatchObject({ A: 'A;<Esc>' });
    expect(ways('foo bar baz', 'foo baz', 5)).toMatchObject({ daw: 'daw' });
    expect(ways('foo bar baz', 'foo baz', 4)).toMatchObject({ dw: 'dw', daw: 'daw' });
    expect(ways('Hello', 'hello', 0)).toMatchObject({ '~': '~', r: 'rh' });
    expect(ways('end;;', 'end;', 4)).toMatchObject({ x: 'x', D: 'D' });
  });

  it('does not offer a way that would leave the line wrong', () => {
    // dw at the last word would leave the space before it.
    expect(ways('foo bar', 'foo', 4)).not.toHaveProperty('dw');
    expect(ways('foo bar', 'foo', 4)).toMatchObject({ daw: 'daw' });
    // S drops the indent in Vim: not on an indented line.
    expect(ways('  x = 1', '  x = 2', 2)).not.toHaveProperty('S');
  });
});

describe('choice rounds (stage 141)', () => {
  const texts = [...KATA_TEXTS, ...MORE_TEXTS];
  it('always have two or more sensible ways, fewest keys first', () => {
    const random = rng(7);
    for (let i = 0; i < 40; i++) {
      const r = makeChoiceRound(texts, [...EDIT_LADDER], [...LADDER], random)!;
      expect(r.ways.length).toBeGreaterThanOrEqual(2);
      expect(new Set(r.ways.map((w) => w.skill)).size).toBe(r.ways.length);
      expect(r.best).toEqual(r.ways[0]!.keys);
      expect(r.ways.every((w, j) => j === 0 || w.keys.length >= r.ways[j - 1]!.keys.length)).toBe(true);
      expect(r.ways.at(-1)!.keys.length - r.best.length).toBeLessThanOrEqual(6);
    }
  });

  it('use only open edits', () => {
    const r = makeChoiceRound(texts, ['x', 'r', 'A'], ['h', 'j', 'k', 'l', 'w', 'b'], rng(3));
    for (const w of r?.ways ?? []) expect(['x', 'r', 'A', 'i']).toContain(w.skill);
  });

  it('count for the command only when the player found a way as short', () => {
    const round: Round = { text: ['a'], start: { line: 0, ch: 0 }, goal: { line: 0, ch: 0 }, target: ['b'], best: ['r', 'b'], uses: ['r'], focus: 'r', choice: { ways: [] } };
    const d = { ...emptyEndless(), editOpen: EDIT_LADDER.length };
    const good = addRound(d, round, { used: 2, ms: 600 }, '2027-01-01').data;
    expect(good.skills.r).toHaveLength(1);
    const long = addRound(d, round, { used: 6, ms: 3000 }, '2027-01-01').data;
    expect(long.skills.r ?? []).toHaveLength(0);
    expect(long.misses).toEqual(d.misses);
    expect(long.asked).toEqual(d.asked);
    expect(long.totalRounds).toBe(1);
  });
});
