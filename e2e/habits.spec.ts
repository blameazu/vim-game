import { LEVELS } from '../src/levels';
import { expect, openLevel, pressKeys, test, unlockLevels } from './fixtures';

/** Stage 115: the first levels for someone with the habits of an ordinary editor. */

test('typing goes on after a click beside the text, and no key is lost', async ({ page }) => {
  await openLevel(page, LEVELS[0]!.id);
  const editor = page.locator('.cm-content');
  // In the margin beside the title: beside a line of the editor the browser puts the cursor into that line.
  const { y } = (await page.locator('.game-title').boundingBox())!;
  await page.mouse.click(5, y + 5);
  await expect(editor).not.toBeFocused();
  await expect(page.locator('.focus-overlay')).toBeVisible();
  // Neither a shortcut of the browser nor a key that scrolls is meant for the text.
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Space');
  await expect(editor).not.toBeFocused();
  await pressKeys(page, ['i', 'V']);
  await expect(editor).toBeFocused();
  await expect(page.locator('.focus-overlay')).toHaveCount(0);
  // In the middle of a word too.
  await page.mouse.click(5, y + 5);
  await expect(editor).not.toBeFocused();
  await pressKeys(page, ['i', 'm', '<Esc>']);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('result-keys')).toHaveText('5 keys');
});

test('a letter typed on a button does not go to the text', async ({ page }) => {
  await openLevel(page, LEVELS[0]!.id);
  await page.getByTestId('hint-button').focus();
  await page.keyboard.press('i');
  await expect(page.getByTestId('hint-button')).toBeFocused();
  await expect(page.getByTestId('key-count')).toHaveText('0');
});

test('a word typed as in another editor: Esc says how to get the text back', async ({ page }) => {
  await unlockLevels(page, 5);
  const hint = page.getByTestId('hint');
  // Level 2 has no undo yet, level 3 has.
  for (const [i, way] of [[1, 'F2 starts over'], [2, 'u takes it back']] as const) {
    await openLevel(page, LEVELS[i]!.id);
    await pressKeys(page, ['i', 'm', '<Space>', 'i', 's', '<Esc>']);
    await expect(hint).toContainText(`not in the target. ${way}`);
  }
  await pressKeys(page, ['u']);
  await expect(hint).not.toContainText('not in the target');
});

test('the recommended ways of the first chapter never hear that they lead away', async ({ page }) => {
  await unlockLevels(page, 5);
  for (const level of LEVELS.filter((l) => l.chapter === 0)) {
    await openLevel(page, level.id);
    for (const key of level.recommended.keys.slice(0, -1)) {
      await pressKeys(page, [key]);
      await expect(page.getByTestId('hint')).not.toContainText('ⓘ');
    }
  }
});

test('Caps Lock is named also after the player did press i', async ({ page }) => {
  await openLevel(page, LEVELS[0]!.id);
  const hint = page.getByTestId('hint');
  for (const key of ['I', 'V', 'M']) {
    await page.locator('.cm-content').evaluate((el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: `Key${k}`, bubbles: true, cancelable: true, modifierCapsLock: true })), key);
    await expect(hint).toContainText('Caps Lock is on');
  }
});

test('a click in the text names the keys that move', async ({ page }) => {
  await unlockLevels(page, 6);
  for (const [i, says] of [[0, 'needs no moving'], [5, 'Use h j k l.']] as const) {
    await openLevel(page, LEVELS[i]!.id);
    await page.locator('.cm-line').first().click();
    await expect(page.getByTestId('hint')).toContainText(says);
  }
});

test('after three tries without a finish, help is offered from the start and moves nothing', async ({ page }) => {
  await openLevel(page, LEVELS[0]!.id);
  const top = () => page.locator('.cm-editor').evaluate((el) => el.getBoundingClientRect().top);
  const before = await top();
  for (let i = 0; i < 3; i++) {
    await expect(page.getByTestId('stuck')).toHaveCount(0);
    await pressKeys(page, ['i', 'x', '<Esc>']);
    await page.keyboard.press('F2');
    await expect(page.getByTestId('key-count')).toHaveText('0');
    await expect(page.locator('.cm-content')).toBeFocused();
  }
  await expect(page.getByTestId('stuck')).toContainText('F4 shows a hint');
  expect(await top()).toBe(before);
  await pressKeys(page, LEVELS[0]!.recommended.keys);
  await page.getByTestId('retry').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('stuck')).toHaveCount(0);
});
