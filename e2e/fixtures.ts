import { test as base, expect, type Page } from '@playwright/test';
import { LEVELS } from '../src/levels';
import { STORAGE_KEY } from '../src/core/storage';

/** Fails the test on any console error or uncaught page error. */
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`.trim());
      });
      page.on('pageerror', (e) => errors.push(String(e)));
      await use(errors);
      expect(errors, 'console errors').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

const PLAYWRIGHT_KEY: Record<string, string> = { '<Esc>': 'Escape', '<CR>': 'Enter', '<Space>': 'Space', '<BS>': 'Backspace' };

export async function pressKeys(page: Page, keys: readonly string[]): Promise<void> {
  for (const k of keys) await page.keyboard.press(PLAYWRIGHT_KEY[k] ?? k);
}

/** Pretend the first `count` levels are finished so later levels are unlocked. */
export async function unlockLevels(page: Page, count: number): Promise<void> {
  const best: Record<string, unknown> = {};
  for (const l of LEVELS.slice(0, count)) best[l.id] = { levelVersion: l.version, stars: 1, keys: 99 };
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [STORAGE_KEY, JSON.stringify({ version: 1, records: [], best })],
  );
}

export async function openLevel(page: Page, id: string): Promise<void> {
  await page.goto('/');
  await clickLevel(page, `level-${id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
}

export async function readSave(page: Page): Promise<any> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);
}

/** Wait until one-off animations (stars, banners) are done, so checks see the final look. Endless ones (the monk breathing) are ignored. */
export async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.effect?.getTiming().iterations === Infinity || a.playState !== 'running'),
  );
}

/** Click a level button, unfolding its chapter on the home screen first (finished chapters start folded). */
export async function clickLevel(page: Page, testId: string): Promise<void> {
  const button = page.getByTestId(testId);
  // The home screen loads lazily: wait for the chapters before asking which one holds the level.
  await page.locator('details.chapter').first().waitFor({ state: 'attached' });
  const chapter = page.locator('details.chapter').filter({ has: button });
  if ((await chapter.count()) > 0 && !(await chapter.evaluate((d) => (d as HTMLDetailsElement).open))) {
    await chapter.locator('summary').click();
  }
  await button.click();
}
