import { test as base, expect, type BrowserContext, type CDPSession, type Page } from '@playwright/test';
import { LEVELS } from '../src/levels';
import { STORAGE_KEY } from '../src/core/storage';

/** Where playwright.config.ts serves the game. */
export const BASE_URL = `http://localhost:${process.env.E2E_PORT ?? 5199}`;

/**
 * E2E_SLOW=6 runs every test on a processor that much slower: a test that only fails there would fail now and
 * then on a busy CI machine too. Use it with --timeout 240000 (docs/stages/68.md).
 */
const SLOW = Number(process.env.E2E_SLOW ?? 1);

/** Fails the test on any console error or uncaught page error. */
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      if (SLOW > 1) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW });
      }
      page.on('console', (m) => {
        // Playwright's own Firefox code logs a page load that the next one cuts off. That is not the game's.
        if (m.location().url.startsWith('chrome://juggler/')) return;
        if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`.trim());
      });
      page.on('pageerror', (e) => errors.push(String(e)));
      // Every level asks for its fewest-keys board, signed in or not. Without a test server, nobody is on it yet.
      // Tests with a server (cloud.spec) route the API after this, so theirs wins.
      await page.route(/^http:\/\/api\.test\/leaderboard\//, (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ level: '', version: 1, rows: [], me: null }) }),
      );
      await use(errors);
      expect(errors, 'console errors').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** Chromium's debugging session, for keys and slowness Playwright cannot make. The test is skipped elsewhere. */
export async function devtools(page: Page): Promise<CDPSession> {
  test.skip(page.context().browser()?.browserType().name() !== 'chromium', 'needs the Chromium debugging session');
  return page.context().newCDPSession(page);
}

/** Let the page use the clipboard. Firefox has no such permission: a setting in playwright.config.ts allows it. */
export async function allowClipboard(context: BrowserContext): Promise<void> {
  if (context.browser()?.browserType().name() === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
}

const PLAYWRIGHT_KEY: Record<string, string> = { '<Esc>': 'Escape', '<CR>': 'Enter', '<Space>': 'Space', '<BS>': 'Backspace' };

export async function pressKeys(page: Page, keys: readonly string[]): Promise<void> {
  for (const k of keys) await page.keyboard.press(PLAYWRIGHT_KEY[k] ?? k.replace(/^<C-(.)>$/, 'Control+$1'));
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

/** Click a level button, unfolding its chapter (and the finished-chapters group) on the home screen first. */
export async function clickLevel(page: Page, testId: string): Promise<void> {
  const button = page.getByTestId(testId);
  await button.waitFor({ state: 'attached' });
  await button.evaluate((el) => {
    for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
  });
  await button.click();
}
