import { expect, test } from './fixtures';
import { parseKeys } from '../src/core/keys';
import type { Frame } from '../src/core/motions';

// Each end was read from Vim 9.1: the text (one letter a line, `/` between lines) and the cursor.
const TEXT = ['one a', '  two b', 'three a a', '', 'six a'];
const ENDS: [string, string, string][] = [
  [':3<CR>', 'one a/  two b/three a a//six a', '2:0'],
  [':99<CR>', 'one a/  two b/three a a//six a', '4:0'],
  [':2,3d<CR>', 'one a//six a', '1:0'],
  [':2,3d<CR>p', 'one a//  two b/three a a/six a', '2:2'],
  [':5m1<CR>', 'one a/six a/  two b/three a a/', '1:0'],
  [':1,2t$<CR>', 'one a/  two b/three a a//six a/one a/  two b', '6:2'],
  [':t.<CR>', 'one a/one a/  two b/three a a//six a', '1:0'],
  [':.,+2s/a/N/<CR>', 'one N/  two b/three N a//six a', '2:0'],
  [':1,3g/a/s/a/N/g<CR>', 'one N/  two b/three N N//six a', '2:0'],
  [':g/a/m0<CR>', 'six a/three a a/one a/  two b/', '0:0'],
  [':2,3norm A;<CR>', 'one a/  two b;/three a a;//six a', '2:9'],
  [':3,5d<CR>u', 'one a/  two b/three a a//six a', '2:0'],
  [':5m1<CR>@:', 'one a//six a/  two b/three a a', '1:0'],
  [':2,3d<CR><C-o>', 'one a//six a', '0:0'],
  ['Vj:t0<CR>', 'one a/  two b/one a/  two b/three a a//six a', '1:2'],
];

test('commands on lines by number end as in Vim', async ({ page }) => {
  await page.goto('/harness.html');
  await page.waitForFunction(() => document.title === 'harness ready');
  for (const [keys, text, cursor] of ENDS) {
    const frames = (await page.evaluate(([t, k]) => (window as any).record({ text: t, start: { line: 0, ch: 0 }, editable: true }, k), [TEXT, parseKeys(keys)] as const)) as Frame[];
    const end = frames.at(-1)!;
    expect(`${end.text.join('/')} ${end.cursor.line}:${end.cursor.ch}`, keys).toBe(`${text} ${cursor}`);
  }
});

test('gi, g; and Ctrl-u while typing end as in Vim', async ({ page }) => {
  await page.goto('/harness.html');
  await page.waitForFunction(() => document.title === 'harness ready');
  const run = async (keys: string, setup: object = {}) => {
    const frames = (await page.evaluate(([t, k, s]) => (window as any).record({ text: t, start: { line: 0, ch: 0 }, editable: true, ...(s as object) }, k), [TEXT, parseKeys(keys), setup] as const)) as Frame[];
    const end = frames.at(-1)!;
    return `${end.text.join('/')} ${end.cursor.line}:${end.cursor.ch}`;
  };
  expect(await run('A x<Esc>Ggiy<Esc>')).toBe('one a xy/  two b/three a a//six a 0:7');
  expect(await run('xGxggg;g;')).toBe('ne a/  two b/three a a//ix a 0:0');
  expect(await run('A wrong words<C-u>!<Esc>')).toBe('one a!/  two b/three a a//six a 0:5');
  // What was done before the level starts counts.
  const before = { text: ['a', 'b'], start: { line: 0, ch: 0 }, keys: parseKeys('A one<Esc>j') };
  expect(await run('gi two<Esc>', { text: ['a one', 'b'], start: { line: 1, ch: 0 }, before })).toBe('a one two/b 0:8');
});
