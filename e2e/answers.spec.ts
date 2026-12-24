import type { Page } from '@playwright/test';
import { LEVELS } from '../src/levels';
import { expect, pressKeys, test, unlockLevels } from './fixtures';

/** Stage 107: each kind of finish has its own answer. */

const level = LEVELS.find((l) => l.id === 'word-E')!;
const at = LEVELS.indexOf(level);

/** The pitches of the notes, and the bursts. */
const watch = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { notes: number[]; bursts: string[] };
    w.notes = [];
    w.bursts = [];
    // The pitch of every note is set this way (src/ui/sound.ts); volumes are far below 20.
    const set = AudioParam.prototype.setValueAtTime;
    AudioParam.prototype.setValueAtTime = function (this: AudioParam, value: number, when: number) {
      if (value > 20) w.notes.push(value);
      return set.call(this, value, when);
    };
    new MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) if (n instanceof HTMLElement && n.className.startsWith('fx-burst')) w.bursts.push(n.className);
    }).observe(document, { childList: true, subtree: true });
  });
const bursts = (page: Page) => page.evaluate(() => (window as unknown as { bursts: string[] }).bursts);
const open = async (page: Page) => {
  await page.goto(`/levels/${level.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
};
const finish = async (page: Page, keys: string[] = level.recommended.keys) => {
  await pressKeys(page, keys);
  await expect(page.getByTestId('result')).toBeVisible();
};
const wrap = (page: Page) => page.locator('.editor-wrap');

test('a target reached with wasted keys answers smaller than a clean one, and only 3 stars end big', async ({ page }) => {
  await watch(page);
  await unlockLevels(page, at);
  await open(page);
  await finish(page);
  expect(await bursts(page)).toEqual(['fx-burst', 'fx-burst', 'fx-burst fx-burst-big']);
  await page.keyboard.press('r');
  await expect(page.locator('.cm-content')).toBeFocused();
  await finish(page, [...'lhlhlhlh', ...level.recommended.keys]);
  expect((await bursts(page)).slice(3)).toEqual(['fx-burst fx-burst-small', 'fx-burst', 'fx-burst']);
});

test('a new best: the bar goes from the old length to the new one', async ({ page }) => {
  await unlockLevels(page, at);
  await open(page);
  await finish(page, ['l', 'h', ...level.recommended.keys]);
  await expect(page.locator('.score-shorter')).toHaveCount(0);
  await page.keyboard.press('r');
  await expect(page.locator('.cm-content')).toBeFocused();
  await finish(page);
  const bar = page.locator('.score-shorter');
  await expect(bar).toHaveCount(1);
  const [was, part] = await bar.evaluate((el) => ['--was', '--part'].map((v) => Number(getComputedStyle(el).getPropertyValue(v))));
  expect(was).toBeGreaterThan(part!);
});

test('the fourth try that works is marked, the same finish again passes sooner', async ({ page }) => {
  await unlockLevels(page, at);
  await open(page);
  for (let i = 0; i < 3; i++) {
    await pressKeys(page, ['l', 'l', 'l', 'l']);
    await expect(page.getByTestId('key-count')).toHaveText('4');
    await page.keyboard.press('F2');
    await expect(page.getByTestId('key-count')).toHaveText('0');
  }
  await pressKeys(page, level.recommended.keys);
  await expect(wrap(page)).toHaveAttribute('data-answer', 'at-last');
  await expect(page.getByTestId('result')).toBeVisible();
  const gap = () => page.locator('.score-stars').evaluate((el) => getComputedStyle(el).getPropertyValue('--star-gap'));
  expect(await gap()).toBe('220ms');
  await page.keyboard.press('r');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, level.recommended.keys);
  await expect(wrap(page)).toHaveAttribute('data-answer', 'again');
  await expect(page.getByTestId('result')).toBeVisible();
  expect(await gap()).toBe('90ms');
});

test('reduced motion: nothing moves, and the sounds are still told apart', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watch(page);
  await unlockLevels(page, at);
  await open(page);
  await finish(page, ['l', 'h', ...level.recommended.keys]);
  await page.keyboard.press('r');
  await expect(page.locator('.cm-content')).toBeFocused();
  await finish(page);
  expect(await bursts(page)).toEqual([]);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  // The sound of the shorter bar ends on a note that no star has.
  await expect.poll(() => page.evaluate(() => (window as unknown as { notes: number[] }).notes.some((hz) => Math.abs(hz - 1760) < 10))).toBe(true);
});
