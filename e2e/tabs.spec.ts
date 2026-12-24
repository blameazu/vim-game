import type { Page } from '@playwright/test';
import { test, expect, pressKeys, readSave } from './fixtures';
import { LEVELS } from '../src/levels';
import { MemoryStore } from '../server/src/store';
import { ACCOUNT_KEY } from '../src/core/cloud';
import { STORAGE_KEY } from '../src/core/storage';
import { OWNER_KEY } from '../src/core/whoPlayed';
import { account, serve } from './server';

/** Several tabs, several players and old versions on one computer: nobody loses progress or a session. */

const SETTINGS = '/profile/settings';
const synced = (page: Page) => expect(page.getByTestId('sync-status')).toHaveText(/synced|in your account/);
const doneOf = async (page: Page) => Object.keys((await readSave(page)).best).sort();
const ids = (...n: number[]) => n.map((i) => LEVELS[i]!.id).sort();
const dropHttpErrors = (errors: string[]) => {
  const other = errors.filter((e) => !/status of 4\d\d|ERR_INTERNET_DISCONNECTED/.test(e));
  errors.length = 0;
  expect(other).toEqual([]);
};

async function finish(page: Page, index: number) {
  await page.goto(`/levels/${LEVELS[index]!.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[index]!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
}


test('an old tab does not end the session another tab started', async ({ page, context }) => {
  await serve(context, new MemoryStore());
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  await synced(page);
  const old = await context.newPage();
  await old.goto(SETTINGS);
  await synced(old);
  await page.getByTestId('sign-out').click();
  await account(page, 'in', 'ada', 'correct horse');
  await synced(page);
  await old.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(old.getByTestId('signed-in')).toContainText('ada');
  await synced(old);
  await page.bringToFront();
  await page.reload();
  await expect(page.getByTestId('signed-in')).toContainText('ada');
  await expect(old.getByTestId('signed-in')).toContainText('ada');
});

test('an old tab does not sign out the player who took over', async ({ page, context, errors }) => {
  const store = new MemoryStore();
  await serve(context, store);
  await finish(page, 0);
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  await synced(page);
  const old = await context.newPage();
  await old.goto(SETTINGS);
  await synced(old);
  await page.getByTestId('sign-out').click();
  await account(page, 'up', 'ada2', 'battery staple');
  await page.getByTestId('recovery-done').click();
  await page.getByTestId('mixed-bring').click();
  await expect(page.getByTestId('signed-in')).toContainText('ada2');
  await synced(page);
  await old.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(old.getByTestId('signed-in')).toContainText('ada2');
  await page.reload();
  await expect(page.getByTestId('signed-in')).toContainText('ada2');
  // Both tabs may upload at once: the later one is refused, merges and tries again.
  dropHttpErrors(errors);
});

test('a reset by the second player does not reach what the first one left here', async ({ page, context }) => {
  await serve(context, new MemoryStore());
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  await synced(page);
  await page.getByTestId('sign-out').click();
  // Only this browser has it.
  await finish(page, 0);
  await page.goto(SETTINGS);
  await account(page, 'up', 'bob', 'battery staple');
  await page.getByTestId('recovery-done').click();
  await page.getByTestId('mixed-apart').click();
  await synced(page);
  await finish(page, 0);
  await page.goto(SETTINGS);
  await synced(page);
  await page.getByTestId('reset').click();
  await page.getByTestId('confirm-yes').click();
  await expect.poll(() => doneOf(page)).toEqual([]);
  await synced(page);
  await page.getByTestId('sign-out').click();
  await account(page, 'in', 'ada', 'correct horse');
  await synced(page);
  expect(await doneOf(page)).toEqual(ids(0));
});

test('after an update, a session that ended still counts as that player’s progress', async ({ page, context, errors }) => {
  await serve(context, new MemoryStore());
  await finish(page, 0);
  await page.goto(SETTINGS);
  await account(page, 'up', 'bob', 'battery staple');
  await page.getByTestId('recovery-done').click();
  await page.getByTestId('sign-out').click();
  // As the version before stage 64 left it: signed in, nothing about whose progress it is, and the session is over.
  await page.goto('/icon.svg');
  await page.evaluate(
    ([a, o]) => {
      localStorage.removeItem(o!);
      localStorage.setItem(a!, JSON.stringify({ username: 'ada', token: 'ended' }));
    },
    [ACCOUNT_KEY, OWNER_KEY],
  );
  await page.goto(SETTINGS);
  await expect(page.getByTestId('account-expired')).toContainText('ada');
  await account(page, 'in', 'bob', 'battery staple');
  await expect(page.getByTestId('mixed')).toContainText('came from ada');
  dropHttpErrors(errors);
});

test('a page brought back by the Back button starts from the newest progress', async ({ page, context }) => {
  await serve(context, new MemoryStore());
  await finish(page, 0);
  await page.goto('/');
  const other = await context.newPage();
  // The browser kept this page frozen, as it was: it hears nothing from other tabs.
  await page.evaluate(() => window.addEventListener('storage', (e) => e.stopImmediatePropagation(), true));
  await finish(other, 1);
  await finish(other, 2);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(page.getByTestId('continue')).toContainText(`4.`);
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[3]!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  expect(await doneOf(page)).toEqual(ids(0, 1, 2, 3));
});

test('progress played without an account survives an earlier reset of the account it joins', async ({ page, context, browser }) => {
  const store = new MemoryStore();
  await serve(context, store);
  await finish(page, 0);
  // Meanwhile, on another computer, the player starts their account over.
  const other = await browser.newContext();
  await serve(other, store);
  const there = await other.newPage();
  await there.goto(SETTINGS);
  await account(there, 'up', 'ada', 'correct horse');
  await there.getByTestId('recovery-done').click();
  await synced(there);
  await there.getByTestId('reset').click();
  await there.getByTestId('confirm-yes').click();
  await expect.poll(async () => JSON.parse((await store.getSave((await store.userByName('ada'))!.id))?.data ?? '{}').reset?.by).toBe('ada');
  await page.goto(SETTINGS);
  await account(page, 'in', 'ada', 'correct horse');
  await synced(page);
  expect(await doneOf(page)).toEqual(ids(0));
  await there.reload();
  await expect.poll(() => doneOf(there)).toEqual(ids(0));
  await other.close();
});

test('a reset empties the other tabs too when the clock is slow', async ({ page, context }) => {
  await finish(page, 0);
  // The clock of this computer was ahead when the level was played, and has been put right.
  await page.evaluate((k) => {
    const s = JSON.parse(localStorage.getItem(k)!);
    for (const r of s.records) r.startedAt = new Date(Date.now() + 3_600_000).toISOString();
    localStorage.setItem(k, JSON.stringify(s));
  }, STORAGE_KEY);
  await page.goto(SETTINGS);
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.locator('main').first()).toBeVisible();
  await page.getByTestId('reset').click();
  await page.getByTestId('confirm-yes').click();
  await other.waitForTimeout(500);
  await finish(other, 0);
  expect((await readSave(other)).records).toHaveLength(1);
  await page.reload();
  expect((await readSave(page)).records).toHaveLength(1);
});

test('a level finished while the browser was full is stored once there is room', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    let i = 0;
    for (let size = 1 << 20; size >= 1; size >>= 1)
      for (;;)
        try {
          localStorage.setItem(`other-page-${i}`, 'x'.repeat(size));
          i++;
        } catch {
          localStorage.removeItem(`other-page-${i}`);
          break;
        }
  });
  await finish(page, 0);
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('other-page-')) localStorage.removeItem(k);
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.reload();
  expect(await doneOf(page)).toEqual(ids(0));
});

test('a second reset counts even when the first one came from a clock that was ahead', async ({ page, context }) => {
  const store = new MemoryStore();
  await serve(context, store);
  await page.goto(SETTINGS);
  await account(page, 'up', 'ada', 'correct horse');
  await page.getByTestId('recovery-done').click();
  await synced(page);
  const reset = async () => {
    await page.goto(SETTINGS);
    await page.getByTestId('reset').click();
    await page.getByTestId('confirm-yes').click();
  };
  const cloud = async () => JSON.parse((await store.getSave((await store.userByName('ada'))!.id))?.data ?? '{}');
  await reset();
  await expect.poll(async () => (await cloud()).reset?.by).toBe('ada');
  // As another computer an hour ahead would have left it, here and in the account.
  const user = (await store.userByName('ada'))!.id;
  const ahead = new Date(Date.now() + 3_600_000).toISOString();
  const row = (await store.getSave(user))!;
  await store.putSave(user, JSON.stringify({ ...JSON.parse(row.data), reset: { at: ahead, by: 'ada' } }), row.version, Date.now());
  await page.reload();
  await expect.poll(async () => (await readSave(page)).reset?.at).toBe(ahead);
  await finish(page, 0);
  await expect.poll(async () => Object.keys((await cloud()).best)).toEqual(ids(0));
  await reset();
  await expect.poll(async () => (await cloud()).reset?.at > ahead).toBe(true);
  await finish(page, 0);
  await expect.poll(async () => (await cloud()).records?.length).toBe(1);
  await page.reload();
  expect((await readSave(page)).records).toHaveLength(1);
});
