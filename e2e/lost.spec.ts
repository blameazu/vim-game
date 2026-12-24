import type { Page } from '@playwright/test';
import { LEVELS } from '../src/levels';
import { expect, openLevel, pressKeys, test, unlockLevels } from './fixtures';

/** Stage 122: lost in the middle of a level. The screen has to say what state Vim is in and how to get back. */
test.beforeEach(({ page }) => unlockLevels(page, LEVELS.length));

const vimLine = (page: Page) => page.locator('.cm-vim-message');
const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!;

for (const height of [768, 620]) {
  test(`what Vim says stands above the bar and the hint, at ${height} px`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height });
    await openLevel(page, 'sub-all');
    await pressKeys(page, [...':s/tot/total/g', '<CR>']);
    await expect(vimLine(page)).toHaveText('E486: Pattern not found: tot');
    const [line, dock] = [await box(page, '.cm-vim-message'), await box(page, '.dock')];
    expect(line.y + line.height).toBeLessThanOrEqual(dock.y + 1);
    expect(dock.y + dock.height).toBeLessThanOrEqual(height + 1);
    await expect(page.getByTestId('hint')).toContainText("tot is not on the cursor's line");
    await expect(page.getByTestId('hint')).toContainText(':%s works on every line');
  });
}

test('a recording shows until q, also after a search and an error', async ({ page }) => {
  await openLevel(page, 'macro-count');
  await pressKeys(page, ['q', 'a', ...'/zzz', '<CR>']);
  await expect(vimLine(page)).toHaveText('E486: Pattern not found: zzz');
  await pressKeys(page, ['j']);
  await expect(vimLine(page)).toHaveText('recording @a');
  await pressKeys(page, [...'/role', '<CR>']);
  await expect(vimLine(page)).toHaveText('recording @a');
  await pressKeys(page, [...'5@a']);
  await expect(page.getByTestId('hint')).toContainText('Still recording. Press q to stop');
  await pressKeys(page, ['q']);
  await expect(vimLine(page)).toHaveCount(0);
  await pressKeys(page, ['j', 'k']);
  await expect(vimLine(page)).toHaveCount(0);
});

test('a second q that begins another recording is pointed out', async ({ page }) => {
  await openLevel(page, 'macro-q');
  await pressKeys(page, [...'qaI"', '<Esc>', 'q']);
  await pressKeys(page, [...'A",', '<Esc>', 'q', 'j']);
  await expect(page.getByTestId('hint')).toContainText('That q began a new recording');
  await expect(vimLine(page)).toHaveText('recording @j');
});

test('letters selected where whole lines are wanted: said when copied and again when pasted, gone after u', async ({ page }) => {
  const hint = page.getByTestId('hint');
  await openLevel(page, 'visual-line');
  await pressKeys(page, ['v', 'j', 'y']);
  await expect(hint).toContainText('The bar said VISUAL');
  await expect(hint).toContainText('V selects whole lines');
  await pressKeys(page, ['G']);
  await expect(hint).not.toContainText('The bar said');
  await pressKeys(page, ['p']);
  await expect(hint).toContainText('The bar said VISUAL');
  await pressKeys(page, ['u', 'V', 'j', 'j', 'y', 'G', 'p']);
  await expect(hint).not.toContainText('The bar said');
});

test('a command left half way names what may follow, and i on a selection does not type', async ({ page }) => {
  const hint = page.getByTestId('hint');
  await openLevel(page, 'shift-lines');
  await pressKeys(page, ['>', 'j']);
  await expect(hint).toContainText('>j is not used in this level. Vim is still waiting: finish with >>');
  await openLevel(page, 'visual-line');
  await pressKeys(page, ['v', 'i', 'e']);
  await expect(hint).toContainText('While text is selected, i does not start typing.');
});

test('undone too far: Ctrl-r is named where the level has it, and praise goes with the change', async ({ page }) => {
  const hint = page.getByTestId('hint');
  await openLevel(page, 'ctrl-challenge');
  await pressKeys(page, ['u']);
  await expect(hint).toContainText('Nothing left to undo');
  await expect(hint).not.toContainText('Too far?');
  await pressKeys(page, ['<C-a>', 'u', 'u']);
  await expect(hint).toContainText('Too far? <C-r> brings the changes back');
  await openLevel(page, 'global-delete');
  await pressKeys(page, [...':g/e/d', '<CR>']);
  await expect(page.getByTestId('first-use')).toBeVisible();
  await pressKeys(page, ['u']);
  await expect(page.getByTestId('first-use')).toHaveCount(0);
});
