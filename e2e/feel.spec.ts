import type { Page } from '@playwright/test';
import { test, expect, contrastOf, openLevel, pressKeys, settle, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';

const index = (id: string) => LEVELS.findIndex((l) => l.id === id);
const find = LEVELS[index('find-f')]!;
const edit = LEVELS[index('delete-dd')]!;

/** Counts every sound source that starts, and what the effect layer ever held. */
async function watch(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { sounds: number; effects: string[] };
    w.sounds = 0;
    w.effects = [];
    for (const type of [OscillatorNode, AudioBufferSourceNode]) {
      const start = type.prototype.start;
      type.prototype.start = function (this: AudioScheduledSourceNode, ...args: []) {
        w.sounds++;
        return start.apply(this, args);
      };
    }
    new MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) if (n instanceof HTMLElement && /^fx-/.test(n.className)) w.effects.push(`${n.className}|${n.textContent}`);
    }).observe(document, { childList: true, subtree: true });
  });
}
const sounds = (page: Page) => page.evaluate(() => (window as unknown as { sounds: number }).sounds);
const effects = (page: Page) => page.evaluate(() => (window as unknown as { effects: string[] }).effects);

test('targets burst, the streak counts targets without a wasted key, and effects clean up', async ({ page }) => {
  await watch(page);
  await unlockLevels(page, index('find-f'));
  await openLevel(page, find.id);
  // f y (recommended), then two wasted keys before f m, then F a.
  await pressKeys(page, find.recommended.keys.slice(0, 2));
  await expect(page.getByTestId('streak')).toHaveCount(0);
  await pressKeys(page, ['f', 'm']);
  await expect(page.getByTestId('streak')).toContainText('×2');
  await pressKeys(page, ['h', 'F', 'a']);
  await expect(page.getByTestId('goal-progress')).toHaveText('Level complete!');
  await expect(page.getByTestId('streak')).toHaveCount(0);
  // One key too many: not the big one of 3 stars.
  expect(await effects(page)).toEqual(['fx-burst|', 'fx-burst|×2', 'fx-burst|']);
  await expect(page.locator('#fx > *')).toHaveCount(0);
  await expect(page.getByTestId('result')).toBeVisible();
});

test('a line that becomes right lights up', async ({ page }) => {
  await watch(page);
  await unlockLevels(page, index('delete-dd'));
  await openLevel(page, edit.id);
  await pressKeys(page, edit.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  expect((await effects(page)).filter((e) => e.startsWith('fx-line')).length).toBeGreaterThan(0);
});

test('reduced motion: no effects and no sliding cursor, and the game still says what happened', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watch(page);
  await unlockLevels(page, index('find-f'));
  await openLevel(page, find.id);
  await pressKeys(page, find.recommended.keys.slice(0, 4));
  await expect(page.getByTestId('streak')).toContainText('×2');
  expect(await effects(page)).toEqual([]);
  expect(await page.locator('.cm-fat-cursor').first().evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
});

test('sound plays, turns off from the header without leaving the editor, and stays off', async ({ page }) => {
  await watch(page);
  await unlockLevels(page, index('find-f'));
  await openLevel(page, find.id);
  // A new player hears effects (x does nothing here) but no click on every key.
  await pressKeys(page, ['l']);
  expect(await sounds(page)).toBe(0);
  await pressKeys(page, ['x']);
  expect(await sounds(page)).toBe(1);
  await page.getByTestId('sound-button').click();
  await expect(page.getByTestId('sound-button')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.cm-content')).toBeFocused();
  const before = await sounds(page);
  await pressKeys(page, ['l', 'w', 'x']);
  expect(await sounds(page)).toBe(before);
  await page.reload();
  await expect(page.getByTestId('sound-button')).toHaveText('♪ Sound off');

  // Settings can add the key clicks, and that choice is kept.
  await page.goto('/profile/settings');
  await expect(page.getByTestId('sound-off')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('sound-all').click();
  await page.goto(`/levels/${find.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, ['l']);
  expect(await sounds(page)).toBeGreaterThan(0);
  await settle(page);
});

test('the finish: Enter skips the pause, stars are heard, and a new best says what it beat', async ({ page }) => {
  await watch(page);
  // Finished before with 99 keys.
  await unlockLevels(page, index('find-f') + 1);
  await openLevel(page, find.id);
  await pressKeys(page, find.recommended.keys);
  await expect(page.locator('.editor-cleared')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('improved')).toHaveText(`New best for you here: 99 → ${find.recommended.keys.length} keys.`);
  // Enter opened the result once and did not go on to the next level.
  const before = await sounds(page);
  await expect.poll(() => sounds(page)).toBeGreaterThan(before);
  await expect(page).toHaveURL(/find-f\/result$/);
  // The same play again beats nothing.
  await page.keyboard.press('r');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, find.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('improved')).toHaveCount(0);
});

test('Insert mode has a caret that can be seen, and the frame follows the mode', async ({ page }) => {
  const level = LEVELS[index('append-a')]!;
  await unlockLevels(page, index('append-a'));
  await openLevel(page, level.id);
  const outline = () => page.locator('.cm-editor').evaluate((el) => getComputedStyle(el).outlineColor);
  const normal = await outline();
  await pressKeys(page, ['a']);
  await expect(page.getByTestId('mode')).toHaveText('-- INSERT --');
  expect(await outline()).not.toBe(normal);
  const caret = page.locator('.cm-cursorLayer .cm-cursor-primary');
  expect(await caret.evaluate((el) => parseFloat(getComputedStyle(el).borderLeftWidth))).toBeGreaterThanOrEqual(2);
  expect(await contrastOf(caret, 'borderLeftColor')).toBeGreaterThan(7);
});

test('the status bar shows an unfinished command, and the stars still in reach', async ({ page }) => {
  await unlockLevels(page, index('find-f'));
  await openLevel(page, find.id);
  const rec = find.recommended.keys.length;
  const now = page.getByTestId('stars-now');
  await expect(now).toContainText(`3 stars: ${rec} or fewer`);
  await pressKeys(page, ['f']);
  await expect(page.getByTestId('waiting')).toHaveText('f…');
  await pressKeys(page, ['<Esc>']);
  await expect(page.getByTestId('waiting')).toHaveCount(0);
  await pressKeys(page, Array.from({ length: rec - 2 }, () => 'l'));
  await expect(now).toHaveAttribute('data-stars', '3');
  await pressKeys(page, ['l']);
  await expect(now).toContainText(`2 stars: ${Math.floor(rec * 1.5)} or fewer`);
  await pressKeys(page, Array.from({ length: rec }, () => 'h'));
  await expect(now).toContainText('finish for 1 star');
});

test('edit levels count the right lines, then say how to finish', async ({ page }) => {
  const level = LEVELS[index('append-a')]!;
  if (level.kind !== 'edit') throw new Error('append-a is an edit level');
  await unlockLevels(page, index('append-a'));
  await openLevel(page, level.id);
  const goal = page.getByTestId('goal-progress');
  await expect(goal).toHaveText(/^\d of \d+ lines? right$/);
  // Everything but the last Esc.
  expect(level.recommended.keys.at(-1)).toBe('<Esc>');
  await pressKeys(page, level.recommended.keys.slice(0, -1));
  await expect(goal).toHaveText('Text matches. Press Esc.');
  await pressKeys(page, ['<Esc>']);
  await expect(page.getByTestId('result')).toBeVisible();
});
