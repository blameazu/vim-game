import { test, expect } from './fixtures';
import { applyMotion, initialCursor, type CursorState, type MotionCommand, type MotionName } from '../src/core/motions';
import { motionKeys } from '../src/core/solver';

// Compare the solver's motion model with the real codemirror-vim editor.
const TEXTS: string[][] = [
  ['Vim moves with four keys.', 'h goes left, l goes right.', 'j goes down, k goes up.'],
  ['foo bar.baz', '', '  qux', 'x'],
  ['', 'a', '', '', 'end.'],
  ['(hello, world)!', 'a-b_c d...e', '    indented line', 'ab'],
  ['one', 'a much longer second line', 'mid line', '', 'last line here'],
  ['x', 'y', 'z'],
  ['tabs\tand  spaces  ', '  ', '.,;', 'word'],
  ['function add(a, b) {', '  return [a, b].map((x) => x * 2);', '}', '', 'if (ok) { run(); }'],
  ['def total(items):', '    s = 0', '    for i in items:', '        s += i', '', '    return s'],
  ['a.b.c.d', 'aaa bbb aaa', '', 'xyz (a (b) c) [d] {e}'],
  ['user.name = "Ada";', '', 'x.y(z) a-b  c', '   ...', 'end();'],
  ['let total = sum(items);', 'total += 1; Total -= 2;', '', 'return total; // totals', '  ... -> ...'],
  ['foo.bar(foo, foobar)', '  foo_bar = bar.foo', '', 'x x  xx x'],
  // Longer than two half screens, for Ctrl-d and Ctrl-u.
  Array.from({ length: 21 }, (_, i) => ' '.repeat(i % 4) + 'line ' + 'ab '.repeat(i % 3) + i),
];
const SIMPLE: MotionName[] = ['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E', '0', '^', '$', 'gg', 'G', '{', '}', '%', ';', ',', 'n', '*', '#', 'ge', 'gE', '_', '+', '-', '|', '<C-d>', '<C-u>', '<C-o>', '<C-i>', 'gd'];
const FIND: MotionName[] = ['f', 'F', 't', 'T'];

function rng(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

function randomCommand(rand: () => number, text: string[]): MotionCommand | '<Esc>' {
  const r = rand();
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!;
  if (r < 0.04) return '<Esc>';
  const count = rand() < 0.25 ? 1 + Math.floor(rand() * 5) : undefined;
  if (r < 0.3) {
    const line = pick(text.filter((l) => l.length > 0)) ?? 'x';
    const c = pick([...line]);
    return { motion: pick(FIND), char: c, ...(count ? { count } : {}) };
  }
  if (r < 0.37) {
    const line = pick(text.filter((l) => l.length > 1)) ?? 'ab';
    const at = Math.floor(rand() * (line.length - 1));
    const pattern = line.slice(at, at + 1 + Math.floor(rand() * 3)).replace(/[^\w ]/g, '');
    if (pattern.trim()) return { motion: '/', pattern: pattern.trimEnd(), ...(count ? { count } : {}) };
  }
  const m = pick(SIMPLE);
  if (m === '%' || m === '0' || m === '<C-d>' || m === '<C-u>') return { motion: m };
  return { motion: m, ...(count ? { count } : {}) };
}

/** Mostly jumps, so that Ctrl-o and Ctrl-i have somewhere to go. */
const JUMPY: MotionName[] = ['gg', 'G', '{', '}', '%', 'n', '*', '#', 'gd', '<C-o>', '<C-o>', '<C-o>', '<C-i>', '<C-i>', 'j', 'w', 'k', '$'];

test('motion model matches codemirror-vim', async ({ page }) => {
  test.setTimeout(120_000);
  const rand = rng(7);
  type Case = { text: string[]; start: { line: number; ch: number }; cmds: (MotionCommand | '<Esc>')[] };
  const cases: Case[] = [];
  for (const text of TEXTS) {
    // Every start position with each simple key...
    text.forEach((line, ln) => {
      for (let ch = 0; ch < Math.max(1, line.length); ch++) {
        for (const m of SIMPLE) cases.push({ text, start: { line: ln, ch }, cmds: [{ motion: m }] });
      }
    });
    // ...plus random command sequences (remembered column, f/t then ; and ,, counts, search then n).
    for (let i = 0; i < 80; i++) {
      const ln = Math.floor(rand() * text.length);
      const ch = Math.floor(rand() * Math.max(1, text[ln]!.length));
      cases.push({ text, start: { line: ln, ch }, cmds: Array.from({ length: 10 }, () => randomCommand(rand, text)) });
      const jumps = Array.from({ length: 12 }, (): MotionCommand => {
        const motion = JUMPY[Math.floor(rand() * JUMPY.length)]!;
        return { motion, ...(motion !== '%' && motion !== 'gd' && rand() < 0.2 ? { count: 1 + Math.floor(rand() * 3) } : {}) };
      });
      cases.push({ text, start: { line: ln, ch }, cmds: jumps });
    }
  }
  const withKeys = cases.map((c) => ({ ...c, keys: c.cmds.flatMap((m) => (m === '<Esc>' ? ['<Esc>'] : motionKeys(m))) }));

  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const actual: { line: number; ch: number }[][] = [];
  for (let i = 0; i < withKeys.length; i += 500) {
    const chunk = withKeys.slice(i, i + 500).map(({ text, start, keys }) => ({ text, start, keys }));
    actual.push(...((await page.evaluate((cs) => (window as any).runCases(cs), chunk)) as any[]));
  }

  const mismatches: string[] = [];
  withKeys.forEach((c, i) => {
    let s: CursorState = initialCursor(c.start);
    let keyIndex = 0;
    for (const m of c.cmds) {
      if (m !== '<Esc>') s = applyMotion(c.text, s, m);
      const n = m === '<Esc>' ? 1 : motionKeys(m).length;
      keyIndex += n;
      const a = actual[i]![keyIndex - 1]!;
      if (a.line !== s.line || a.ch !== s.ch) {
        mismatches.push(
          `${JSON.stringify(c.text)} start ${c.start.line}:${c.start.ch} keys ${c.keys.slice(0, keyIndex).join('')} ` +
            `model ${s.line}:${s.ch} editor ${a.line}:${a.ch}`,
        );
        break;
      }
    }
  });
  expect(cases.length).toBeGreaterThan(2000);
  expect(mismatches.slice(0, 15)).toEqual([]);
});
