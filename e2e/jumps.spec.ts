import { test, expect, pressKeys, unlockLevels, openLevel } from './fixtures';
import { LEVELS } from '../src/levels';
import { parseKeys } from '../src/core/keys';

// Stage 38: the jump list (Ctrl-o, Ctrl-i) and gd.
type Page = Parameters<typeof openLevel>[0];
const open = async (page: Page, id: string) => {
  await unlockLevels(page, LEVELS.findIndex((l) => l.id === id));
  await openLevel(page, id);
};
const record = (page: Page, text: string[], start: { line: number; ch: number }, keys: string) =>
  page.evaluate(([setup, k]) => (window as any).record(setup, k), [{ text, start, editable: true }, parseKeys(keys)] as const);

test('Ctrl-o and Ctrl-i reach Vim, not the browser', async ({ page }) => {
  await open(page, 'jump-forward');
  await page.evaluate(() => {
    (window as any).__stopped = [];
    window.addEventListener('keydown', (e) => setTimeout(() => (window as any).__stopped.push(e.key + ':' + e.defaultPrevented)), true);
  });
  // Nowhere to go yet: a key like any other, and nothing moves.
  await pressKeys(page, ['<C-o>', '<C-i>']);
  await expect(page.getByTestId('key-count')).toHaveText('2');
  await expect.poll(async () => (await page.evaluate(() => (window as any).__stopped)).filter((s: string) => /^[oi]:/.test(s))).toEqual(['o:true', 'i:true']);
  await pressKeys(page, parseKeys('5GG<C-o><C-o><C-i>'));
  await expect(page.getByTestId('result')).toBeVisible();
});

test('the jump list follows lines that move, like Vim', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const text = ['one', 'two', 'three four', 'five', 'six'];
  const start = { line: 2, ch: 6 };
  // Each case was run in Vim 9.1.
  for (const [keys, line, ch] of [
    ['ggOnew<Esc><C-o>', 3, 6],
    ['ggonew<Esc><C-o>', 3, 6],
    ['ggdd<C-o>', 1, 6],
    ['ggyyP<C-o>', 3, 6],
    ['GOnew<Esc><C-o>', 2, 6],
    ['ggdG<C-o>', 0, 0],
    ['ggxiab<Esc><C-o>', 2, 6],
  ] as const) {
    const frames = await record(page, text, start, keys);
    expect(frames.at(-1).cursor, keys).toEqual({ line, ch });
  }
});

test('u and Ctrl-r leave a place to go back to, like Vim', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const text = ['one a', 'two b', 'three c', 'four d', 'five e', 'six f'];
  // Each case was run in Vim 9.1.
  for (const [keys, line, ch] of [
    ['xu<C-o>', 0, 2],
    ['Gxu<C-o>', 5, 0],
    ['Gxu<C-o><C-o>', 0, 2],
    ['Gxgguj<C-o>', 0, 0],
    ['Gxu<C-r><C-o>', 5, 0],
    ['Gx3Gu<C-o>', 2, 0],
    ['Gx3Gu<C-o><C-o>', 0, 2],
    ['jxjxkku<C-o>', 0, 2],
    ['jxjxkkuu<C-o>', 2, 2],
    ['jxjxkku<C-r><C-o>', 2, 2],
    // Nothing to undo: no jump.
    ['jjGu<C-o>', 2, 2],
  ] as const) {
    const frames = await record(page, text, { line: 0, ch: 2 }, keys);
    expect(frames.at(-1).cursor, keys).toEqual({ line, ch });
  }
});

test('the coach names Ctrl-o when the way back was walked', async ({ page }) => {
  await open(page, 'jump-back');
  await pressKeys(page, parseKeys('gg' + 'j'.repeat(19) + 'wwwwwwG<C-o>'));
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('coach-tip').or(page.getByTestId('coach-why')).filter({ hasText: '<C-o>' }).first()).toBeVisible();
});

test('Tab is Ctrl-i in a level that has it, as in Vim, and nothing in the others', async ({ page }) => {
  const level = LEVELS.find((l) => l.newCommands.some((c) => c.keys === '<C-i>'))!;
  await unlockLevels(page, LEVELS.length);
  await page.goto(`/levels/${level.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  // Someone walking past with Tab, who has not typed yet, still gets through.
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('.cm-content')).not.toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await pressKeys(page, parseKeys('5GG<C-o><C-o>'));
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('result-keys')).toContainText('6');
  await page.goto(`/levels/${LEVELS[10]!.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await expect(page.locator('.cm-content')).toBeFocused();
});
