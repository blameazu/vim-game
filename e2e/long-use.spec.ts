import type { Page } from '@playwright/test';
import { test, expect, openLevel, pressKeys, readSave, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';

const first = LEVELS[0]!;

/** Fill what is left of the browser's storage, as another page on the same address could. */
const fillStorage = (page: Page) =>
  page.evaluate(() => {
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

test('a full browser storage: progress is still read, stars are still saved', async ({ page }) => {
  await unlockLevels(page, 20);
  await page.goto('/');
  // Old plays, the part of a save that takes the room.
  await page.evaluate(
    ([id, version]) => {
      const key = 'vim-path-coach/save';
      const save = JSON.parse(localStorage.getItem(key)!);
      save.records = Array.from({ length: 200 }, (_, i) => ({ levelId: id, levelVersion: version, startedAt: new Date(1.7e12 + i * 6e4).toISOString(), keys: Array.from({ length: 30 }, (_, t) => ({ key: 'l', t: t * 100 })), totalKeys: 30, stars: 1, completed: true, hintsUsed: 0 }));
      localStorage.setItem(key, JSON.stringify(save));
    },
    [first.id, first.version] as const,
  );
  await fillStorage(page);
  await openLevel(page, first.id);
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  const save = await readSave(page);
  expect(save.best[first.id].stars).toBe(3);
  expect(Object.keys(save.best)).toHaveLength(20);
});

test('a full browser storage: endless practice says it cannot save, and goes on counting', async ({ page }) => {
  await unlockLevels(page, 40);
  await page.goto('/endless');
  const main = page.getByTestId('endless');
  const round = async () => {
    await expect(page.locator('.cm-content')).toBeFocused();
    const id = await main.getAttribute('data-round');
    await pressKeys(page, (await main.getAttribute('data-best'))!.split(' '));
    await expect(main).not.toHaveAttribute('data-round', id!);
  };
  await round();
  await fillStorage(page);
  for (let i = 0; i < 12; i++) await round();
  await expect(page.getByText(/^ⓘ Progress in this mode/)).toBeVisible();
  await expect(page.getByTestId('endless-today')).toContainText('13');
});

test('a key pressed the moment the result shows is not lost', async ({ page }) => {
  await openLevel(page, first.id);
  await page.evaluate(() => {
    const watch = new MutationObserver(() => {
      if (!document.querySelector('[data-testid="next"]')) return;
      watch.disconnect();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    watch.observe(document.body, { childList: true, subtree: true });
  });
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', LEVELS[1]!.id);
});
