import { LEVELS } from '../src/levels';
import { MemoryStore } from '../server/src/store';
import { expect, pressKeys, test } from './fixtures';
import { serve } from './server';

/** Stage 109: the first chapter as one piece, from an empty browser on a small laptop. */

test('every result of the first chapter fits the window and names the next level', async ({ page }) => {
  await serve(page, new MemoryStore());
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByTestId('continue').click();
  const first = LEVELS.filter((l) => l.chapter === 0);
  for (const [i, level] of first.entries()) {
    await expect(page.getByTestId('game')).toHaveAttribute('data-level', level.id);
    await expect(page.locator('.cm-content')).toBeFocused();
    // Nothing learned yet: no list of it.
    await expect(page.getByTestId('cheat-sheet')).toHaveCount(i === 0 ? 0 : 1);
    await pressKeys(page, level.recommended.keys);
    await expect(page.getByTestId('result')).toBeVisible();
    await expect(page.getByTestId('next')).toHaveText(`Next: ${LEVELS[i + 1]!.title.en} (Enter)`);
    await expect(page.getByTestId('next')).toBeInViewport({ ratio: 1 });
    // All rewards at once stay a few lines, and the first step of a command is not one of them.
    await expect(page.getByTestId('growth-note')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('mastery-up').filter({ hasText: 'mastery 1' })).toHaveCount(0);
    expect(await page.getByTestId('achievement-new').count()).toBeLessThanOrEqual(1);
    await expect(page.getByTestId('result-board')).toHaveCount(0);
    // The second use of x is news.
    await expect(page.getByTestId('mastery-up')).toHaveCount(level === first.at(-1) ? 1 : 0);
    await page.keyboard.press('Enter');
  }
  // Home after the first chapter: nothing that is only locked.
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.goto('/');
  await expect(page.getByTestId('continue')).toBeVisible();
  await expect(page.getByTestId('tasks')).toHaveCount(0);
  await expect(page.getByTestId('kata')).toHaveCount(0);
});
