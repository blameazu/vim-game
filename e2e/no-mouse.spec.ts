import { chromium, type Page } from '@playwright/test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseKeys } from '../src/core/keys';
import { LEVELS } from '../src/levels';
import { expect, pressKeys, test, unlockLevels } from './fixtures';

/** Stage 105: the whole site without a mouse, and made larger. */

const index = (id: string) => LEVELS.findIndex((l) => l.id === id);
const editor = (page: Page) => page.locator('.cm-content');
const start = async (page: Page, id: string) => {
  await unlockLevels(page, index(id));
  await page.goto(`/levels/${id}`);
  await expect(editor(page)).toBeFocused();
};

test('home, chapters, level, result and the next level, with the keyboard only', async ({ page }) => {
  await unlockLevels(page, index('word-E'));
  await page.goto('/');
  await expect(page.getByTestId('continue')).toBeFocused();
  await page.getByTestId('chapters-link').focus();
  await page.keyboard.press('Enter');
  // The new page's title has the focus; Enter takes the way on.
  await expect(page.locator('main h1')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', 'word-E');
  await expect(editor(page)).toBeFocused();
  await pressKeys(page, LEVELS[index('word-E')]!.recommended.keys);
  // A screen reader hears the title, then the stars and the keys.
  const title = page.locator('.result-title');
  await expect(title).toBeFocused();
  await expect(title).toHaveAccessibleDescription(/3.*6 keys/);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', LEVELS[index('word-E') + 1]!.id);
  await expect(editor(page)).toBeFocused();
});

test('Tab walks past the editor, Esc comes back to it, and neither is a key of the level', async ({ page }) => {
  await start(page, 'word-E');
  // While playing, Tab stays in the editor.
  await page.keyboard.press('Tab');
  await expect(editor(page)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(editor(page)).not.toBeFocused();
  await expect(page.locator('.focus-overlay')).toContainText('Esc');
  await page.keyboard.press('Tab');
  await expect(editor(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(editor(page)).not.toBeFocused();
  expect(await page.evaluate(() => !!(document.querySelector('.cm-content')!.compareDocumentPosition(document.activeElement!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(editor(page)).toBeFocused();
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await page.keyboard.press('l');
  await expect(page.getByTestId('key-count')).toHaveText('1');
});

test('in the middle of typing or of a command, Tab stays in the editor', async ({ page }) => {
  const level = LEVELS.find((l) => l.kind === 'edit' && l.recommended.keys[0] === 'i')!;
  await start(page, level.id);
  await page.keyboard.press('i');
  await page.keyboard.press('Tab');
  await expect(editor(page)).toBeFocused();
  // Even for someone who walked out and came back in with Tab.
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(editor(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(editor(page)).toBeFocused();
  await expect(page.getByTestId('game')).toHaveAttribute('data-mode', 'insert');
  await expect(page.getByTestId('key-count')).toHaveText('1');
});

test('a screen reader hears the mode and the targets, not every key', async ({ page }) => {
  await start(page, 'word-E');
  const spoken = page.getByTestId('spoken');
  await expect(spoken).toHaveText('-- NORMAL -- Target 1 of 3');
  await page.keyboard.press('l');
  await expect(page.getByTestId('key-count')).toHaveText('1');
  await expect(spoken).toHaveText('-- NORMAL -- Target 1 of 3');
  // No live region around the number that changes with each key.
  expect(await page.getByTestId('key-count').evaluate((el) => !!el.closest('[role=status], [aria-live]'))).toBe(false);
  // A wrong key is said.
  expect(await page.getByTestId('hint').getAttribute('aria-live')).toBe('polite');
});

test('zoomed to 200%, the mission is read first and the first key brings the whole text', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 });
  await start(page, 'word-E');
  await expect(page.locator('#mission-h')).toBeInViewport();
  await page.keyboard.press('l');
  await expect(page.locator('.cm-editor')).toBeInViewport({ ratio: 1 });
});

test('zoomed to 200%, an endless round starts with the cursor in sight', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 });
  await unlockLevels(page, index('word-E'));
  await page.goto('/endless');
  await page.getByTestId('endless-track-edit').click();
  const main = page.getByTestId('endless');
  for (let i = 0; i < 8; i++) {
    await expect(page.locator('.cm-fat-cursor').first()).toBeInViewport({ ratio: 1 });
    const id = await main.getAttribute('data-round');
    await pressKeys(page, parseKeys((await main.getAttribute('data-best'))!.replace(/ /g, '')));
    await expect(main).not.toHaveAttribute('data-round', id!);
  }
});

test("the browser's own text size counts, and the columns make room for it", async ({ baseURL, browserName }) => {
  test.skip(browserName !== 'chromium', 'starts its own Chromium, so it says nothing about another browser');
  // Only a profile can set it, and only the full browser reads that.
  const profile = mkdtempSync(join(tmpdir(), 'large-text-'));
  mkdirSync(join(profile, 'Default'));
  writeFileSync(join(profile, 'Default', 'Preferences'), JSON.stringify({ webkit: { webprefs: { default_font_size: 32 } } }));
  const context = await chromium.launchPersistentContext(profile, { channel: 'chromium', viewport: { width: 1280, height: 800 }, locale: 'en-US', serviceWorkers: 'block', ...(baseURL ? { baseURL } : {}) });
  const page = await context.newPage();
  await unlockLevels(page, index('word-E'));
  await page.goto('/levels/word-E');
  await expect(editor(page)).toBeFocused();
  // The editor's letters are at least as large as the browser was asked for.
  expect(await editor(page).evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(32);
  // The words of the mission keep a readable width.
  expect((await page.locator('.mission-words').boundingBox())!.width).toBeGreaterThan(700);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/', '/chapters', '/endless', '/profile/settings', '/levels/word-E']) {
      await page.goto(path);
      await expect(page.locator('main')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
  await context.close();
});
