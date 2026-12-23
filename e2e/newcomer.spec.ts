import AxeBuilder from '@axe-core/playwright';
import { test, expect, openLevel, pressKeys, settle, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';

const index = (id: string) => LEVELS.findIndex((l) => l.id === id);

test('the first visit says what the game is and shows the race once; the start button has the focus', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Learn Vim by playing.');
  await expect(page.getByTestId('continue')).toBeFocused();
  await expect(page.getByTestId('intro')).toContainText('takes 32 keys');
  await expect(page.getByTestId('race-again')).toBeDisabled();
  // Both walks end on the last target, then the race can be run again.
  await expect(page.getByTestId('race-again')).toBeEnabled({ timeout: 15_000 });
  for (const id of ['race-slow', 'race-fast']) await expect(page.getByTestId(id).locator('.r-goal-done')).toHaveCount(3);
  await settle(page);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  await page.getByTestId('race-again').click();
  await expect(page.getByTestId('race-again')).toBeDisabled();
  // Someone who knows the basics can go straight to endless practice.
  await page.getByTestId('intro-endless').click();
  await expect(page).toHaveURL(/\/endless$/);
});

test('reduced motion: the race stands at its end', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByTestId('race-slow').locator('.r-goal-done')).toHaveCount(3);
  await expect(page.getByTestId('race-again')).toHaveCount(0);
});

test('only the next chapter shows; the ones after it are one row that leads to all chapters', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('chapter-1')).toBeVisible();
  await expect(page.getByTestId('chapter-2')).toHaveCount(0);
  const row = page.getByTestId('chapters-link');
  await expect(row).toContainText('more chapters');
  await row.click();
  await expect(page.getByTestId('route-2')).toBeVisible();
});

test('the way to the next level is on the first screen of the result', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await openLevel(page, LEVELS[0]!.id);
  await pressKeys(page, LEVELS[0]!.recommended.keys);
  await expect(page.getByTestId('next')).toBeInViewport({ ratio: 1 });
});

test('early levels never send the player to keys they have not met', async ({ page }) => {
  await unlockLevels(page, 1);
  await openLevel(page, LEVELS[0]!.id);
  await expect(page.getByTestId('goal-progress')).toHaveText('Not the same yet');
  await page.keyboard.press('Backspace');
  await expect(page.getByTestId('hint')).toContainText('Press i first');
  await page.keyboard.press('i');
  await expect(page.getByTestId('hint')).toContainText('press Esc');
  await expect(page.getByTestId('goal-progress')).toContainText('Esc when done');
  await openLevel(page, LEVELS[1]!.id);
  await page.keyboard.press('Backspace');
  await expect(page.getByTestId('hint')).toContainText('x deletes');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('hint')).toContainText('needs no moving');
  await expect(page.getByTestId('hint')).not.toContainText('h j k l');
  await expect(page.getByTestId('key-count')).toHaveText('0');
});

test('finishing a chapter the first time says what you can do now; again, it does not', async ({ page }) => {
  const i = index('survive-challenge');
  await unlockLevels(page, i);
  await openLevel(page, LEVELS[i]!.id);
  await pressKeys(page, LEVELS[i]!.recommended.keys);
  await expect(page.getByTestId('chapter-done')).toContainText('Chapter 0 done: Survival');
  await expect(page.getByTestId('chapter-done').locator('kbd')).toHaveText(['i', '<Esc>', 'x', 'u', ':wq', 'h', 'j', 'k', 'l']);
  await expect(page.getByTestId('endless-invite')).toHaveCount(0);
  await settle(page);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  await page.getByTestId('retry').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[i]!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('chapter-done')).toHaveCount(0);
});

test('after w and b, the result points to endless practice; E goes there and back returns', async ({ page }) => {
  const i = index('move-w-b');
  await unlockLevels(page, i);
  await openLevel(page, LEVELS[i]!.id);
  await pressKeys(page, LEVELS[i]!.recommended.keys);
  await expect(page.getByTestId('endless-invite')).toBeVisible();
  await page.keyboard.press('e');
  await expect(page).toHaveURL(/\/endless$/);
  await page.goBack();
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('endless-invite')).toBeVisible();
});
