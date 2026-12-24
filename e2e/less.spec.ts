import { LEVELS } from '../src/levels';
import { MemoryStore } from '../server/src/store';
import { serve } from './server';
import { expect, pressKeys, test, unlockLevels } from './fixtures';

/** Stage 102: the same thing is not on the screen twice. */

const index = (id: string) => LEVELS.findIndex((l) => l.id === id);
const start = async (page: import('@playwright/test').Page, id: string) => {
  await unlockLevels(page, index(id));
  await page.goto(`/levels/${id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
};

test('a play like the recommended one shows one way and no replay', async ({ page }) => {
  await start(page, 'move-0-dollar');
  await pressKeys(page, LEVELS[index('move-0-dollar')]!.recommended.keys);
  // A replay would show what the player just did.
  await expect(page.getByTestId('replay-player')).toHaveCount(0);
  await expect(page.getByTestId('replay-toggle')).toHaveCount(0);
  await expect(page.getByTestId('best-known')).toHaveCount(0);
  // The way without the new commands is what is left to compare with.
  await expect(page.locator('.score-table > div')).toHaveCount(2);
  await expect(page.getByTestId('naive-keys')).toContainText('Only h j k l');
});

test('a longer play shows both ways, and the filled button is on the first screen', async ({ page }) => {
  await serve(page, new MemoryStore());
  await page.setViewportSize({ width: 1366, height: 768 });
  await start(page, 'move-mix');
  // Two keys more than needed. The end of a chapter is when most is shown.
  await pressKeys(page, ['l', 'h', ...LEVELS[index('move-mix')]!.recommended.keys]);
  await expect(page.getByTestId('chapter-done')).toBeVisible();
  await expect(page.locator('.score-table > div')).toHaveCount(2);
  await expect(page.getByTestId('replay-recommended')).toBeVisible();
  // Endless practice is offered once, not by the card of the chapter too.
  await expect(page.getByTestId('endless-invite')).toBeVisible();
  await expect(page.getByTestId('chapter-drill')).toHaveCount(0);
  // And with that offer, no question about an account or statistics.
  await expect(page.getByTestId('account-ask')).toHaveCount(0);
  await expect(page.getByTestId('stats-ask')).toHaveCount(0);
  await expect(page.locator('.btn-primary:visible')).toHaveCount(1);
  await expect(page.getByTestId('next')).toBeInViewport({ ratio: 1 });
});

test('finished parts of the path are folded in the list of chapters', async ({ page }) => {
  await unlockLevels(page, LEVELS.findIndex((l) => l.chapter === 5));
  await page.goto('/chapters');
  await expect(page.getByTestId('route-5')).toBeVisible();
  await expect(page.getByTestId('route-1')).toBeHidden();
  await page.getByTestId('part-done-0').locator('summary').click();
  await expect(page.getByTestId('route-1')).toBeVisible();
});
