import { test, expect, openLevel, pressKeys, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';
import { parseKeys } from '../src/core/keys';

// Stage 48: what made people stop in the middle of the path.

const open = async (page: Parameters<typeof openLevel>[0], id: string) => {
  await unlockLevels(page, LEVELS.findIndex((l) => l.id === id));
  await openLevel(page, id);
};

test('@a with the q forgotten says that it is still recording, and does no harm', async ({ page }) => {
  await open(page, 'macro-q');
  await pressKeys(page, parseKeys('qaI"<Esc>A",<Esc>j@a'));
  await expect(page.getByTestId('hint')).toContainText('Still recording');
  await pressKeys(page, parseKeys('@a'));
  await expect(page.locator('.cm-line')).toHaveText(['"red",', 'green', 'blue']);
  await expect(page.getByTestId('mode')).toHaveText('-- NORMAL --');
});

test('a replace that finds nothing says so in the words of Vim, and the level says what to check', async ({ page }) => {
  await open(page, 'sub-s');
  await pressKeys(page, parseKeys(':s/ture/off/<CR>'));
  await expect(page.locator('.cm-panels')).toContainText('E486: Pattern not found: ture');
  await expect(page.getByTestId('hint')).toContainText('Nothing changed');
  await pressKeys(page, parseKeys(':s/true/off/<CR>'));
  await expect(page.getByTestId('result')).toBeVisible();
});

test('on a small laptop, target, text, status and hint of a long level are on screen together', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await open(page, 'macro-count');
  for (const part of [page.getByTestId('target'), page.locator('.cm-editor'), page.locator('.status-bar'), page.getByTestId('hint')]) await expect(part).toBeInViewport({ ratio: 1 });
});

test('the cursor is never under the status bar', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await open(page, 'hash');
  const clear = () =>
    page.evaluate(() => {
      const view = (window as any).__gameView;
      return document.querySelector('.dock')!.getBoundingClientRect().top - view.coordsAtPos(view.state.selection.main.head).bottom;
    });
  await expect.poll(clear).toBeGreaterThanOrEqual(0);
  await pressKeys(page, ['#']);
  await expect.poll(clear).toBeGreaterThanOrEqual(0);
});

test('the end of a chapter shows how far you are and opens its real task', async ({ page }) => {
  await open(page, 'macro-challenge');
  await pressKeys(page, LEVELS.find((l) => l.id === 'macro-challenge')!.recommended.keys);
  await expect(page.getByTestId('way-done')).toContainText('in this part');
  await page.getByTestId('new-task-html-list').click();
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', 'task-html-list');
});

test('after the last chapter the card names no tasks: the big button leads to them (stage 139)', async ({ page }) => {
  await unlockLevels(page, LEVELS.length - 1);
  await openLevel(page, LEVELS.at(-1)!.id);
  await pressKeys(page, LEVELS.at(-1)!.recommended.keys);
  await expect(page.getByTestId('path-end')).toBeVisible();
  await expect(page.getByTestId('new-tasks')).toHaveCount(0);
  await expect(page.getByTestId('next')).toContainText('real task');
  // Keys are read one by one, so a coding font must not draw >= as one sign.
  for (const sel of ['kbd', 'code']) expect(await page.locator(sel).first().evaluate((el) => getComputedStyle(el).fontVariantLigatures)).toBe('none');
});
