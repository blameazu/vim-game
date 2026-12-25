import type { BrowserContext, Page } from '@playwright/test';
import { test, expect, pressKeys, readSave } from './fixtures';
import { LEVELS } from '../src/levels';
import { MemoryStore } from '../server/src/store';
import { REQUEST_MS } from '../src/core/cloud';
import { RETRY_EVERY_MS, SYNC_EVERY_MS } from '../src/ui/useCloud';
import { account, serve } from './server';

/** Bad moments for the connection to go, for players with an account (stage 142). */

const SETTINGS = '/profile/settings';
const WEEK = 7 * 86_400_000;

/** The server does what these requests ask, but the answer to the first one never arrives. */
async function loseAnswer(page: Page, method: string, path: string) {
  let lost = false;
  await page.route(`http://api.test${path}`, async (route) => {
    if (lost || route.request().method() !== method) return route.fallback();
    lost = true;
    // The same request, sent the way the page would: `serve` answers it, and that answer is thrown away.
    await page.evaluate(
      async ([url, m, headers, body]) => {
        await fetch(url!, { method: m!, headers: JSON.parse(headers!), body: body || null }).then((r) => r.text());
      },
      [route.request().url(), method, JSON.stringify({ 'Content-Type': 'application/json', Authorization: (await route.request().headerValue('authorization')) ?? '' }), route.request().postData() ?? ''],
    );
    await route.abort('connectionreset');
  });
}

const dropNetworkErrors = (errors: string[]) => {
  const other = errors.filter((e) => !/status of 4\d\d|ERR_CONNECTION_RESET|ERR_INTERNET|ERR_FAILED|ERR_ABORTED|CORS request did not succeed/.test(e));
  errors.length = 0;
  expect(other).toEqual([]);
};

async function signedUp(page: Page) {
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  await expect(page.getByTestId('signed-in')).toContainText('ada');
}

test('the answer to a sign-up is lost: trying again finishes it, with a recovery code that works', async ({ page, errors }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await loseAnswer(page, 'POST', '/signup');
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await expect(page.getByTestId('account-error')).toBeVisible();
  expect(await store.userByName('ada')).not.toBeNull();
  await page.getByTestId('account-submit').click();
  const code = await page.getByTestId('recovery-code').textContent();
  await page.getByTestId('recovery-done').click();
  await expect(page.getByTestId('signed-in')).toContainText('ada');
  await page.getByTestId('sign-out').click();
  await account(page, 'forgot', 'ada', 'another horse', code!);
  await expect(page.getByTestId('recovery-code')).toBeVisible();
  dropNetworkErrors(errors);
});

test('a name somebody else took is still refused after a lost connection', async ({ page, errors }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await signedUp(page);
  await page.getByTestId('sign-out').click();
  await page.route('http://api.test/signup', (route) => route.abort('internetdisconnected'), { times: 1 });
  await account(page, 'up', 'ada', 'a wrong guess');
  await expect(page.getByTestId('account-error')).toContainText(/reach/);
  await page.getByTestId('account-submit').click();
  await expect(page.getByTestId('account-error')).toContainText(/taken/);
  dropNetworkErrors(errors);
});

test('the answer to a recovery is lost: the used code still leads back in, with a new one', async ({ page, errors }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  const code = await page.getByTestId('recovery-code').textContent();
  await page.getByTestId('recovery-done').click();
  await page.getByTestId('sign-out').click();
  await loseAnswer(page, 'POST', '/password');
  await account(page, 'forgot', 'ada', 'another horse', code!);
  await expect(page.getByTestId('account-error')).toBeVisible();
  await page.getByTestId('account-submit').click();
  await expect(page.getByTestId('recovery-code')).toBeVisible();
  expect(await page.getByTestId('recovery-code').textContent()).not.toBe(code);
  await page.getByTestId('recovery-done').click();
  await expect(page.getByTestId('signed-in')).toContainText('ada');
  dropNetworkErrors(errors);
});

