import type { Page } from '@playwright/test';
import { WINDOW_LEVELS } from '../src/levels/windows';
import { windowKeys } from '../src/core/windows';
import { WINDOWS_KEY } from '../src/core/windowsSave';
import { WINDOWS_AFTER } from '../src/core/newcomer';
import { LEVELS } from '../src/levels';
import { expect, pressKeys, test, unlockLevels } from './fixtures';

// Playwright hands every key to the page, so this checks the game, not whether the browser gives up
// Ctrl-W. That was checked with real key presses (docs/decisions.md, stage 50).
const open = async (page: Page, id: string) => {
  await page.goto('/windows');
  await page.getByTestId(`window-${id}`).click();
  await expect(page.getByTestId('win-screen')).toBeVisible();
};
/** The browser as one without any keyboard lock. */
const noLock = (page: Page) =>
  page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'keyboard', { value: undefined });
    // Firefox shows its lock by reading an option of this call.
    const real = Element.prototype.requestFullscreen;
    Element.prototype.requestFullscreen = function (this: Element) {
      return real.call(this);
    };
  });

test('every level is played with real keys in full screen, one after another', async ({ page }) => {
  await page.goto('/windows');
  await expect(page.getByTestId('windows-support')).toHaveAttribute('data-support', 'lock');
  await page.getByTestId(`window-${WINDOW_LEVELS[0]!.id}`).click();
  for (const l of WINDOW_LEVELS) {
    await expect(page.getByTestId('windows-play')).toHaveAttribute('data-level', l.id);
    expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(true);
    await expect(page.getByTestId('win-screen')).toHaveAttribute('data-layout', l.start);
    await pressKeys(page, windowKeys(l.recommended.commands));
    await expect(page.getByTestId('windows-result').locator('[data-stars]')).toHaveAttribute('data-stars', '3');
    await page.keyboard.press('Enter');
  }
  // Back at the list, out of full screen, with the results kept.
  await expect(page.getByTestId('windows')).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await page.reload();
  for (const l of WINDOW_LEVELS) await expect(page.getByTestId(`window-${l.id}`).locator('[data-stars]')).toHaveAttribute('data-stars', '3');
});

test('the coach shows the shorter way, and blocked or stray keys do not count', async ({ page }) => {
  await open(page, 'win-around');
  await pressKeys(page, ['h']);
  await expect(page.getByTestId('win-note')).toContainText('<C-w>');
  await pressKeys(page, ['<C-w>', 'o']);
  await expect(page.getByTestId('win-keys')).toHaveText('0');
  // Up, left and down for the window on the left.
  await pressKeys(page, windowKeys(['k', 'h', 'j', 'k', 'l', 'j']));
  await expect(page.getByTestId('windows-coach')).toContainText('<C-w>h');
  await expect(page.getByTestId('windows-coach')).toContainText('6 keys');
  // Keeping Ctrl down for the second key works too, and Ctrl-W after the level is harmless.
  await page.keyboard.press('Control+w');
  await page.keyboard.press('r');
  for (const k of ['h', 'k', 'l', 'j']) {
    await page.keyboard.press('Control+w');
    await page.keyboard.press(`Control+${k}`);
  }
  await expect(page.getByTestId('windows-result').locator('[data-stars]')).toHaveAttribute('data-stars', '3');
});

test('leaving full screen pauses the level, and the tab asks before it closes', async ({ page }) => {
  await open(page, 'win-sides');
  await pressKeys(page, ['<C-w>', 'l']);
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.getByTestId('windows-paused')).toBeVisible();
  await pressKeys(page, ['<C-w>', 'h']);
  await expect(page.getByTestId('win-keys')).toHaveText('2');

  const asked = page.waitForEvent('dialog');
  const closing = page.close({ runBeforeUnload: true });
  const dialog = await asked;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.dismiss();
  await closing;

  // Still here, where it stopped.
  await page.getByTestId('windows-resume').click();
  await expect(page.getByTestId('windows-paused')).toHaveCount(0);
  await pressKeys(page, ['<C-w>', 'h']);
  await expect(page.getByTestId('windows-result')).toBeVisible();
  // At the list nothing is lost, so nothing asks.
  await page.getByTestId('windows-back').click();
  await expect(page.getByTestId('windows')).toBeVisible();
  const closed = page.waitForEvent('close');
  await page.close({ runBeforeUnload: true });
  await closed;
});

test('a browser that cannot do it says so and opens nothing', async ({ page }) => {
  await noLock(page);
  await page.goto('/windows');
  await expect(page.getByTestId('windows-support')).toHaveAttribute('data-support', 'none');
  await expect(page.getByTestId('windows-support')).toContainText('Firefox 151');
  for (const l of WINDOW_LEVELS) await expect(page.getByTestId(`window-${l.id}`)).toBeDisabled();
});

test('a refused full screen starts nothing', async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = (options) => {
      void (options as { keyboardLock?: string } | undefined)?.keyboardLock;
      return Promise.reject(new TypeError('no'));
    };
  });
  await page.goto('/windows');
  await page.getByTestId('window-win-sides').click();
  await expect(page.getByTestId('windows-support')).toContainText('did not allow');
  await expect(page.getByTestId('windows-play')).toHaveCount(0);
});

test('the entry is optional: it waits for the first edits and blocks nothing', async ({ page }) => {
  await unlockLevels(page, LEVELS.findIndex((l) => l.id === WINDOWS_AFTER) + 1);
  await page.goto('/');
  await page.getByTestId('windows-open').click();
  await expect(page).toHaveURL(/\/windows$/);
  await page.getByTestId('windows-exit').click();
  await expect(page.getByTestId('level-select')).toBeVisible();
  expect(await page.evaluate((k) => localStorage.getItem(k), WINDOWS_KEY)).toBeNull();
});
