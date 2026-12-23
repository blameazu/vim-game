import type { Page } from '@playwright/test';
import { LEVELS } from '../src/levels';
import { expect, test } from './fixtures';

/** Pages that open from home, each with the way back and its title on top (stage 66). */
const PAGES = [`levels/${LEVELS[0]!.id}`, 'endless', 'endless/daily', 'windows', 'chapters', 'real-vim'];

const header = (page: Page) =>
  page.locator('main .game-header').evaluate((el) => {
    const back = el.querySelector('button')!;
    const h1 = el.querySelector('h1')!;
    const [b, t] = [back.getBoundingClientRect(), h1.getBoundingClientRect()];
    const [bs, ts] = [getComputedStyle(back), getComputedStyle(h1)];
    return { back: [back.textContent, b.left, bs.color, bs.borderTopColor, bs.fontSize], gap: Math.round(t.left - b.right), sameLine: t.top < b.bottom && t.bottom > b.top, title: [ts.color, ts.fontSize, ts.fontWeight] };
  });

for (const width of [1366, 700, 390]) {
  test(`at ${width} px every page has the same way back and title, and fits the screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 });
    let first: Awaited<ReturnType<typeof header>> | undefined;
    for (const path of PAGES) {
      await page.goto(`/${path}`);
      const now = await header(page);
      first ??= now;
      expect(now, path).toEqual(first);
      expect(now.sameLine, path).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
    }
    await page.goto('/profile/settings');
    await expect(page.getByTestId('settings')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

test('on a phone, a found command keeps its button whole and on the first line', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 768 });
  await page.goto('/chapters');
  await page.getByTestId('route-search').fill('w');
  const row = page.getByTestId('route-found').locator('li').first();
  const button = await row.locator('button').evaluate((b) => ({ cut: b.scrollWidth > b.clientWidth, top: b.getBoundingClientRect().top - b.parentElement!.getBoundingClientRect().top }));
  expect(button.cut).toBe(false);
  expect(button.top).toBeLessThan(20);
});
