import type { Page } from '@playwright/test';
import { allowClipboard, test, expect, pressKeys, readSave, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';
import { parseKeys } from '../src/core/keys';
import { MemoryStore } from '../server/src/store';
import { account, serve } from './server';

/** Accounts, sync and the leaderboard as a player meets them (stage 64). */

const SETTINGS = '/profile/settings';

async function finish(page: Page, index: number) {
  await page.goto(`/levels/${LEVELS[index]!.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[index]!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
}

/** The browser reports refused requests on its own; the test checks what the player sees. */
const dropHttpErrors = (errors: string[]) => {
  const other = errors.filter((e) => !/status of 4\d\d/.test(e));
  errors.length = 0;
  expect(other).toEqual([]);
};

const doneOf = async (page: Page) => Object.keys((await readSave(page)).best).sort();

test('someone who played first is told what an account is for, and signs up', async ({ page }) => {
  await serve(page, new MemoryStore());
  await page.goto(SETTINGS);
  await expect(page.getByTestId('account-tab-in')).toHaveAttribute('aria-pressed', 'true');
  await finish(page, 0);
  await page.goto(SETTINGS);
  await expect(page.getByTestId('account-tab-up')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('account-intro')).toContainText('Your 1 finished level is only in this browser');
  // Capital letters are not an error: names are small letters.
  await page.getByTestId('account-username').fill('Ada');
  await expect(page.getByTestId('account-username')).toHaveValue('ada');
  await page.getByTestId('account-password').fill('correct horse');
  await page.getByTestId('show-password').check();
  await expect(page.getByTestId('account-password')).toHaveAttribute('type', 'text');
  await page.getByTestId('account-submit').click();
  await page.getByTestId('recovery-done').click();
  await expect(page.getByTestId('sync-status')).toContainText('1 finished level is in your account');
});

test('a lost recovery code can be replaced, and the new one works', async ({ page, context, errors }) => {
  await allowClipboard(context);
  await serve(page, new MemoryStore());
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await expect(page.getByTestId('recovery')).toBeVisible();
  // Closed before the code was saved.
  await expect(page.getByTestId('recovery')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('recovery')).toHaveCount(0);
  await page.getByTestId('new-code').click();
  await page.getByTestId('confirm-password').fill('wrong password');
  await page.getByTestId('account-confirm').click();
  await expect(page.getByTestId('account-error')).toHaveText('Wrong password.');
  await page.getByTestId('confirm-password').fill('correct horse');
  await page.getByTestId('account-confirm').click();
  const code = (await page.getByTestId('recovery-code').textContent())!;
  await page.getByTestId('recovery-copy').click();
  await expect(page.getByTestId('recovery')).toContainText('Copied.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);
  await page.getByTestId('recovery-done').click();
  await page.getByTestId('sign-out').click();
  await account(page, 'forgot', 'ada', 'another horse', code);
  await expect(page.getByTestId('signed-in')).toContainText('ada');
  dropHttpErrors(errors);
});

test('a forgotten name: this browser remembers it, and a wrong try says where to look', async ({ page, errors }) => {
  await serve(page, new MemoryStore());
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  await page.getByTestId('sign-out').click();
  await page.reload();
  await expect(page.getByTestId('account-username')).toHaveValue('ada');
  await expect(page.getByTestId('account-help')).toHaveCount(0);
  await account(page, 'in', 'adda', 'correct horse');
  await expect(page.getByTestId('account-error')).toHaveText('Wrong username or password.');
  await expect(page.getByTestId('account-help')).toContainText('Forgot your username?');
  await page.getByTestId('account-names').click();
  await expect(page.getByTestId('leaderboard')).toBeVisible();
  dropHttpErrors(errors);
});

test('signed out by the server: the menu says so on every page, and nothing played meanwhile is lost', async ({ page, browser, errors }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  // The password changes on another device: every other session ends.
  const other = await browser.newContext();
  const page2 = await other.newPage();
  await serve(page2, store);
  await page2.goto(SETTINGS);
  await account(page2, 'in', 'ada', 'correct horse');
  await page2.getByRole('button', { name: 'Change password' }).click();
  await page2.getByTestId('confirm-password').fill('correct horse');
  await page2.getByLabel('New password').fill('another horse');
  await page2.getByTestId('account-confirm').click();
  await expect(page2.getByTestId('account-notice')).toContainText('Password changed');

  await finish(page, 0);
  await expect(page.getByTestId('nav-profile')).toHaveText('Sign in again');
  await page.reload();
  await page.getByTestId('nav-profile').click();
  await expect(page.getByTestId('account-expired')).toContainText('ada was signed out');
  await account(page, 'in', 'ada', 'another horse');
  await expect(page.getByTestId('sync-status')).toContainText('1 finished level is in your account');
  await expect(page.getByTestId('nav-profile')).toHaveText('ada');
  await page2.goto(SETTINGS);
  await expect.poll(() => doneOf(page2)).toEqual([LEVELS[0]!.id]);
  await other.close();
  dropHttpErrors(errors);
});

test('a second device is told what the account brought', async ({ page, browser }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await finish(page, 0);
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await expect(page.getByTestId('sync-status')).toHaveText(/synced/);
  const other = await browser.newContext();
  const page2 = await other.newPage();
  await serve(page2, store);
  await page2.goto(SETTINGS);
  await account(page2, 'in', 'ada', 'correct horse');
  await expect(page2.getByTestId('account-notice')).toHaveText('Your account brought 1 finished level to this device.');
  await other.close();
});

test('two players on one computer keep their own progress, in every open tab', async ({ page, context }) => {
  const store = new MemoryStore();
  await serve(context, store);
  await finish(page, 0);
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  await expect(page.getByTestId('sync-status')).toHaveText(/synced/);
  await page.getByTestId('sign-out').click();
  // Played after signing out: only this browser has it.
  await finish(page, 1);
  const second = await context.newPage();
  await second.goto('/');
  await expect(second.getByTestId('continue')).toBeVisible();

  await page.goto(SETTINGS);
  await account(page, 'up', 'bob', 'battery staple');
  await page.getByTestId('recovery-done').click();
  await expect(page.getByTestId('mixed')).toContainText('2 finished levels here came from ada. Are ada and bob both you?');
  await page.getByTestId('mixed').screenshot({ path: 'test-results/account-mixed.png' });
  await page.getByTestId('mixed-apart').click();
  await expect(page.getByTestId('signed-in')).toContainText('bob');
  await expect(page.getByTestId('sync-status')).toHaveText(/synced/);
  expect(await doneOf(page)).toEqual([]);
  // The other tab does not bring ada's progress back.
  await second.bringToFront();
  await expect(second.getByTestId('nav-profile')).toHaveText('bob');
  await finish(second, 0);
  expect(await doneOf(second)).toEqual([LEVELS[0]!.id]);
  await expect.poll(async () => Object.keys(JSON.parse((await store.getSave(2))?.data ?? '{}').best ?? {})).toEqual([LEVELS[0]!.id]);

  // ada comes back, and has both levels: also the one that was never uploaded.
  await second.close();
  await page.goto(SETTINGS);
  await page.getByTestId('sign-out').click();
  await account(page, 'in', 'ada', 'correct horse');
  await page.getByTestId('mixed-apart').click();
  await expect(page.getByTestId('sync-status')).toContainText('2 finished levels are in your account');
  expect(await doneOf(page)).toEqual([LEVELS[0]!.id, LEVELS[1]!.id].sort());
});

test('a new account for the same person can bring the progress along', async ({ page }) => {
  await serve(page, new MemoryStore());
  await finish(page, 0);
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  await expect(page.getByTestId('sync-status')).toHaveText(/synced/);
  await page.getByTestId('sign-out').click();
  await account(page, 'up', 'ada2', 'correct horse');
  await page.getByTestId('mixed-bring').click();
  await expect(page.getByTestId('sync-status')).toContainText('1 finished level is in your account');
});

/** Finish endless rounds by their shortest paths. */
async function practice(page: Page, rounds: number) {
  const main = page.getByTestId('endless');
  for (let i = 0; i < rounds; i++) {
    const id = await main.getAttribute('data-round');
    await expect(page.locator('.cm-content')).toBeFocused();
    await pressKeys(page, parseKeys((await main.getAttribute('data-best'))!.replace(/ /g, '')));
    await expect(main).not.toHaveAttribute('data-round', id!);
  }
}

test('endless practice adds up over two devices', async ({ page, browser }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await unlockLevels(page, 3);
  await page.goto('/endless');
  await practice(page, 3);
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  await expect(page.getByTestId('sync-status')).toHaveText(/synced/);

  // The second device already has rounds of its own.
  const context = await browser.newContext({ locale: 'en-US' });
  const phone = await context.newPage();
  await serve(phone, store);
  await phone.goto('/endless');
  await practice(phone, 2);
  await expect(phone.getByTestId('endless-today')).toContainText('2/25');
  await phone.goto(SETTINGS);
  await account(phone, 'in', 'ada', 'correct horse');
  await expect(phone.getByTestId('sync-status')).toHaveText(/synced/);
  await phone.goto('/');
  await expect(phone.getByTestId('endless-entry-sub')).toContainText('5/25');
  // Leaving the practice sends it.
  await phone.getByTestId('endless-open').click();
  await practice(phone, 1);
  await expect(phone.getByTestId('endless-today')).toContainText('6/25');
  await phone.goBack();
  await expect(phone.getByTestId('endless-entry-sub')).toContainText('6/25');
  await expect.poll(async () => Object.values(JSON.parse((await store.getSave(1))!.data).endless.devices as Record<string, { data: { totalRounds: number } }>).map((d) => d.data.totalRounds).sort()).toEqual([3, 3]);

  await page.goto('/');
  await expect(page.getByTestId('endless-entry-sub')).toContainText('6/25');
  await context.close();
});

test('two players on one computer keep their own endless practice', async ({ page }) => {
  await serve(page, new MemoryStore());
  await page.goto('/endless');
  await practice(page, 2);
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  await expect(page.getByTestId('sync-status')).toHaveText(/synced/);
  await page.getByTestId('sign-out').click();
  await account(page, 'up', 'bob', 'battery staple');
  await page.getByTestId('recovery-done').click();
  // Practice alone is progress too.
  await expect(page.getByTestId('mixed')).toContainText('2 endless practice rounds here came from ada. Are ada and bob both you?');
  await page.getByTestId('mixed-apart').click();
  await expect(page.getByTestId('signed-in')).toContainText('bob');
  await page.goto('/endless');
  await expect(page.getByTestId('endless-today')).toContainText('0/25');
  await practice(page, 1);
  await page.goto(SETTINGS);
  await expect(page.getByTestId('sync-status')).toHaveText(/synced/);
  await page.getByTestId('sign-out').click();
  await account(page, 'in', 'ada', 'correct horse');
  await page.getByTestId('mixed-apart').click();
  await expect(page.getByTestId('sync-status')).toHaveText(/synced/);
  await page.goto('/endless');
  await expect(page.getByTestId('endless-today')).toContainText('2/25');
});

test('the seams of the first days: an account from another device, endless practice before level 10, two commands in one review', async ({ page }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await page.goto('/');
  // First visit on a second device: the way to the account is on the page.
  await page.getByTestId('intro-sign-in').click();
  await expect(page.getByTestId('account-tab-in')).toHaveAttribute('aria-pressed', 'true');
  for (const i of [0, 1, 2, 3, 4]) await finish(page, i);
  // Chapter 0 teaches x only: practicing it in endless rounds needs moves that come later.
  await expect(page.getByTestId('chapter-done')).toBeVisible();
  await expect(page.getByTestId('chapter-drill')).toHaveCount(0);
  await page.goto('/');
  await expect(page.getByTestId('endless-entry-sub')).toContainText('level 10');
  await page.getByTestId('endless-open').click();
  await practice(page, 1);
  await page.clock.setFixedTime(new Date(Date.now() + 86_400_000));
  await page.goto('/');
  await expect(page.getByTestId('endless-entry-sub')).not.toContainText('level 10');
});

/** 40 other players: the first ones far ahead, and the shortest path of level 1 found by all of them. */
async function crowd(store: MemoryStore, level = LEVELS[0]!) {
  for (let i = 0; i < 40; i++) {
    const id = (await store.createUser(`p${i}`, 'x', 'x', 0))!;
    await store.setProgress(id, 80 - 2 * i, 79 - 2 * i, i);
    await store.putScores(id, [{ level: level.id, version: level.version, keys: level.best.keys.length, verified: true, at: i }]);
  }
}

test('a beginner on a busy leaderboard: their place, the players around them, and who is next', async ({ page }) => {
  const store = new MemoryStore();
  await crowd(store);
  await serve(page, store);
  await unlockLevels(page, 5);
  await page.goto('/leaderboard');
  // Without an account too.
  const table = page.getByTestId('board-progress');
  await expect(page.getByTestId('board-next')).toHaveText('1 more level and you are level with p37.');
  await expect(table.locator('tr[aria-current="true"]')).toContainText('you, not signed in');
  await expect(table.locator('tr[aria-current="true"] td').first()).toHaveText('39');
  await expect(table.locator('tbody tr')).toHaveCount(3 + 1 + 5);
  await page.getByTestId('board-all').click();
  await expect(table.locator('tbody tr')).toHaveCount(41);
  await page.getByTestId('board-join').click();
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  await page.getByTestId('nav-leaderboard').click();
  await expect(table.locator('tr[aria-current="true"]')).toContainText('ada (you)');
});

test('the shortest path is first place, also for the forty-first player who finds it', async ({ page }) => {
  const store = new MemoryStore();
  // The first chapter shows no ranking (stage 109).
  const index = LEVELS.findIndex((l) => l.chapter > 0 && l.recommended.keys.length === l.best.keys.length);
  const level = LEVELS[index]!;
  await crowd(store, level);
  await serve(page, store);
  await unlockLevels(page, index);
  await finish(page, index);
  await expect(page.getByTestId('result-board-me')).toContainText('You share first place');
  await page.getByTestId('result-board').locator('summary').click();
  await page.getByTestId('result-board-join').click();
  await account(page, 'up', 'ada', 'correct horse');
  await expect(page.getByTestId('sync-status')).toHaveText(/synced/);
  await page.goto(`/levels/${level.id}`);
  await expect(page.getByTestId('level-board-me')).toContainText('You share first place');
});

test('at the end of a chapter, a player without an account is asked once', async ({ page }) => {
  await serve(page, new MemoryStore());
  const last = LEVELS.findIndex((l) => l.chapter === 2) - 1;
  await unlockLevels(page, last);
  await finish(page, last);
  await expect(page.getByTestId('account-ask')).toContainText('only in this browser');
  // One question at a time.
  await expect(page.getByTestId('stats-ask')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/account-ask.png', fullPage: true });
  await page.getByTestId('account-ask-no').click();
  await expect(page.getByTestId('account-ask')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('vim-path-coach/account-ask'))).toBe('no');
});

test('the end of the next chapter does not ask about an account again', async ({ page }) => {
  await serve(page, new MemoryStore());
  const last = LEVELS.findIndex((l) => l.chapter === 6) - 1;
  await unlockLevels(page, last);
  await finish(page, last);
  await expect(page.getByTestId('chapter-done')).toBeVisible();
  await expect(page.getByTestId('account-ask')).toHaveCount(0);
});
