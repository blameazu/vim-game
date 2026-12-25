import type { Page } from '@playwright/test';
import { MemoryStore } from '../server/src/store';
import { STORAGE_KEY } from '../src/core/storage';
import { LEVELS } from '../src/levels';
import { expect, test } from './fixtures';
import { account, serve } from './server';

/** Stage 83: pages with nothing to show, a server that does not answer, long names, and the keyboard's way through. */
const LONG = 'wwwwwwwwwwwwwwwwwwww';

const finished = (page: Page, n: number) =>
  page.addInitScript(
    ([key, save]) => localStorage.setItem(key!, save!),
    [STORAGE_KEY, JSON.stringify({ version: 4, records: [], best: Object.fromEntries(LEVELS.slice(0, n).map((l) => [l.id, { levelVersion: l.version, stars: 3, keys: l.recommended.keys.length }])), personalBest: {}, review: {} })] as const,
  );

test('a new player finds the way to the first level on the dojo and the records, not a page of zeros', async ({ page }) => {
  await serve(page, new MemoryStore());
  for (const path of ['profile', 'profile/records']) {
    await page.goto(`/${path}`);
    await page.getByTestId('first-step-play').click();
    await expect(page).toHaveURL(new RegExp(`/levels/${LEVELS[0]!.id}$`));
  }
});

test('a leaderboard that cannot be reached says so once, and loads by itself when the connection is back', async ({ page, errors }) => {
  const state = { down: true };
  await serve(page, new MemoryStore(), state);
  await finished(page, 30);
  await page.goto('/leaderboard');
  await expect(page.getByTestId('board-status')).toHaveCount(1);
  await expect(page.getByText('Cannot reach the leaderboard.')).toHaveCount(1);
  // The way through the chapters is known without a server.
  await expect(page.getByTestId('map-you')).toBeVisible();
  state.down = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByTestId('board-golf-section')).toContainText('Nobody here yet.');
  await expect(page.getByTestId('board-status')).toHaveCount(0);
  errors.length = 0; // The browser logs each failed request.
});

test('Try again keeps the focus while it tries, and hands it on when it worked', async ({ page, errors }) => {
  const state = { down: true };
  await serve(page, new MemoryStore(), state);
  await page.goto('/leaderboard');
  const retry = page.getByTestId('board-retry');
  await retry.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Cannot reach the leaderboard.')).toBeVisible();
  // The first message is there from the start: a press while the try still runs would be ignored.
  await expect(retry).toHaveAttribute('aria-disabled', 'false');
  await expect(retry).toBeFocused();
  state.down = false;
  await page.keyboard.press('Enter');
  await expect(retry).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  errors.length = 0;
});

test('names of 20 wide letters fit a phone, in the tables and in the header', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await serve(page, new MemoryStore());
  await finished(page, 30);
  await page.goto('/profile/settings');
  await account(page, 'up', LONG, 'a long password');
  await expect(page.getByTestId('signed-in')).toContainText(LONG);
  await expect(page.getByTestId('sync-status')).toContainText('Progress synced.');
  await page.goto('/leaderboard');
  await expect(page.getByTestId('board-progress')).toContainText(LONG);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const nav = await page.locator('.nav-link').evaluateAll((links) => new Set(links.map((l) => Math.round(l.getBoundingClientRect().top))).size);
  expect(nav, 'lines of the header links').toBe(1);
});

test('the keyboard is never dropped: a new page, a closed question and a sent form keep the focus', async ({ page }) => {
  await serve(page, new MemoryStore());
  await page.goto('/');
  // The link that led here is gone, so the title of the new page is read out.
  await page.getByTestId('chapters-link').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'All chapters' })).toBeFocused();
  await page.goBack();
  await expect(page.getByTestId('continue')).toBeFocused();

  await page.getByTestId('nav-profile').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle('Dojo · Me · Vim Path Coach');
  await expect(page.getByTestId('nav-profile')).toBeFocused();

  await page.getByTestId('profile-tab-settings').click();
  await page.getByTestId('reset').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('reset')).toBeFocused();

  await account(page, 'up', 'ana', 'a long password');
  await expect(page.getByTestId('recovery')).toBeFocused();
  await page.getByTestId('recovery-done').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('signed-in')).toBeFocused();
  await page.getByTestId('new-code').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('account').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('new-code')).toBeFocused();
});

test('a page that was never loaded, without a connection: it says so and the way home still works', async ({ page, context, errors }) => {
  await serve(page, new MemoryStore());
  await page.goto('/');
  await expect(page.getByTestId('continue')).toBeVisible();
  await context.setOffline(true);
  await page.getByTestId('nav-profile').click();
  await expect(page.getByTestId('error')).toContainText('there is no connection');
  await page.getByRole('button', { name: 'Back to home' }).click();
  await expect(page.getByTestId('continue')).toBeVisible();
  errors.length = 0; // React and the browser log the failed file.
});
