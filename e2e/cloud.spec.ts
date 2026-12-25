import type { BrowserContext, Page } from '@playwright/test';
import { test, expect, pressKeys, readSave, unlockLevels } from './fixtures';
import { DAILY_BEGINNER, LEVELS, TASKS } from '../src/levels';
import { MemoryStore } from '../server/src/store';
import { account, serve } from './server';
import { golfForDate } from '../src/levels/golf';
import { utcDate } from '../src/core/daily';
import { RETRY_EVERY_MS, SYNC_EVERY_MS } from '../src/ui/useCloud';

async function finishFirstLevel(page: Page) {
  await page.getByTestId('nav-select').click();
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[0]!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
}

async function resetProgress(page: Page) {
  await page.getByTestId('reset').click();
  await page.getByTestId('confirm-yes').click();
}

test('two devices share progress through an account', async ({ page, browser }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await page.clock.install();
  await page.goto('/profile/settings');
  await account(page, 'up', 'ada', 'correct horse');
  const code = await page.getByTestId('recovery-code').textContent();
  expect(code).toMatch(/^([A-Z0-9]{4}-){4}[A-Z0-9]{4}$/);
  await page.getByTestId('account').screenshot({ path: 'test-results/account-recovery.png' });
  await page.getByTestId('recovery-done').click();
  await page.getByTestId('account').screenshot({ path: 'test-results/account-signed-in.png' });
  await expect(page.getByTestId('signed-in')).toContainText('ada');
  await finishFirstLevel(page);
  await expect.poll(async () => JSON.parse((await store.getSave(1))?.data ?? '{}').best?.[LEVELS[0]!.id]?.stars).toBe(3);

  // A second device: its own progress on level 2, then it signs in.
  const other: BrowserContext = await browser.newContext();
  const page2 = await other.newPage();
  await serve(page2, store);
  await page2.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded', '1');
      }
    },
    ['vim-path-coach/save', JSON.stringify({ version: 1, records: [], best: { [LEVELS[1]!.id]: { levelVersion: LEVELS[1]!.version, stars: 2, keys: 99 } } })],
  );
  await page2.goto('/profile/settings');
  await account(page2, 'in', 'ADA', 'correct horse');
  await expect(page2.getByTestId('sync-status')).toHaveText(/synced/);
  const merged = await readSave(page2);
  expect(merged.best[LEVELS[0]!.id]?.stars).toBe(3);
  expect(merged.best[LEVELS[1]!.id]?.stars).toBe(2);
  // The first device gets level 2 on its own: the periodic sync, a minute later.
  await page.getByTestId('result').getByRole('button', { name: /Levels|L\)/ }).first().click();
  await page.clock.runFor(SYNC_EVERY_MS + RETRY_EVERY_MS);
  await expect.poll(async () => (await readSave(page)).best[LEVELS[1]!.id]?.stars).toBe(2);
  await other.close();
});

test('the game keeps working when the server cannot be reached', async ({ page, errors }) => {
  const store = new MemoryStore();
  const state = { down: false };
  await serve(page, store, state);
  await page.clock.install();
  await page.goto('/profile/settings');
  await account(page, 'up', 'bob', 'long password');
  await page.getByTestId('recovery-done').click();
  state.down = true;
  await finishFirstLevel(page);
  expect((await readSave(page)).best[LEVELS[0]!.id]?.stars).toBe(3);
  await page.keyboard.press('l');
  await page.getByTestId('nav-profile').click();
  await page.getByTestId('profile-tab-settings').click();
  await expect(page.getByTestId('sync-status')).toContainText('Cannot reach the server');
  // When the server is back, the next retry syncs without any button.
  state.down = false;
  await page.clock.runFor(RETRY_EVERY_MS * 2);
  await expect(page.getByTestId('sync-status')).toHaveText(/synced/);
  expect(JSON.parse((await store.getSave(1))!.data).best[LEVELS[0]!.id].stars).toBe(3);
  // The browser logs each request that could not connect; nothing else may fail.
  const other = errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|CORS request did not succeed/.test(e));
  errors.length = 0;
  expect(other).toEqual([]);
});

