import type { Page } from '@playwright/test';
import { MemoryStore } from '../server/src/store';
import { LEVELS } from '../src/levels';
import { expect, test, unlockLevels } from './fixtures';
import { serve } from './server';

/** Pages that open from home, each with the way back and its title on top (stage 66). */
const PAGES = [`levels/${LEVELS[0]!.id}`, 'endless', 'endless/daily', 'windows', 'before-dark', 'chapters', 'real-vim'];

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
  const button = await row.locator('button').evaluate((b) => ({ cut: b.scrollWidth > b.clientWidth, top: b.getBoundingClientRect().top - b.parentElement!.getBoundingClientRect().top, height: b.getBoundingClientRect().height }));
  expect(button.cut).toBe(false);
  expect(button.top).toBeLessThan(button.height);
});

test('the menu stands in the same place on every page', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await serve(page, new MemoryStore());
  await unlockLevels(page, 40);
  let first: number[] | undefined;
  for (const path of ['', 'leaderboard', 'profile', 'profile/settings', ...PAGES]) {
    await page.goto(`/${path}`);
    await expect(page.locator('main').first()).toBeVisible();
    // Its own typeface is a pixel wider or narrower than the one shown until it is there.
    await page.evaluate(() => document.fonts.ready);
    const now = await page.locator('.app-header').evaluate((el) => [el, el.querySelector('.nav')!].flatMap((x) => [x.getBoundingClientRect().left, x.getBoundingClientRect().right].map(Math.round)));
    first ??= now;
    expect(now, path).toEqual(first);
  }
});

test('the records show progress as bars', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await unlockLevels(page, 40);
  await page.goto('/profile/records');
  const bar = page.getByTestId('stat-levels').locator('.xp-bar');
  const [whole, done] = await bar.evaluate((el) => [el, el.firstElementChild!].map((x) => x.getBoundingClientRect().width));
  expect(done! / whole!).toBeCloseTo(40 / LEVELS.length, 1);
});

test('the leaderboard starts with your own place; the text box keeps its label close and its buttons together', async ({ page }) => {
  await serve(page, new MemoryStore());
  await unlockLevels(page, 20);
  await page.goto('/leaderboard');
  const top = async (id: string) => (await page.getByTestId(id).boundingBox())!.y;
  expect(await top('board-next')).toBeLessThan(await top('board-golf-section'));
  await page.goto('/endless/own');
  const [label, area, start, stop] = await Promise.all(['label', '#own-text-input', '[data-testid=endless-own-start]', '[data-testid=endless-own-stop]'].map(async (s) => (await page.locator(`.own-text ${s}`).boundingBox())!));
  expect(area!.y - label!.y - label!.height).toBeLessThan(8);
  expect(start!.y - area!.y - area!.height).toBeGreaterThanOrEqual(12);
  expect(Math.abs(start!.y - stop!.y)).toBeLessThanOrEqual(2);
});

test('on a phone the menu keeps its height with and without the sound button', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const tops: number[] = [];
  for (const path of ['', 'endless']) {
    await page.goto(`/${path}`);
    // Measured from the top of the page: a slow Firefox may have scrolled to the editor already.
    tops.push(await page.locator('.app-header .nav').evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY)));
  }
  await context.close();
  expect(tops[1]).toBe(tops[0]);
});

test('with a scrollbar that takes room, as on Windows, home has none along the bottom', async ({ playwright, baseURL, launchOptions }) => {
  // Playwright hides scrollbars, so the other tests cannot see one.
  const browser = await playwright.chromium.launch({ ...launchOptions, ignoreDefaultArgs: ['--hide-scrollbars'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.goto(baseURL!);
    await page.locator('.way-map canvas').first().waitFor();
    const bars = await page.evaluate(() => ({ side: innerWidth - document.documentElement.clientWidth, bottom: innerHeight - document.documentElement.clientHeight }));
    expect(bars.side).toBeGreaterThan(0);
    expect(bars.bottom).toBe(0);
  } finally {
    await browser.close();
  }
});
