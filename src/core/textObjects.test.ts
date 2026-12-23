import { describe, expect, it } from 'vitest';
import { quoteObject } from './quotes';
import { tagAround, tagOffset } from './tags';

const LINE = '<li>One <b>big</b><br> tag</li>';
const inner = (doc: string, at: number) => {
  const tag = tagAround(doc, at);
  return tag && doc.slice(tag.open[1], tag.close[0]);
};

describe('tagAround', () => {
  it('takes the closest pair around the cursor', () => {
    expect(inner(LINE, LINE.indexOf('big'))).toBe('big');
    expect(inner(LINE, LINE.indexOf('One'))).toBe('One <b>big</b><br> tag');
  });
  it('counts the tags themselves as inside', () => {
    expect(inner(LINE, LINE.indexOf('<b>'))).toBe('big');
    expect(inner(LINE, LINE.indexOf('</b>') + 3)).toBe('big');
    expect(inner(LINE, LINE.length - 1)).toBe('One <b>big</b><br> tag');
  });
  it('skips tags without an end', () => {
    expect(inner(LINE, LINE.indexOf('<br>') + 1)).toBe('One <b>big</b><br> tag');
    expect(inner('<p><img src="a.png"/>x</p>', 6)).toBe('<img src="a.png"/>x');
  });
  it('matches tags of the same name inside each other', () => {
    expect(inner('<div>a<div>b</div>c</div>', 18)).toBe('a<div>b</div>c');
  });
  it('is null outside of every tag', () => {
    expect(tagAround('plain <b>x</b>', 2)).toBeNull();
    expect(tagAround('<p>never closed', 4)).toBeNull();
  });
  it('looks from the first letter of an indented line', () => {
    expect(tagOffset('  <p>', 0)).toBe(2);
    expect(tagOffset('  <p>', 3)).toBe(3);
    expect(tagOffset('   ', 1)).toBe(1);
  });
});

describe('quoteObject', () => {
  const line = 'say "a b" and "c"';
  const take = (ch: number, around: boolean, text = line) => {
    const span = quoteObject(text, ch, '"', around);
    return span && text.slice(...span);
  };
  it('finds the string around the cursor, or the next one', () => {
    expect(take(6, false)).toBe('a b');
    expect(take(0, false)).toBe('a b');
    expect(take(14, false)).toBe('c');
    expect(take(8, false)).toBe('a b');
  });
  it('takes the spaces after the string, or else those before it', () => {
    expect(take(6, true)).toBe('"a b" ');
    expect(take(15, true)).toBe(' "c"');
  });
  it('skips escaped quotes', () => {
    expect(take(0, false, 'x = "q\\"r"')).toBe('q\\"r');
  });
  it('is null without a whole string', () => {
    expect(take(0, false, 'end "x')).toBeNull();
    expect(take(4, false, 'end "x')).toBeNull();
    expect(take(0, false, 'none')).toBeNull();
  });
});
