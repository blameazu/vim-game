import { describe, expect, it } from 'vitest';
import { lineChanges, pairLines, toChange, type Range } from './diff';

const marked = (current: string, target: string) => lineChanges(current, target).target.map((r) => target.slice(r.from, r.to));

describe('lineChanges', () => {
  it('marks each changed word, not everything from the first to the last', () => {
    expect(marked('for (n of arr) tot = tot + n;', 'for (n of arr) total = total + n;')).toEqual(['al', 'al']);
    expect(marked('save(item, items);', 'save(entry, items);')).toEqual(['entry']);
    expect(marked('The quick brovn fox jumqs.', 'The quick brown fox jumps.')).toEqual(['w', 'p']);
  });
  it('gives an empty place where words only have to go', () => {
    expect(lineChanges('some very extra words', 'some words')).toEqual({ current: [{ from: 5, to: 16 }], target: [{ from: 5, to: 5 }] });
  });
  it('is empty for equal lines', () => expect(lineChanges('a b', 'a b')).toEqual({ current: [], target: [] }));
  it('leaves the same text in both lines once the marked parts are out, for any two lines', () => {
    const lines = ['', ' ', 'a', '  return x;', 'return (x + y);', 'x x x x', 'Hello !', 'Hello you!', '"tea" and \'old\'', '中文 字 a'];
    for (const a of lines) for (const b of lines) {
      const both = lineChanges(a, b);
      const cut = (line: string, rs: Range[]) => {
        let at = 0;
        return rs.map((r) => {
          expect(r.from).toBeGreaterThanOrEqual(at);
          const kept = line.slice(at, r.from);
          at = r.to;
          return kept;
        }).join('') + line.slice(at);
      };
      expect(cut(b, both.target), `${a} | ${b}`).toBe(cut(a, both.current));
    }
  });
});

describe('pairLines', () => {
  it('finds the lines under one that has to go', () => {
    expect(pairLines(['a', 'x', 'b', 'c'], ['a', 'b', 'c'])).toEqual([0, 2, 3]);
    expect(toChange(['a', 'x', 'b', 'c'], ['a', 'b', 'c']).map((r) => r.length)).toEqual([0, 1, 0, 0]);
  });
  it('knows a line that is missing, and pairs a changed line with its old form', () => {
    expect(pairLines(['a', 'c'], ['a', 'b', 'c'])).toEqual([0, null, 1]);
    expect(pairLines(['a', 'item', 'c'], ['a', 'entry', 'c'])).toEqual([0, 1, 2]);
  });
});
