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
