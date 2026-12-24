import { describe, expect, it } from 'vitest';
import { LADDER } from './endlessData';
import { makeRound } from './endless';
import { BREAK, MAX_CHARS, MAX_LINE, chunksOf, cleanLines, markOf, plainPart, prepareOwnText, wrapLine } from './ownText';
import { rng } from '../levels/kata';

const CODE = `import json
from pathlib import Path

class Inventory:
\tdef __init__(self, path):
\t\tself.path = Path(path)
\t\tself.items = {}

\t# read the file if it is there
\tdef load(self):
\t\tif not self.path.exists():
\t\t\treturn
\t\twith self.path.open() as f:
\t\t\tself.items = json.load(f)
`;

describe("the player's own text", () => {
  it('turns tabs into spaces and cuts the text into a few short pieces', () => {
    const r = prepareOwnText(CODE);
    if ('problem' in r) throw new Error(r.problem);
    expect(r.changed.tabs).toBe(true);
    expect(r.chunks.length).toBeGreaterThanOrEqual(2);
    for (const c of r.chunks) {
      expect(c.length).toBeLessThanOrEqual(8);
      expect(c.join('')).not.toContain('\t');
      expect(c.at(-1)).not.toBe('');
    }
    expect(r.chunks.flat()).toContain('    def __init__(self, path):');
    expect(r.mark).toBe('# ');
  });

  it('wraps long prose at a space, and keeps the indent', () => {
    const line = '  ' + 'word '.repeat(30).trim();
    const parts = wrapLine(line);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(MAX_LINE);
    for (const p of parts) expect(p.startsWith('  ')).toBe(true);
    expect(parts.join(' ').replace(/\s+/g, ' ').trim()).toBe(line.trim());
  });

  it('leaves out a long line of code and does not join the code around it', () => {
    const long = `const x = [${Array.from({ length: 30 }, (_, i) => i).join(', ')}];`;
    const { lines, changed } = cleanLines(['let a = 1;', long, 'let b = 2;'].join('\n'));
    expect(lines).toEqual(['let a = 1;', BREAK, 'let b = 2;']);
    expect(changed.long).toBe(1);
  });

  it('takes a comment in other letters off and keeps the code; a line of other letters ends the piece', () => {
    expect(plainPart('return sum; // 含稅')).toBe('return sum;');
    expect(plainPart('// 計算總價')).toBe('');
    expect(plainPart('print("你好")')).toBeNull();
    expect(plainPart('name = "José"')).toBeNull();
    const { lines } = cleanLines('// 計算\nlet a = 1;\n  // 小計\nlet b = 2;\nprint("你好")\nlet c = 3;');
    expect(lines).toEqual(['let a = 1;', 'let b = 2;', BREAK, 'let c = 3;']);
  });

  it('reads what web pages make of quotes, dashes and spaces, and wraps sentences whatever signs they have', () => {
    const lines = cleanLines('\u201cIt\u2019s late\u201d \u2014 he said\u2026\ndef\u00a0f(x):\n\u00a0\u00a0return\u200b x').lines;
    expect(lines).toEqual(['"It\'s late" - he said...', 'def f(x):', '  return x']);
    const long = 'The park (the big one) is let at last; Mrs. Long has just been here, and she told me all about it.';
    expect(cleanLines(long).lines.join(' ')).toBe(long);
    expect(cleanLines(long).changed).toMatchObject({ wrapped: 1, long: 0 });
  });

  it('says why a text cannot be used', () => {
    expect(prepareOwnText('   \n\n')).toEqual({ problem: 'empty' });
    expect(prepareOwnText('hello world\nfoo')).toEqual({ problem: 'tooShort' });
    expect(prepareOwnText('今天天氣很好。\n我們去公園。\n湖邊有鴨子。\n回家買奶茶。\n晚上看書。')).toEqual({ problem: 'notEnglish' });
    const minified = Array.from({ length: 5 }, (_, i) => `var a${i}=function(x){return x*2};var c=[1,2,3].map(a${i}).filter(function(y){return y>2});`).join('\n');
    expect(prepareOwnText(minified)).toEqual({ problem: 'longLines' });
    expect(prepareOwnText('a\nb\nc\nd\ne\nf')).toEqual({ problem: 'noWords' });
  });

  it('reads only the first part of a very long paste, without its cut last line', () => {
    const raw = Array.from({ length: 3000 }, (_, i) => `let value${i} = compute(${i});`).join('\n');
    const { lines, changed } = cleanLines(raw);
    expect(changed.cut).toBe(true);
    expect(lines.join('\n').length).toBeLessThanOrEqual(MAX_CHARS);
    expect(lines.at(-1)).toMatch(/^let value\d+ = compute\(\d+\);$/);
  });

  it('splits at a blank line once a piece has a few lines, and never keeps a piece without words', () => {
    const chunks = chunksOf(['one two', 'three four', 'five six', 'seven eight', '', 'nine ten', 'eleven', 'twelve', 'thirteen fourteen', BREAK, '}', '}', ')']);
    expect(chunks).toEqual([['one two', 'three four', 'five six', 'seven eight'], ['nine ten', 'eleven', 'twelve', 'thirteen fourteen']]);
  });

  it('finds the comment mark the text uses, and none in prose', () => {
    expect(markOf(['// a', 'let a = 1;'])).toBe('// ');
    expect(markOf(['#include <x>', 'int a = 1;', '// b'])).toBe('// ');
    expect(markOf(['-- old', 'SELECT a FROM b;'])).toBe('-- ');
    expect(markOf(['# Weekend plans', 'We go to the lake.'])).toBeNull();
    expect(markOf(['let a = 1;'])).toBeNull();
  });

  it('makes rounds for every move but half screens on ordinary code and prose', () => {
    const prose = 'We are going to the lake on Saturday if the weather holds. Bring a jacket, because it gets cold after the sun goes down.\n\nThings to pack:\n\n- tent and sleeping bags\n- the small stove\n- water for two days\n- a first aid kit\n';
    for (const raw of [CODE, prose]) {
      const r = prepareOwnText(raw);
      if ('problem' in r) throw new Error(r.problem);
      const random = rng(4);
      for (const focus of LADDER.filter((m) => m !== '<C-d>' && m !== '<C-u>')) {
        const text = r.chunks[Math.floor(random() * r.chunks.length)]!;
        expect(makeRound(text, { line: 0, ch: 0 }, LADDER, focus, random), focus).not.toBeNull();
      }
    }
  });
});

describe('a piece from inside a block', () => {
  it('starts at the left edge, and keeps the indent inside it', () => {
    expect(chunksOf(['    if ready:', '        start(now)', '        wait(more)', '    done(later)'])).toEqual([['if ready:', '    start(now)', '    wait(more)', 'done(later)']]);
  });
});
