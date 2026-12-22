import { test, expect, openLevel, pressKeys, readSave, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';

const first = LEVELS[0]!;

test('leaving right after the last key keeps the finish and does not pull the player back to the result', async ({ page }) => {
  await openLevel(page, first.id);
  await pressKeys(page, first.recommended.keys);
  await page.goBack();
  await expect(page.getByTestId('continue')).toBeVisible();
  await page.waitForTimeout(900);
  await expect(page.getByTestId('result')).toHaveCount(0);
  const save = await readSave(page);
  expect(save.best[first.id]?.stars).toBe(3);
});

test('F2 right after the last key starts over and stays there; the finish is saved', async ({ page }) => {
  await openLevel(page, first.id);
  await pressKeys(page, first.recommended.keys);
  await page.keyboard.press('F2');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await page.waitForTimeout(900);
  await expect(page.getByTestId('result')).toHaveCount(0);
  await expect(page.getByTestId('key-count')).toHaveText('0');
  expect((await readSave(page)).best[first.id]?.stars).toBe(3);
});

test('free practice: :wq does not finish anything', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await page.goto('/practice/0');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, [':', 'w', 'q', '<CR>']);
  await page.waitForTimeout(900);
  await expect(page.getByTestId('result')).toHaveCount(0);
  await expect(page.getByTestId('goal-progress')).toHaveText('No goal, no score');
  await pressKeys(page, ['x', ':', 'w', 'q', '<CR>']);
  await expect(page.getByTestId('hint')).not.toContainText('target');
  expect((await readSave(page)).records ?? []).toEqual([]);
});
