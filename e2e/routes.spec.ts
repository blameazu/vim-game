import { test, expect, clickLevel, pressKeys, settle, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';
import { MemoryStore } from '../server/src/store';
import { account, serve } from './server';
import { SETTINGS_KEY } from '../src/core/settings';

// The dev server points at http://api.test; answer it with empty boards.
test.beforeEach(async ({ page }) => {
  await page.route('http://api.test/**', (r) =>
    r.fulfill({ json: r.request().url().endsWith('/leaderboard') ? { total: LEVELS.length, rows: [], me: null } : { rows: [], me: null } }),
  );
});

test('every page has its own address: direct open, reload and browser back work', async ({ page }) => {
  await unlockLevels(page, 3);
  for (const [path, id] of [
    ['/profile', 'dojo'],
    ['/profile/records', 'stats'],
    ['/profile/settings', 'settings'],
    ['/leaderboard', 'leaderboard'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByTestId(id)).toBeVisible();
    await page.reload();
    await expect(page.getByTestId(id)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  }
  // The tab says which page it is.
  await expect(page).toHaveTitle('Leaderboard · Vim Path Coach');
  // Old addresses open the new place.
  for (const [from, to, id] of [
    ['/dojo', '/profile', 'dojo'],
    ['/stats', '/profile/records', 'stats'],
    ['/map', '/leaderboard', 'map'],
  ] as const) {
    await page.goto(from);
    await expect(page.getByTestId(id)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${to}$`));
  }

  // A level by address, then back to where we came from.
  const lv = LEVELS[2]!;
  await page.goto('/');
  await clickLevel(page, `level-${lv.id}`);
  await expect(page).toHaveURL(new RegExp(`/levels/${lv.id}$`));
  await expect(page).toHaveTitle(`${lv.title.en} · Vim Path Coach`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.reload();
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.goBack();
  await expect(page.getByTestId('continue')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page.goForward();
  await expect(page).toHaveURL(new RegExp(`/levels/${lv.id}$`));

  // The nav bar and the tabs move between pages, and back returns.
  await page.getByTestId('nav-profile').click();
  await expect(page).toHaveURL(/\/profile$/);
  await page.getByTestId('profile-tab-records').click();
  await expect(page).toHaveURL(/\/profile\/records$/);
  await expect(page.getByTestId('profile-tab-records')).toHaveAttribute('aria-current', 'page');
  await page.getByTestId('nav-leaderboard').click();
  await expect(page).toHaveURL(/\/leaderboard$/);
  await page.goBack();
  await expect(page.getByTestId('stats')).toBeVisible();
});

test('the result page replaces the level page, and back goes home', async ({ page }) => {
  const first = LEVELS[0]!;
  await page.goto('/');
  await clickLevel(page, `level-${first.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/levels/${first.id}/result`));
  await page.goBack();
  await expect(page.getByTestId('continue')).toBeVisible();
});

test('locked or unknown levels go to the home page', async ({ page }) => {
  await page.goto(`/levels/${LEVELS[10]!.id}`);
  await expect(page.getByTestId('continue')).toBeVisible();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await page.goto('/levels/no-such-level');
  await expect(page.getByTestId('continue')).toBeVisible();
  await page.goto('/practice/1');
  await expect(page.getByTestId('continue')).toBeVisible();
});

test('going back just as the page appears still changes the screen', async ({ page }) => {
  // The address changes right after the first screen is drawn, before React has run its effects.
  await page.addInitScript(() => {
    const seen = new MutationObserver(() => {
      if (!document.querySelector('main')) return;
      seen.disconnect();
      history.pushState(null, '', '/leaderboard');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    seen.observe(document, { childList: true, subtree: true });
  });
  await page.goto('/');
  await expect(page).toHaveURL(/leaderboard$/);
  await expect(page.getByTestId('nav-leaderboard')).toHaveAttribute('aria-current', 'page');
});

test('a double click on the way out of a level stays in the game', async ({ page }) => {
  await page.goto('about:blank');
  await page.goto('/');
  await clickLevel(page, `level-${LEVELS[0]!.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  // Both clicks arrive before the browser has gone back.
  await page.getByTestId('game').getByRole('button', { name: '← Levels' }).evaluate((b: HTMLElement) => {
    b.click();
    b.click();
  });
  await expect(page.getByTestId(`level-${LEVELS[0]!.id}`)).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/:\d+\/$/);
  // And the same button works again later.
  await clickLevel(page, `level-${LEVELS[0]!.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.getByTestId('game').getByRole('button', { name: '← Levels' }).click();
  await expect(page).toHaveURL(/:\d+\/$/);
});

test('with large text on the smallest phone, no page is wider than the screen', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await serve(page, new MemoryStore());
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [SETTINGS_KEY, JSON.stringify({ version: 1, textSize: 'l' })]);
  await page.goto('/profile/settings');
  await account(page, 'up', 'a_name_of_20_letters', 'correct horse');
  await page.getByTestId('recovery-done').click();
  await expect(page.getByTestId('sync-status')).toHaveText(/synced|in your account/);
  for (const path of ['/', '/profile', '/profile/records', '/profile/settings', '/leaderboard', '/chapters', '/real-vim', '/windows', '/before-dark', '/endless', '/practice/0', `/shortest/${new Date().toISOString().slice(0, 10)}`, `/levels/${LEVELS[5]!.id}`]) {
    await page.goto(path);
    await expect(page.locator('main')).toBeVisible();
    if (path === '/leaderboard') await expect(page.getByTestId('board-progress')).toContainText('a_name_of_20_letters');
    await settle(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(1);
  }
  // Every way through the menu can be read, also when the name is short, and so can the puzzles of earlier days.
  await page.goto('/');
  await expect(page.getByTestId('nav-profile')).toBeVisible();
  await settle(page);
  await page.evaluate(() => {
    document.querySelector('.nav-name')!.textContent = 'Me';
    document.querySelectorAll('details').forEach((d) => (d.open = true));
  });
  for (const link of await page.locator('.nav-link').all()) expect((await link.boundingBox())!.width).toBeGreaterThan(30);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'everything unfolded').toBeLessThanOrEqual(0);
});
