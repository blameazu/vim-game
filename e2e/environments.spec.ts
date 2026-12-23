import type { Page } from '@playwright/test';
import { test, expect, openLevel, pressKeys, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';

const at = (id: string) => LEVELS.findIndex((l) => l.id === id);

/** Send every key at once, each as one browser event, to a page that cannot keep up. */
async function burst(page: Page, keys: readonly string[], slowdown: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
  const named: Record<string, [string, number, string?]> = { '<Esc>': ['Escape', 27], '<CR>': ['Enter', 13, '\r'], '<Space>': [' ', 32, ' '] };
  await Promise.all(
    keys.map((k) => {
      const [key, code, text] = named[k] ?? [k, k.toUpperCase().charCodeAt(0), k];
      return cdp.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, windowsVirtualKeyCode: code, ...(text ? { text, unmodifiedText: text } : {}) });
    }),
  );
}

// The first letters after I or : were counted but got lost.
for (const id of ['line-I', 'macro-q', 'sub-challenge', 'ex-norm']) {
  test(`${id}: fast typing on a slow computer loses nothing`, async ({ page }) => {
    await unlockLevels(page, at(id));
    await openLevel(page, id);
    await burst(page, LEVELS[at(id)]!.recommended.keys, 12);
    await expect(page.getByTestId('result')).toBeVisible({ timeout: 30_000 });
  });
}

test('in a small window the first key brings the cursor into view, even when it does not move', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 });
  await unlockLevels(page, at('obj-paragraph'));
  await openLevel(page, 'obj-paragraph');
  await page.evaluate(() => window.scrollTo(0, 0));
  await pressKeys(page, ['d']);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const view = (window as any).__gameView;
        const c = view.coordsAtPos(view.state.selection.main.head);
        return c.top >= 0 && c.bottom <= window.innerHeight;
      }),
    )
    .toBe(true);
});

test('Shift+Tab leaves the editor without a mouse, Tab comes back, and neither counts', async ({ page }) => {
  await openLevel(page, LEVELS[0]!.id);
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('hint')).toContainText('Shift+Tab');
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('.cm-content')).not.toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('key-count')).toHaveText('0');
});

test('nothing is wider than a narrow or zoomed window', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 500 });
  await unlockLevels(page, 30);
  for (const path of ['/', '/endless', '/profile/settings', `/levels/${LEVELS[5]!.id}`]) {
    await page.goto(path);
    await expect(page.locator('main, .cm-content').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(1);
  }
});
