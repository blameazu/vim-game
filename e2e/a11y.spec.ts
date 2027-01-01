import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, pressKeys, unlockLevels, openLevel, settle } from './fixtures';
import { LEVELS } from '../src/levels';

/** Run axe (WCAG 2.1 A and AA) on the page and list every violation with its elements. */
async function check(page: Page, name: string) {
  const result = await (await settle(page), new AxeBuilder({ page })).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const report = result.violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.map((n) => n.target.join(' ')).join('\n  ')}`);
  expect(report, `${name} has accessibility problems`).toEqual([]);
  // Make sure the rules really ran (color contrast among them).
  expect(result.passes.map((p) => p.id)).toContain('color-contrast');
}

test('home screen, new player', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('continue')).toBeVisible();
  await check(page, 'home');
});

test('home screen with everything open and every chapter unfolded', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await page.goto('/');
  await page.getByTestId('earlier').locator('summary').click();
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  await check(page, 'home (all open)');
});

test('game screen, with a hint shown', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'move-w-b');
  await pressKeys(page, ['F4']);
  await check(page, 'game');
});

test('result screen with the coach', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'move-hjkl');
  const level = LEVELS.find((l) => l.id === 'move-hjkl')!;
  await pressKeys(page, level.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await check(page, 'result');
});

test('each tab of the player page', async ({ page }) => {
  await unlockLevels(page, 10);
  for (const [path, id] of [
    ['/profile', 'dojo'],
    ['/profile/records', 'stats'],
    ['/profile/settings', 'settings'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByTestId(id)).toBeVisible();
    await check(page, path);
  }
});

test('leaderboards: all levels and one level', async ({ page }) => {
  // A board with a few players, so the table is there to check.
  await page.route('http://api.test/leaderboard', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ total: LEVELS.length, rows: [{ username: 'ana', done: 40, furthest: LEVELS[39]!.id }, { username: 'bo', done: 3, furthest: LEVELS[2]!.id }], me: null }),
    }),
  );
  await page.goto('/leaderboard');
  await expect(page.getByTestId('leaderboard')).toBeVisible();
  await check(page, 'leaderboard');
  await page.goto(`/leaderboard/${LEVELS[0]!.id}`);
  await expect(page.getByTestId('leaderboard')).toBeVisible();
  await check(page, 'leaderboard (one level)');
});

test('free practice', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await page.goto('/practice/1');
  await expect(page.locator('.cm-content')).toBeFocused();
  await check(page, 'practice');
});

test('an edit level with the target differences, and its result with a habit tip', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'op-change');
  await pressKeys(page, ['w', 'd', 'w', 'i']);
  await check(page, 'edit level (Insert mode)');
  await pressKeys(page, [...'color', '<Space>', '<Esc>', 'f', 'r', 'd', 'w', 'i', ...'blue', '<Esc>']);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('coach-tip')).toContainText('dwi');
  await check(page, 'edit result');
});

test('pure terminal mode: home and game', async ({ page }) => {
  await unlockLevels(page, 20);
  await page.goto('/profile/settings');
  await page.getByTestId('terminal-mode').check();
  await page.getByTestId('nav-select').click();
  await expect(page.getByTestId('continue')).toBeVisible();
  await check(page, 'home (terminal)');
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await check(page, 'game (terminal)');
});

test('Traditional Chinese: home and game', async ({ page }) => {
  await unlockLevels(page, 20);
  await page.goto('/profile/settings');
  await page.getByTestId('language-zh-TW').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant-TW');
  await page.getByTestId('nav-select').click();
  await expect(page.getByTestId('continue')).toContainText('繼續');
  await check(page, 'home (zh)');
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await check(page, 'game (zh)');
});

test('home on a phone-sized screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await expect(page.getByTestId('continue')).toBeVisible();
  await check(page, 'home (375 px)');
});

test('endless practice, after a round, and the end of a sprint', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.clock.install();
  await page.goto('/endless');
  const main = page.getByTestId('endless');
  await expect(page.locator('.cm-content')).toBeFocused();
  const id = await main.getAttribute('data-round');
  await pressKeys(page, (await main.getAttribute('data-best'))!.split(' '));
  await expect(main).not.toHaveAttribute('data-round', id!);
  // While typing, the rest of the page is dimmed for a moment (stage 76): check it as it is to read.
  await expect(main).toHaveAttribute('data-typing', 'false');
  await check(page, 'endless');
  await page.getByTestId('endless-track-edit').click();
  await expect(page.getByTestId('endless-target')).toBeVisible();
  await check(page, 'endless (edit rounds)');
  await page.getByTestId('endless-track-move').click();
  await page.getByTestId('endless-mode-sprint').click();
  await pressKeys(page, (await main.getAttribute('data-best'))!.split(' '));
  await page.clock.runFor(61_000);
  await expect(page.getByTestId('endless-sprint-end')).toBeVisible();
  await check(page, 'endless (sprint over)');
});

test('before dark: a camp, a road, paused and the end', async ({ page }) => {
  await page.clock.install();
  await unlockLevels(page, 60);
  await page.goto('/before-dark');
  await expect(page.getByTestId('dusk-way-0')).toBeFocused();
  await check(page, 'before dark (camp)');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('dusk-road')).toBeVisible();
  await check(page, 'before dark (road)');
  await page.locator('.cm-content').focus();
  await page.keyboard.press('j');
  await page.getByTestId('dusk-skip').focus();
  await expect(page.getByTestId('dusk-paused')).toBeVisible();
  await check(page, 'before dark (paused)');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dusk-paused')).toHaveCount(0);
  await page.clock.runFor(50_000);
  await expect(page.getByTestId('dusk-over')).toBeVisible();
  await check(page, 'before dark (end)');
});

test('split windows: the list, a level, paused and the result', async ({ page }) => {
  await page.goto('/windows');
  await expect(page.getByTestId('windows')).toBeVisible();
  await check(page, 'windows (list)');
  await page.getByTestId('window-win-split').click();
  await expect(page.getByTestId('win-target')).toBeVisible();
  await check(page, 'windows (level)');
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.getByTestId('windows-paused')).toBeVisible();
  await check(page, 'windows (paused)');
  await page.getByTestId('windows-resume').click();
  await expect(page.getByTestId('windows-paused')).toHaveCount(0);
  await pressKeys(page, ['<C-w>', 'v', '<C-w>', 'l', '<C-w>', 's']);
  await expect(page.getByTestId('windows-result')).toBeVisible();
  await check(page, 'windows (result)');
});
