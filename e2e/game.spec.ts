import { test, expect, pressKeys, unlockLevels, openLevel, readSave } from './fixtures';
import { LEVELS } from '../src/levels';

const first = LEVELS[0]!;

test('blocked keys are not counted and show a gentle hint', async ({ page }) => {
  await openLevel(page, first.id);
  await page.keyboard.press('w');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await expect(page.getByTestId('hint')).toContainText('not used in this level');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await expect(page.getByTestId('hint')).toContainText('Arrow keys are off');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  // Esc is always allowed and counted.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('key-count')).toHaveText('1');
  await page.keyboard.press('l');
  await expect(page.getByTestId('key-count')).toHaveText('2');
  await expect(page.getByTestId('key-log')).toContainText('<Esc>');
});

test('IME input is detected and not counted', async ({ page }) => {
  await openLevel(page, first.id);
  await page.locator('.cm-content').evaluate((el) => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Process', keyCode: 229, bubbles: true, cancelable: true }));
  });
  await expect(page.getByTestId('hint')).toContainText('English input');
  await expect(page.getByTestId('key-count')).toHaveText('0');
});

test('mouse clicks do not move the cursor', async ({ page }) => {
  await openLevel(page, first.id);
  const line = page.locator('.cm-line').nth(2);
  await line.click({ position: { x: 60, y: 5 } });
  const head = await page.evaluate(() => (window as any).__gameView.state.selection.main.head);
  expect(head).toBe(0);
  await expect(page.getByTestId('key-count')).toHaveText('0');
});

test('F2 and the button restart the level and save the unfinished try', async ({ page }) => {
  await openLevel(page, first.id);
  await pressKeys(page, ['l', 'l']);
  await expect(page.getByTestId('key-count')).toHaveText('2');
  await page.keyboard.press('F2');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, ['j']);
  await page.getByTestId('restart').click();
  await expect(page.getByTestId('key-count')).toHaveText('0');
  const save = await readSave(page);
  expect(save.records.map((r: any) => [r.totalKeys, r.completed])).toEqual([
    [2, false],
    [1, false],
  ]);
});

test('coach explains a wasteful path; keyboard retry and next level work', async ({ page }) => {
  const level = LEVELS[1]!; // w and b
  await unlockLevels(page, 1);
  await openLevel(page, level.id);
  await pressKeys(page, [...'lllllllllll', 'j', 'w', 'w', 'b', 'b']);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('coach-tip')).toContainText('pressed l 11 times in a row');
  await expect(page.getByTestId('coach-why')).toContainText('jumps over a whole word');
  await expect(page.locator('.score-row [data-stars]')).toHaveAttribute('data-stars', '1');
  await expect(page.getByTestId('replay-player')).toBeVisible();
  await expect(page.getByTestId('replay-recommended')).toBeVisible();
  await page.screenshot({ path: 'test-results/result-screen.png', fullPage: true });

  await page.keyboard.press('r');
  await expect(page.getByTestId('game')).toBeVisible();
  await pressKeys(page, level.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('coach-tip')).toContainText('matched the recommended path');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('game')).toBeVisible();
  await expect(page.locator('.game-title')).toContainText(LEVELS[2]!.title.en);
});

test('progress is saved and unlocks the next level after reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId(`level-${LEVELS[1]!.id}`)).toBeDisabled();
  await page.keyboard.press('1');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId(`level-${LEVELS[1]!.id}`)).toBeEnabled();
  await expect(page.getByTestId(`level-${first.id}`).locator('[data-stars]')).toHaveAttribute('data-stars', '3');
});

test('the game still works when localStorage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked');
      },
    });
  });
  await page.goto('/');
  await expect(page.getByText('Progress cannot be saved')).toBeVisible();
  await page.getByTestId(`level-${first.id}`).click();
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
});
