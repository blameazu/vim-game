import { test, expect } from './fixtures';
import { applyKey, initialCursor, type CursorState } from '../src/core/motions';

// Compare the solver's motion model with the real codemirror-vim editor.
const TEXTS: string[][] = [
  ['Vim moves with four keys.', 'h goes left, l goes right.', 'j goes down, k goes up.'],
  ['foo bar.baz', '', '  qux', 'x'],
  ['', 'a', '', '', 'end.'],
  ['(hello, world)!', 'a-b_c d...e', '    indented line', 'ab'],
  ['one', 'a much longer second line', 'mid line', '', 'last line here'],
  ['x', 'y', 'z'],
  ['tabs\tand  spaces  ', '  ', '.,;', 'word'],
  ['Good Vim users plan each move.', 'They jump by words, not letters.', 'They go to the end with $ and back with 0.', 'Now you can do it too!'],
];
const KEYS = ['h', 'j', 'k', 'l', 'w', 'b', 'e', '0', '$', '<Esc>'];

function rng(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

test('motion model matches codemirror-vim', async ({ page }) => {
  const rand = rng(42);
  const cases: { text: string[]; start: { line: number; ch: number }; keys: string[] }[] = [];
  for (const text of TEXTS) {
    // Every start position with every single key...
    text.forEach((line, ln) => {
      for (let ch = 0; ch < Math.max(1, line.length); ch++) {
        for (const k of KEYS) cases.push({ text, start: { line: ln, ch }, keys: [k] });
      }
    });
    // ...plus random sequences, which test the remembered column for j/k.
    for (let i = 0; i < 60; i++) {
      const ln = Math.floor(rand() * text.length);
      const ch = Math.floor(rand() * Math.max(1, text[ln]!.length));
      const keys = Array.from({ length: 12 }, () => KEYS[Math.floor(rand() * KEYS.length)]!);
      cases.push({ text, start: { line: ln, ch }, keys });
    }
  }

  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const actual = (await page.evaluate((cs) => (window as any).runCases(cs), cases)) as {
    line: number;
    ch: number;
    head: { line: number; ch: number };
  }[][];

  const mismatches: string[] = [];
  cases.forEach((c, i) => {
    let s: CursorState = initialCursor(c.start);
    c.keys.forEach((k, j) => {
      s = applyKey(c.text, s, k);
      const a = actual[i]![j]!;
      if (a.line !== s.line || a.ch !== s.ch || a.head.line !== a.line || a.head.ch !== a.ch) {
        mismatches.push(
          `${JSON.stringify(c.text)} start ${c.start.line}:${c.start.ch} keys ${c.keys.slice(0, j + 1).join('')} ` +
            `model ${s.line}:${s.ch} editor ${a.line}:${a.ch} (selection head ${a.head.line}:${a.head.ch})`,
        );
      }
    });
  });
  expect(cases.length).toBeGreaterThan(1000);
  expect(mismatches.slice(0, 20)).toEqual([]);
});
