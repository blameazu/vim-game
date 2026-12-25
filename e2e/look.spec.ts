import type { Page } from '@playwright/test';
import { LEVELS } from '../src/levels';
import { expect, pressKeys, test, unlockLevels } from './fixtures';

/** Stage 76: the look of the main screens. */

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('home has one filled button, and says how far the end of the chapter is', async ({ page }) => {
  const at = LEVELS.findIndex((l) => l.chapter === 3) + 1;
  const left = LEVELS.filter((l) => l.chapter === 3).length - 1;
  await unlockLevels(page, at);
  await page.goto('/');
  await expect(page.locator('.btn-primary')).toHaveCount(1);
  await expect(page.locator('.btn-primary')).toHaveAttribute('data-testid', 'continue');
  await expect(page.getByTestId('lead-chapter')).toContainText(`Chapter 3, Precise jumps: ${left} levels to go`);
  await expect(page.locator('.pip-done')).toHaveCount(1);
});

test('practice is under the path on a wide screen, and after today on a narrow one', async ({ page }) => {
  await unlockLevels(page, 20);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
  const [path, practice, side] = [await box('.home-path'), await box('.practice'), await box('.home-side')];
  expect(practice.y).toBeGreaterThanOrEqual(path.y + path.height);
  expect(practice.x).toBe(path.x);
  expect(side.y).toBe(path.y);
  await page.setViewportSize({ width: 700, height: 768 });
  const [first, today, last] = [await box('.home-path'), await box('.home-side'), await box('.practice')];
  expect(today.y).toBeGreaterThanOrEqual(first.y + first.height);
  expect(last.y).toBeGreaterThanOrEqual(today.y + today.height);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test('the key bar follows the stars a try can still earn', async ({ page }) => {
  await unlockLevels(page, 10);
  const level = LEVELS.find((l) => l.id === 'move-w-b')!;
  await page.goto(`/levels/${level.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  const bar = page.getByTestId('key-budget');
  await expect(bar).toHaveAttribute('data-stars', '3');
  const three = level.recommended.keys.length;
  await pressKeys(page, Array.from({ length: three + 1 }, (_, i) => (i % 2 ? 'h' : 'l')));
  await expect(bar).toHaveAttribute('data-stars', '2');
  await pressKeys(page, Array.from({ length: three }, (_, i) => (i % 2 ? 'h' : 'l')));
  await expect(bar).toHaveAttribute('data-stars', '1');
  await expect.poll(() => bar.evaluate((el) => Math.round(el.querySelector('.budget-used')!.getBoundingClientRect().width - el.clientWidth))).toBe(0);
});

test('the result compares the keys on one scale', async ({ page }) => {
  await unlockLevels(page, 10);
  await page.goto('/levels/move-w-b');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, ['l', 'l', 'l', 'l', 'l', 'l', 'w', 'w', 'j', 'w', 'w', 'b', 'b']);
  await expect(page.getByTestId('result')).toBeVisible();
  const widths = await page.locator('.score-table > div').evaluateAll((rows) => rows.map((r) => parseFloat(getComputedStyle(r, '::after').width)));
  expect(widths[1]! / widths[0]!).toBeCloseTo(8 / 13, 1);
  await expect(page.locator('.btn-primary').filter({ visible: true })).toHaveCount(1);
});

test('endless practice goes quiet while typing, and comes back with the mouse or a rest', async ({ page }) => {
  await unlockLevels(page, 20);
  await page.goto('/endless');
  await expect(page.locator('.cm-content')).toBeFocused();
  const stats = page.getByTestId('endless-stats');
  const READABLE = 0.65; // the small words keep a contrast of 3 to 1
  const opacity = async () => Number(await stats.evaluate((el) => getComputedStyle(el).opacity));
  await expect.poll(opacity).toBe(1);
  await page.keyboard.press('l');
  await expect.poll(opacity).toBeLessThan(1);
  expect(await opacity()).toBeGreaterThanOrEqual(READABLE);
  await page.mouse.move(40, 40);
  await page.mouse.move(60, 60);
  await expect.poll(opacity).toBe(1);
  await page.keyboard.press('l');
  await expect.poll(opacity).toBeLessThan(1);
  expect(await opacity()).toBeGreaterThanOrEqual(READABLE);
  await expect.poll(opacity).toBe(1);
});

test('a finished chapter keeps both of its buttons on one line', async ({ page }) => {
  await unlockLevels(page, 20);
  for (const width of [1366, 700, 390]) {
    await page.setViewportSize({ width, height: 768 });
    await page.goto('/chapters');
    const [drill, play] = [(await page.getByTestId('route-drill-1').boundingBox())!, (await page.getByTestId('route-play-1').boundingBox())!];
    expect(Math.abs(drill.y - play.y), `${width}`).toBeLessThan(2);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  }
});

test('commands not learned yet share one line on the growth tab', async ({ page }) => {
  await unlockLevels(page, 10);
  await page.goto('/profile');
  await expect(page.getByTestId('skill-w')).toBeVisible();
  await expect(page.getByTestId('skill-gg')).toHaveCount(0);
  await expect(page.locator('.skill-later').filter({ hasText: 'gg' })).toHaveCount(1);
});