test('the answer to a password change is lost: trying again says it is changed', async ({ page, errors }) => {
  await serve(page, new MemoryStore());
  await signedUp(page);
  await loseAnswer(page, 'POST', '/password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await page.getByTestId('confirm-password').fill('correct horse');
  await page.getByLabel('New password').fill('another horse');
  await page.getByTestId('account-confirm').click();
  await expect(page.getByTestId('account-error')).toBeVisible();
  await page.getByTestId('account-confirm').click();
  await expect(page.getByTestId('account-notice')).toContainText('Password changed');
  dropNetworkErrors(errors);
});

test('the answer to deleting the account is lost: trying again says it is deleted', async ({ page, errors }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await signedUp(page);
  await loseAnswer(page, 'DELETE', '/account');
  await page.getByTestId('delete-account').click();
  await page.getByTestId('confirm-password').fill('correct horse');
  await page.getByTestId('account-confirm').click();
  await expect(page.getByTestId('account-error')).toBeVisible();
  expect(await store.userByName('ada')).toBeNull();
  await page.getByTestId('account-confirm').click();
  await expect(page.getByTestId('account-notice')).toContainText(/deleted/i);
  await expect(page.getByTestId('account-expired')).toHaveCount(0);
  dropNetworkErrors(errors);
});

test('a sync that never gets an answer is given up, and the progress goes up afterwards', async ({ page, errors }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await page.clock.install();
  await signedUp(page);
  await expect(page.getByTestId('sync-status')).toContainText(/synced|in your account/);
  let silent = 0;
  await page.route('http://api.test/save*', () => void silent++, { times: 1 });
  await page.getByTestId('nav-select').click();
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[0]!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => silent).toBe(1);
  await page.clock.runFor(REQUEST_MS + RETRY_EVERY_MS * 3);
  await expect.poll(async () => Object.keys(JSON.parse((await store.getSave(1))?.data ?? '{}').best ?? {})).toEqual([LEVELS[0]!.id]);
  dropNetworkErrors(errors);
});

const questsOf = async (page: Page) => (await readSave(page))?.growth.week;

test('a device whose clock is a week ahead does not change the goals of this week', async ({ page, browser }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await page.clock.install({ time: new Date('2026-12-23T12:00:00Z') });
  await signedUp(page);
  const other: BrowserContext = await browser.newContext();
  const ahead = await other.newPage();
  await serve(ahead, store);
  await ahead.clock.install({ time: new Date(Date.parse('2026-12-23T12:00:00Z') + WEEK) });
  await ahead.goto(SETTINGS);
  await account(ahead, 'in', 'ada', 'correct horse');
  await expect(ahead.getByTestId('sync-status')).toContainText(/synced|in your account/);
  await expect.poll(async () => JSON.parse((await store.getSave(1))!.data).growth.week.id).toBe('2026-W53');
  const before = await questsOf(page);
  expect(before.id).toBe('2026-W52');
  // Three levels here: chosen again now, the goals would be other ones.
  for (const l of LEVELS.slice(0, 3)) {
    await page.goto(`/levels/${l.id}`);
    await expect(page.locator('.cm-content')).toBeFocused();
    await pressKeys(page, l.recommended.keys);
    await expect(page.getByTestId('result')).toBeVisible();
    await page.clock.runFor(SYNC_EVERY_MS + RETRY_EVERY_MS);
  }
  await expect.poll(async () => Object.keys(JSON.parse((await store.getSave(1))!.data).best).length).toBe(3);
  await page.clock.runFor(SYNC_EVERY_MS + RETRY_EVERY_MS);
  expect(await questsOf(page)).toEqual(before);
  await other.close();
});

test('a deletion that never reached the server is not reported as done when the sign-in ends later', async ({ page, errors }) => {
  const store = new MemoryStore();
  await serve(page, store);
  await page.clock.install();
  await signedUp(page);
  await expect(page.getByTestId('sync-status')).toContainText(/synced|in your account/);
  await page.route('http://api.test/account', (route) => route.abort('internetdisconnected'), { times: 1 });
  await page.getByTestId('delete-account').click();
  await page.getByTestId('confirm-password').fill('correct horse');
  await page.getByTestId('account-confirm').click();
  await expect(page.getByTestId('account-error')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  const synced = page.waitForResponse(/\/save/);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await synced;
  await expect(page.getByTestId('sync-status')).toContainText(/synced|in your account/);
  await store.deleteSessionsExcept(1, null);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByTestId('account-expired')).toContainText('ada was signed out');
  expect(await store.userByName('ada')).not.toBeNull();
  dropNetworkErrors(errors);
});

test('a tab left open overnight shows the new week as soon as the player is back', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T23:00:00Z') });
  await page.goto('/');
  await expect.poll(async () => (await questsOf(page))?.id).toBe('2026-W52');
  // A sleeping computer runs no timers: only the clock moves on.
  await page.clock.setSystemTime(new Date('2026-12-28T07:00:00Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(async () => (await questsOf(page))?.id).toBe('2026-W53');
});