for (const [trouble, says] of [
  ['database', 'could not take your progress just now'],
  ['limit', 'Cannot reach the server'],
] as const) {
  test(`a server past its daily limit (${trouble}): playing goes on, and everything arrives later`, async ({ page, errors }) => {
    const store = new MemoryStore();
    const state: Parameters<typeof serve>[2] = { down: false };
    let asked = 0;
    page.on('request', (r) => {
      if (r.url().startsWith('http://api.test/save')) asked++;
      open.add(r);
    });
    // The page's clock runs ahead of the real one: let each answer arrive, or the page gives up waiting for it.
    const open = new Set<unknown>();
    page.on('requestfinished', (r) => open.delete(r));
    page.on('requestfailed', (r) => open.delete(r));
    const minutes = async (n: number) => {
      for (let i = 0; i < n * 4; i++) {
        await page.clock.runFor(15_000);
        await expect.poll(() => open.size, { intervals: [5, 10, 20, 50] }).toBe(0);
      }
    };
    await serve(page, store, state);
    await page.clock.install();
    await page.goto('/profile/settings');
    await account(page, 'up', 'bob', 'long password');
    await page.getByTestId('recovery-done').click();
    await expect(page.getByTestId('sync-status')).toHaveText(/synced/);
    state.trouble = trouble;
    await finishFirstLevel(page);
    await page.reload();
    await expect(page.getByTestId('result')).toBeVisible();
    await page.goto(`/levels/${LEVELS[1]!.id}`);
    await expect(page.locator('.cm-content')).toBeFocused();
    await pressKeys(page, LEVELS[1]!.recommended.keys);
    await expect(page.getByTestId('result')).toBeVisible();
    await page.goto('/leaderboard');
    await expect(page.getByTestId('leaderboard')).toBeVisible();
    await page.goto('/profile/settings');
    await expect(page.getByTestId('sync-status')).toContainText(says);
    // Still signed in, and an open tab does not keep asking every few seconds.
    await expect(page.getByTestId('signed-in')).toContainText('bob');
    asked = 0;
    await minutes(60);
    expect(asked).toBeGreaterThan(5);
    expect(asked).toBeLessThan(25);
    state.trouble = null;
    await minutes(6);
    await expect(page.getByTestId('sync-status')).toHaveText(/synced/);
    expect(Object.keys(JSON.parse((await store.getSave(1))!.data).best).sort()).toEqual([LEVELS[0]!.id, LEVELS[1]!.id].sort());
    expect(await store.scores(1)).toHaveLength(2);
    // The browser logs each refused request; nothing else may fail.
    const other = errors.filter((e) => !/status of (429|500)|ERR_FAILED|CORS/.test(e));
    errors.length = 0;
    expect(other).toEqual([]);
  });
}

test('wrong passwords, a forgotten password, and deleting the account', async ({ page, errors }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await page.goto('/profile/settings');
  await page.getByTestId('account-tab-up').click();
  await page.getByTestId('account').screenshot({ path: 'test-results/account-signup.png' });
  await account(page, 'up', 'cyd', 'first password');
  const code = (await page.getByTestId('recovery-code').textContent())!;
  await page.getByTestId('recovery-done').click();
  await page.getByTestId('sign-out').click();
  await expect(page.getByTestId('account-notice')).toContainText('Signed out');
  await account(page, 'in', 'cyd', 'not it at all');
  await expect(page.getByTestId('account-error')).toHaveText('Wrong username or password.');
  // Forgot the password: the recovery code sets a new one and gives a new code.
  await account(page, 'forgot', 'cyd', 'second password', code.toLowerCase());
  const code2 = await page.getByTestId('recovery-code').textContent();
  expect(code2).not.toBe(code);
  await page.getByTestId('recovery-done').click();
  await expect(page.getByTestId('signed-in')).toContainText('cyd');
  // Delete: needs the password; the progress on this device stays.
  await finishFirstLevel(page);
  await page.keyboard.press('l');
  await page.getByTestId('nav-profile').click();
  await page.getByTestId('profile-tab-settings').click();
  await page.getByTestId('delete-account').click();
  await page.getByTestId('confirm-password').fill('second password');
  await page.getByTestId('account-confirm').click();
  await expect(page.getByTestId('account-notice')).toContainText('Account deleted');
  expect(await store.userByName('cyd')).toBeNull();
  expect((await readSave(page)).best[LEVELS[0]!.id]?.stars).toBe(3);
  // The browser logs the wrong-password answer (401); nothing else may fail.
  const other = errors.filter((e) => !e.includes('status of 401 (Unauthorized) http://api.test/login'));
  errors.length = 0;
  expect(other).toEqual([]);
});

