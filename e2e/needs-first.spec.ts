import type { Page } from '@playwright/test';
import { expect, openLevel, pressKeys, test, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';
import { parseKeys } from '../src/core/keys';

const said = '.dock';
const editorText = (page: Page) => page.locator('.cm-content .cm-line').allTextContents();

test('a command that needs something first says what', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  for (const [level, keys, text] of [
    ['cgn-dot', 'cgn', 'nothing has been searched for yet. Search first, with * or /'],
    ['cgn-dot', 'n', 'nothing has been searched for yet'],
    ['cgn-dot', '.', 'Make the first change yourself'],
    ['search', 'n', 'Search first, with /.'],
    ['repeat-find', ';', 'Press f and a letter first'],
    ['macro-q', '@a', 'Nothing is recorded there yet'],
    ['mark-delete', "d'a", 'That mark is not set yet'],
    ['register-zero', 'p', 'nothing to paste yet'],
    ['again-at-colon', '@:', 'Type one first'],
    ['again-at-colon', '@@', 'you have not played one yet'],
    ['jump-back', '<C-o>', 'you have not jumped yet'],
    ['jump-forward', '<C-i>', 'Press <C-o> first'],
    ['select-again', 'gv', 'Select something first'],
  ] as const) {
    await openLevel(page, level);
    const before = await editorText(page);
    await pressKeys(page, parseKeys(keys));
    await expect(page.locator(said), `${level} ${keys}`).toContainText(text);
    expect(await editorText(page)).toEqual(before);
  }
});

test('says nothing of the kind once it has happened', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'cgn-dot');
  await pressKeys(page, parseKeys('*cgnentry<Esc>.'));
  await expect(page.locator(said)).not.toContainText('first');
  expect((await editorText(page)).filter((l) => l.includes('entry'))).toHaveLength(2);
});

test('a writing assistant is told to stay out, and cannot change the text', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'cgn-dot');
  const content = page.locator('.cm-content');
  await expect(content).toHaveAttribute('data-enable-grammarly', 'false');
  await expect(content).toHaveAttribute('data-gramm', 'false');
  await expect(content).toHaveAttribute('spellcheck', 'false');
  await pressKeys(page, ['l', 'h']);
  const before = await editorText(page);
  // The suggestion is clicked, so it comes on its own: the editor misses a write in the very moment it redraws.
  await page.waitForTimeout(500);
  // What such an extension does when a suggestion is accepted: it writes into the page itself.
  await content.locator('.cm-line').first().evaluate((el) => { el.textContent = 'Let item = get();'; });
  await expect.poll(() => editorText(page)).toEqual(before);
  // A button of its own over the corner takes no keys away.
  await page.evaluate(() => {
    const host = document.createElement('grammarly-extension');
    host.style.cssText = 'position:absolute;z-index:9999;width:60px;height:36px;right:0;bottom:0';
    document.querySelector('.cm-editor')!.after(host);
  });
  await pressKeys(page, parseKeys('*cgnentry<Esc>..'));
  await expect(page.getByTestId('result')).toBeVisible();
});

test('typing still works after something else wrote into the page', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'cgn-dot');
  await pressKeys(page, parseKeys('*cgnent'));
  const line = page.locator('.cm-content .cm-line').nth(1);
  await expect(line).toHaveText('use(ent);');
  await line.evaluate((el) => { el.textContent = 'use(event);'; });
  await expect(line).toHaveText('use(ent);');
  await pressKeys(page, parseKeys('ry<Esc>..'));
  await expect(page.getByTestId('result')).toBeVisible();
});
