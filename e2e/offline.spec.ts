import { test, expect, clickLevel, pressKeys, readSave } from './fixtures';
import { readFileSync, writeFileSync } from 'node:fs';
import { LEVELS } from '../src/levels';

// The update test rewrites dist/sw.js, so these tests must not overlap.
test.describe.configure({ mode: 'serial' });

test('installs as an app and keeps working offline, with progress kept', async ({ page, context }) => {
  await page.goto('/');
  // Installable: a manifest with icons.
  const manifest = await page.evaluate(async () => {
    const href = document.querySelector('link[rel="manifest"]')!.getAttribute('href')!;
    return (await fetch(href)).json();
  });
  expect(manifest).toMatchObject({ display: 'standalone', start_url: './' });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));

  // The service worker installs and caches every file.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  // Play the first level online.
  const first = LEVELS[0]!;
  await clickLevel(page, `level-${first.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();

  // Offline: reload, the game still loads, progress is there, and a level can be played.
  await context.setOffline(true);
  // A reload keeps the result page, from the cache.
  await page.reload();
  await expect(page.getByTestId('result')).toBeVisible();
  await page.getByTestId('nav-select').click();
  await expect(page.getByTestId('level-select')).toBeVisible();
  await expect(page.getByTestId(`level-${first.id}`).locator('[data-stars]')).toHaveAttribute('data-stars', '3');
  const second = LEVELS[1]!;
  await clickLevel(page, `level-${second.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, second.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.screenshot({ path: 'test-results/offline.png', fullPage: true });
  const save = await readSave(page);
  expect(save.records.map((r: { levelId: string }) => r.levelId)).toEqual([first.id, second.id]);
  await context.setOffline(false);
});

test('a new version replaces the old cache and keeps progress', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const first = LEVELS[0]!;
  await clickLevel(page, `level-${first.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  const oldCaches: string[] = await page.evaluate(() => caches.keys());
  expect(oldCaches).toHaveLength(1);

  // Publish a "new version": the same files under a new cache name, as a new build would.
  const swPath = 'dist/sw.js';
  const original = readFileSync(swPath, 'utf8');
  writeFileSync(swPath, original.replace(/vim-path-coach-[0-9a-f]+/, 'vim-path-coach-newversion'));
  try {
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update());
    await expect.poll(() => page.evaluate(() => caches.keys()), { timeout: 15_000 }).toEqual(['vim-path-coach-newversion']);
  } finally {
    writeFileSync(swPath, original);
  }

  await page.goto('/');
  await expect(page.getByTestId(`level-${first.id}`).locator('[data-stars]')).toHaveAttribute('data-stars', '3');
  expect((await readSave(page)).records).toHaveLength(1);
});

test('without a server address there is no leaderboard and no other players', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('nav-profile')).toBeVisible();
  await expect(page.getByTestId('nav-leaderboard')).toHaveCount(0);
  // The leaderboard and map addresses go home; settings has no account form.
  for (const path of ['/leaderboard', '/map']) {
    await page.goto(path);
    await expect(page.getByTestId('level-select')).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  }
  await page.goto('/profile/settings');
  await expect(page.getByTestId('settings')).toBeVisible();
  await expect(page.getByTestId('account')).toHaveCount(0);
});
