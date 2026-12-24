import { test, expect, clickLevel, pressKeys, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';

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