test('feedback from the result screen, without an account', async ({ page }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await unlockLevels(page, 0);
  await page.goto('/');
  await finishFirstLevel(page);
  await page.getByTestId('feedback').locator('summary').click();
  await page.getByTestId('feedback-kind-idea').check();
  // Letters like r and l are shortcuts on this screen, but not while typing here.
  await page.getByTestId('feedback-message').pressSequentially('more levels please, really');
  await expect(page.getByTestId('result')).toBeVisible();
  await page.getByTestId('feedback').screenshot({ path: 'test-results/feedback.png' });
  await page.getByTestId('feedback-send').click();
  await expect(page.getByTestId('feedback-sent')).toBeVisible();
  expect(store.feedback).toHaveLength(1);
  expect(store.feedback[0]).toMatchObject({ kind: 'idea', message: 'more levels please, really', level: LEVELS[0]!.id, lang: 'en', userId: null });
  expect(store.feedback[0]!.agent).toMatch(/Chrome|Firefox/);
});

test('each level shows its fewest keys, the new finish included; the map shows where other players are', async ({ page }) => {
  const store = new MemoryStore();
  // Another player, already in chapter 1.
  const other = (await store.createUser('zoe', 'x', 'x', 0))!;
  const ch1 = LEVELS.findIndex((l) => l.chapter === 1);
  // The first chapter shows no ranking after a finish (stage 109).
  const level = LEVELS[ch1]!;
  await unlockLevels(page, ch1);
  await store.putScores(other, [{ level: level.id, version: level.version, keys: 99, verified: true, at: 0 }]);
  await store.setProgress(other, ch1 + 2, ch1 + 1, 0);
  await serve(page, store);
  await page.goto('/profile/settings');
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  await page.goto(`/levels/${level.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, level.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  // Right away the result screen ranks the finish, before the server has it.
  const result = page.getByTestId('result-board');
  await expect(result.locator('li')).toHaveCount(2);
  await expect(result.locator('li').first()).toContainText('ada (you)');
  await expect(result.locator('li[aria-current="true"]')).toContainText(String(level.recommended.keys.length));
  await expect(result.locator('li').nth(1)).toContainText('zoe');
  await page.screenshot({ path: 'test-results/result-board.png', fullPage: true });
  // Finishing a level syncs, and the sync sends the play.
  await expect
    .poll(async () => (await store.scores(2)).filter((s) => s.level === level.id).map((s) => [s.level, s.keys, s.verified]))
    .toEqual([[level.id, level.recommended.keys.length, level.kind === 'move']]);

  await page.goto(`/leaderboard/${level.id}`);
  const keys = page.getByTestId('board-keys');
  await expect(keys.locator('tbody tr')).toHaveCount(2);
  await expect(keys.locator('tbody tr').first()).toContainText('ada');
  // Players do not need to see which results the server replayed.
  await expect(page.getByTestId('leaderboard')).not.toContainText('checked');
  await expect(keys.locator('tr[aria-current="true"]')).toContainText('ada');
  await expect(page.getByTestId('board-progress').locator('tbody tr').first()).toContainText('zoe');
  await page.screenshot({ path: 'test-results/leaderboard.png', fullPage: true });
  // The board is next to the level while playing too.
  await page.goto(`/levels/${level.id}`);
  await expect(page.getByTestId('level-board').locator('li').first()).toContainText('ada (you)');
  await page.screenshot({ path: 'test-results/game-board.png', fullPage: true });
  await page.goto('/leaderboard');
  await expect(page.getByTestId('board-keys')).toHaveCount(0);

  // The route above the tables shows where everyone is.
  await expect(page.getByTestId(`map-players-${LEVELS[ch1]!.chapter}`)).toHaveText('zoe');
  await expect(page.getByTestId('map-you')).toBeVisible();
  // The old map address opens the leaderboard.
  await page.goto('/map');
  await expect(page).toHaveURL(/\/leaderboard$/);
  await expect(page.getByTestId('map')).toBeVisible();
});

test('a play the server does not know yet reaches the board after the server is updated', async ({ page, errors }) => {
  const store = new MemoryStore();
  const level = LEVELS[0]!;
  const state: { down: boolean; without?: string } = { down: false, without: level.id };
  await serve(page, store, state);
  await page.clock.install();
  await page.goto('/profile/settings');
  await account(page, 'up', 'ada', 'correct horse');
  await expect(page.getByTestId('account')).toContainText('ada');
  const refused = page.waitForResponse((r) => r.url().endsWith('/scores') && r.request().method() === 'POST' && r.status() === 200 && !!r.request().postData()?.includes('"keys"'));
  await finishFirstLevel(page);
  expect((await (await refused).json()).rejected).toEqual(['not-known-yet']);
  expect(await store.levelBoard(level.id, level.version, 5)).toEqual([]);
  delete state.without;
  await page.clock.setFixedTime(new Date(Date.now() + 86_400_000));
  await page.goto('/');
  await expect.poll(async () => (await store.levelBoard(level.id, level.version, 5)).length).toBe(1);
  // The browser itself reports each refused list.
  expect(errors.every((e) => e.includes('400'))).toBe(true);
  errors.length = 0;
});

test('a daily shortest finish goes to today’s board, checked on the server', async ({ page }) => {
  const store = new MemoryStore();
  await serve(page, store);
  const best: Record<string, unknown> = {};
  for (const l of LEVELS) best[l.id] = { levelVersion: l.version, stars: 1, keys: 99 };
  await page.addInitScript((save) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('vim-path-coach/save', save);
      sessionStorage.setItem('seeded', '1');
    }
  }, JSON.stringify({ version: 4, records: [], best, personalBest: {}, review: {}, growth: {} }));
  await page.goto('/profile/settings');
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  const level = golfForDate(utcDate(new Date()));
  await page.getByTestId('nav-select').click();
  await page.getByTestId('golf').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, level.best.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect.poll(async () => (await store.scores(1)).map((s) => [s.level, s.keys, s.verified])).toContainEqual([level.id, level.best.keys.length, true]);
  await page.goto('/leaderboard');
  const board = page.getByTestId('board-golf');
  await expect(board.locator('tbody tr')).toHaveCount(1);
  await expect(board.locator('tbody tr').first()).toContainText('ada');
  await expect(board.locator('tbody tr').first()).toContainText(String(level.best.keys.length));
  await expect(page.getByTestId('board-golf-section')).toContainText(`shortest path is ${level.best.keys.length} keys`);
  await page.screenshot({ path: 'test-results/leaderboard-golf.png', fullPage: true });
});

test('anonymous stats: without an answer, not asked again under the next levels', async ({ page }) => {
  await serve(page, new MemoryStore());
  await page.goto('/');
  await page.getByTestId('continue').click();
  for (const level of LEVELS.filter((l) => l.chapter === 0)) {
    await expect(page.locator('.cm-content')).toBeFocused();
    await expect(page.getByTestId('game')).toHaveAttribute('data-level', level.id);
    await pressKeys(page, level.recommended.keys);
    await expect(page.getByTestId('result')).toBeVisible();
    await expect(page.getByTestId('stats-ask')).toHaveCount(level === LEVELS[0] ? 1 : 0);
    await page.keyboard.press('Enter');
  }
});

test('anonymous stats: asked once after a level; yes sends totals with no account, no sends a nothing', async ({ page }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await page.goto('/');
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[0]!.recommended.keys);
  await expect(page.getByTestId('stats-ask')).toBeVisible();
  await page.screenshot({ path: 'test-results/stats-ask.png', fullPage: true });
  // Nothing was collected before the answer.
  expect(await store.listStats()).toEqual([]);
  await page.getByTestId('stats-yes').click();
  await expect(page.getByTestId('stats-ask')).toHaveCount(0);
  // The next level: a start and a finish go up.
  await page.keyboard.press('Enter');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[1]!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect
    .poll(async () => (await store.listStats()).map((s) => [s.level, s.starts, s.finishes, s.keys]))
    .toEqual([[LEVELS[1]!.id, 1, 1, LEVELS[1]!.recommended.keys.length]]);
  await expect(page.getByTestId('stats-ask')).toHaveCount(0);
  // Turning it off in the settings stops it.
  await page.goto('/profile/settings');
  await expect(page.getByTestId('stats-setting')).toBeChecked();
  await page.getByTestId('stats-setting').uncheck();
  await page.goto('/');
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[2]!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.waitForTimeout(500);
  expect((await store.listStats()).map((s) => s.level)).toEqual([LEVELS[1]!.id]);
});

test('a wrong password when changing it or deleting the account does not sign out', async ({ page, errors }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await page.goto('/profile/settings');
  await account(page, 'up', 'dee', 'first password');
  await page.getByTestId('recovery-done').click();
  await page.getByTestId('delete-account').click();
  await page.getByTestId('confirm-password').fill('not it at all');
  await page.getByTestId('account-confirm').click();
  await expect(page.getByTestId('account-error')).toHaveText('Wrong password.');
  await expect(page.getByTestId('signed-in')).toContainText('dee');
  const other = errors.filter((e) => !e.includes('status of 401'));
  errors.length = 0;
  expect(other).toEqual([]);
});

test('progress reset while the server is away stays reset once it is back', async ({ page, errors }) => {
  const store = new MemoryStore();
  const state = { down: false };
  await serve(page, store, state);
  await page.clock.install();
  await page.goto('/profile/settings');
  await account(page, 'up', 'eve', 'long password');
  await page.getByTestId('recovery-done').click();
  await finishFirstLevel(page);
  const cloudBest = async () => Object.keys(JSON.parse((await store.getSave(1))?.data ?? '{}').best ?? {});
  await expect.poll(cloudBest).toEqual([LEVELS[0]!.id]);
  state.down = true;
  await page.keyboard.press('l');
  await page.getByTestId('nav-profile').click();
  await page.getByTestId('profile-tab-settings').click();
  await resetProgress(page);
  await expect(page.getByTestId('sync-status')).toContainText('Cannot reach the server');
  state.down = false;
  // Every failed try in a row makes the next wait longer, and a slow browser may have fitted in two.
  await expect(async () => {
    await page.clock.runFor(RETRY_EVERY_MS * 2);
    await expect(page.getByTestId('sync-status')).toHaveText(/synced/, { timeout: 1000 });
  }).toPass();
  expect(await cloudBest()).toEqual([]);
  expect((await readSave(page)).best).toEqual({});
  errors.length = 0;
});

test('two tabs keep each other’s progress, and a reset counts in both', async ({ page, context }) => {
  await unlockLevels(page, 0);
  await page.goto('/');
  const second = await context.newPage();
  await second.goto('/');
  await second.getByTestId('continue').waitFor();
  await finishFirstLevel(page);
  // The second tab was open before: it knows the first level now, and plays the next one.
  await second.bringToFront();
  await second.getByTestId('continue').click();
  await expect(second).toHaveURL(new RegExp(`/levels/${LEVELS[1]!.id}$`));
  await expect(second.locator('.cm-content')).toBeFocused();
  await pressKeys(second, LEVELS[1]!.recommended.keys);
  await expect(second.getByTestId('result')).toBeVisible();
  const save = await readSave(second);
  expect(Object.keys(save.best).sort()).toEqual([LEVELS[0]!.id, LEVELS[1]!.id].sort());
  expect(save.records).toHaveLength(2);
  await page.goto('/profile/settings');
  await resetProgress(page);
  await second.keyboard.press('l');
  await expect(second.getByTestId('continue')).toBeVisible();
  await second.getByTestId('continue').click();
  await expect(second).toHaveURL(new RegExp(`/levels/${LEVELS[0]!.id}$`));
  expect((await readSave(second)).best).toEqual({});
});

test('extras that are not open yet do not open by address', async ({ page }) => {
  await page.goto('/');
  for (const path of [`/levels/${TASKS[0]!.id}?task=1`, `/levels/${DAILY_BEGINNER[0]!.id}`]) {
    await page.goto(path);
    await expect(page.getByTestId('level-select')).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  }
});

test('a reset reaches the other device, but one made signed out does not empty the account', async ({ page, browser }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await page.goto('/profile/settings');
  await account(page, 'up', 'fay', 'long password');
  await page.getByTestId('recovery-done').click();
  await finishFirstLevel(page);
  const cloudBest = async () => Object.keys(JSON.parse((await store.getSave(1))?.data ?? '{}').best ?? {});
  await expect.poll(cloudBest).toEqual([LEVELS[0]!.id]);

  // A second device resets what it has before signing in: the account's progress comes down.
  const other = await browser.newContext();
  const page2 = await other.newPage();
  await serve(page2, store);
  await page2.goto('/profile/settings');
  await resetProgress(page2);
  await account(page2, 'in', 'fay', 'long password');
  await expect.poll(async () => Object.keys((await readSave(page2)).best)).toEqual([LEVELS[0]!.id]);
  expect(await cloudBest()).toEqual([LEVELS[0]!.id]);

  // Signed in, a reset there empties the account, and the first device follows instead of bringing it back.
  await resetProgress(page2);
  await expect.poll(cloudBest).toEqual([]);
  await page.goto('/profile/settings');
  await expect.poll(async () => (await readSave(page)).best).toEqual({});
  expect(await cloudBest()).toEqual([]);
  await other.close();
});
