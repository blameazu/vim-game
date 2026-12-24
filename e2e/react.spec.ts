import type { Page } from '@playwright/test';
import { LEVELS } from '../src/levels';
import { expect, pressKeys, test, unlockLevels } from './fixtures';

/** Stage 79: how the game answers a key. */

const words = LEVELS.find((l) => l.id === 'move-w-b')!;
const open = async (page: Page, path: string) => {
  await page.goto(path);
  await expect(page.locator('.cm-content')).toBeFocused();
};
const editorTop = (page: Page) => page.locator('.cm-editor').evaluate((e) => Math.round(e.getBoundingClientRect().top + scrollY));

test('tapping on past the last target does not leave the result; after a rest the letters work', async ({ page }) => {
  await unlockLevels(page, 10);
  await open(page, `/levels/${words.id}`);
  await pressKeys(page, words.recommended.keys);
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('l');
    await page.waitForTimeout(80);
  }
  await expect(page.getByTestId('result')).toBeVisible();
  await page.waitForTimeout(350);
  await page.keyboard.press('l');
  await expect(page.getByTestId('level-select')).toBeVisible();
});

test('a refused key shows on the editor frame, with reduced motion too, and then it goes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await unlockLevels(page, 10);
  await open(page, `/levels/${words.id}`);
  // The mark is short: note that it came instead of racing it.
  await page.evaluate(() => {
    new MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) if ((n as HTMLElement).id === 'fx-refused') document.body.dataset.refused = String((n as HTMLElement).offsetWidth > 0);
    }).observe(document.body, { childList: true, subtree: true });
  });
  await pressKeys(page, ['w']);
  await expect(page.locator('body')).not.toHaveAttribute('data-refused', /.*/);
  await pressKeys(page, ['x']);
  await expect(page.locator('body')).toHaveAttribute('data-refused', 'true');
  await expect(page.locator('#fx-refused')).toHaveCount(0);
});

test('the editor stays where it is while the player edits', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  for (const id of ['op-challenge', 'edit-challenge', 'visual-v', 'tag-block', 'clip-copy']) {
    const level = LEVELS.find((l) => l.id === id)!;
    await open(page, `/levels/${id}`);
    const top = await editorTop(page);
    for (const k of level.recommended.keys.slice(0, -1)) {
      await pressKeys(page, [k]);
      expect(await editorTop(page), `${id}, after ${k}`).toBe(top);
    }
  }
});

test('the editor stays where it is from round to round in endless practice, news included', async ({ page }) => {
  await unlockLevels(page, 20);
  await open(page, '/endless');
  const main = page.getByTestId('endless');
  const top = await editorTop(page);
  for (let i = 0; i < 20; i++) {
    const id = await main.getAttribute('data-round');
    await pressKeys(page, (await main.getAttribute('data-best'))!.split(' '));
    await expect(main).not.toHaveAttribute('data-round', id!);
    expect(await editorTop(page), `round ${i + 1}`).toBe(top);
  }
});

test('the end of a sprint is heard', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { sounds: number };
    w.sounds = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, ...args: []) {
      w.sounds++;
      return start.apply(this, args);
    };
  });
  await page.clock.install();
  await unlockLevels(page, 20);
  await open(page, '/endless');
  await page.getByTestId('endless-mode-sprint').click();
  await page.keyboard.press('l');
  const before = await page.evaluate(() => (window as unknown as { sounds: number }).sounds);
  await page.clock.runFor(61_000);
  await expect(page.getByTestId('endless-sprint-end')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { sounds: number }).sounds)).toBeGreaterThan(before);
});

test('with Windows high contrast the cursor and the bars are still there', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await unlockLevels(page, 10);
  await open(page, `/levels/${words.id}`);
  await pressKeys(page, ['w']);
  const color = (sel: string) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).backgroundColor);
  const ground = await color('.cm-editor');
  expect(await color('.cm-fat-cursor')).not.toBe(ground);
  expect(await color('.budget-used')).not.toBe(ground);
});
