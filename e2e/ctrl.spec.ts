import { test, expect, pressKeys, unlockLevels, openLevel } from './fixtures';
import { LEVELS } from '../src/levels';
import { parseKeys } from '../src/core/keys';
import { SCREEN_ROWS } from '../src/core/motions';

// Stage 35: Vim's Ctrl commands.
const idx = (id: string) => LEVELS.findIndex((l) => l.id === id);
const open = async (page: Parameters<typeof openLevel>[0], id: string) => {
  await unlockLevels(page, idx(id));
  await openLevel(page, id);
};
const text = (page: Parameters<typeof openLevel>[0]) => page.evaluate(() => (window as any).__gameView.state.doc.toString());
/** Was the browser's own action for the last key stopped? */
const watchKeys = (page: Parameters<typeof openLevel>[0]) =>
  page.evaluate(() => {
    (window as any).__stopped = [];
    // The editor stops the event, so look at it once every listener has run.
    window.addEventListener('keydown', (e) => setTimeout(() => (window as any).__stopped.push(e.key + ':' + e.defaultPrevented)), true);
  });

test('Ctrl-r goes to Vim in a Ctrl level, one step past the target can be undone', async ({ page }) => {
  await open(page, 'ctrl-redo');
  await watchKeys(page);
  // u has nothing to undo yet; redo works, and Caps Lock makes no difference.
  await pressKeys(page, ['u', '<C-r>']);
  expect(await text(page)).toBe('def total(prices, tax):\n    return sum(prices)');
  // Ctrl-u is not open here, but the browser must not act on it either (it opens the page source).
  await page.keyboard.press('Control+u');
  await expect(page.getByTestId('hint')).toContainText('<C-u>');
  await expect(page.getByTestId('key-count')).toHaveText('2');
  await expect.poll(async () => (await page.evaluate(() => (window as any).__stopped)).filter((s: string) => /^[ru]:/.test(s))).toEqual(['u:true', 'r:true', 'u:true']);
  await pressKeys(page, ['<C-r>']);
  await expect(page.getByTestId('result')).toBeVisible();
});

test('a new change empties the redo list, like Vim', async ({ page }) => {
  await open(page, 'ctrl-redo');
  await pressKeys(page, ['x', '<C-r>']);
  expect(await text(page)).toBe('ef total(prices):\n    return sum(prices)');
});

test('other levels leave Ctrl shortcuts to the browser', async ({ page }) => {
  await openLevel(page, LEVELS[0]!.id);
  await watchKeys(page);
  await page.keyboard.press('Control+d');
  await expect(page.getByTestId('hint')).toContainText('chapter 24');
  await expect.poll(() => page.evaluate(() => (window as any).__stopped)).toContain('d:false');
  await expect(page.getByTestId('key-count')).toHaveText('0');
});

test('Ctrl-d scrolls the window with the cursor, and the status names the target line', async ({ page }) => {
  await open(page, 'ctrl-half-screen');
  const seen = () =>
    page.evaluate(() => {
      const box = document.querySelector('.cm-scroller')!.getBoundingClientRect();
      const c = (window as any).__gameView.coordsAtPos((window as any).__gameView.state.selection.main.head);
      return { inside: c.top >= box.top - 1 && c.bottom <= box.bottom + 1, top: document.querySelector('.cm-scroller')!.scrollTop, rows: box.height / (window as any).__gameView.defaultLineHeight };
    });
  expect(Math.round((await seen()).rows)).toBe(SCREEN_ROWS);
  await expect(page.getByTestId('goal-progress')).toContainText('line 13');
  await pressKeys(page, ['<C-d>', '<C-d>']);
  await expect(page.getByTestId('goal-progress')).toContainText('line 26');
  const down = await seen();
  expect(down.top).toBeGreaterThan(0);
  expect(down.inside).toBe(true);
  // Plain steps past the window edge scroll too.
  await pressKeys(page, Array.from({ length: 12 }, () => 'j'));
  expect((await seen()).inside).toBe(true);
  await pressKeys(page, Array.from({ length: 23 }, () => 'k'));
  expect((await seen()).inside).toBe(true);
});

test('Visual block mode: the mode shows, I types on every line and Backspace works on all of them', async ({ page }) => {
  await open(page, 'ctrl-block-insert');
  await pressKeys(page, parseKeys('<C-v>3j'));
  await expect(page.getByTestId('mode')).toHaveText('-- VISUAL BLOCK --');
  await expect(page.locator('.cm-selectionBackground')).not.toHaveCount(0);
  await pressKeys(page, parseKeys('I/x<BS>/<Space>'));
  await expect(page.getByTestId('mode')).toHaveText('-- INSERT --');
  expect(await text(page)).toBe('function start() {\n  // connect();\n  // migrate();\n  // seed();\n  // listen();\n}');
  await pressKeys(page, ['<Esc>']);
  await expect(page.getByTestId('result')).toBeVisible();
  // Both replays use the recorder: they end on the same text.
  await expect(page.getByTestId('coach-tip')).not.toContainText('undefined');
});

test('the coach names the Ctrl command that was missed', async ({ page }) => {
  await open(page, 'ctrl-number');
  // Retype each number by hand.
  await pressKeys(page, parseKeys('$r4j$hr9j$xs29<Esc>'));
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.locator('.coach')).toContainText('You could have used <C-x>');
});

test('u and Ctrl-r put the cursor where Vim does', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const lines = ['function add(one, two) {', '  let x = one;', '  call("some text", x);', '', '  return x + two;'];
  // Cursors from real Vim 9.1.
  const cases: [string, number, number][] = [
    ['jwx', 1, 2], ['jwwdiwu', 1, 6], ['jwwdbu', 1, 2], ['jwddu', 1, 2], ['jwwA;<Esc>u', 1, 13], ['jwwohi<Esc>u', 1, 6],
    ['jwwohi<Esc>u<C-r>', 1, 6], ['jwwYpu', 1, 6], ['jwwJu', 1, 6], ['jwwVjdu', 1, 0], ['jww<C-v>jI#<Esc>u', 1, 6], ['jww<C-v>jI#<Esc>u<C-r>', 1, 6],
  ];
  for (const [keys, line, ch] of cases) {
    const f = await page.evaluate(([t, k]) => (window as any).record({ text: t, start: { line: 0, ch: 0 }, editable: true }, k), [lines, parseKeys(keys)] as const);
    expect.soft(f.at(-1).cursor, keys).toEqual({ line, ch });
  }
});
