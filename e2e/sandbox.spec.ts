import { test, expect, pressKeys, readSave, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';
import { SANDBOX_TEXTS } from '../src/levels/sandbox';

// In one step: evaluateAll finds the lines first and reads them later, and a line redrawn in between reads as ''.
const editorText = (page: import('@playwright/test').Page) =>
  page.evaluate(() => [...document.querySelectorAll('.cm-line')].map((l) => l.textContent ?? ''));

test('a new player sees only what they can play: no practice panel, no locked rows', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('continue')).toBeVisible();
  await expect(page.getByTestId('sandbox-open')).toHaveCount(0);
  await expect(page.getByTestId('kata')).toHaveCount(0);
  await expect(page.getByTestId('daily-beginner')).toHaveCount(0);
  await expect(page.getByTestId('golf')).toHaveCount(0);
  await expect(page.getByTestId('earlier')).toHaveCount(0);
  await expect(page.getByTestId('next-daily')).toHaveCount(0);
  await expect(page.getByTestId('today')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/home-new-player.png', fullPage: true });
  // After the first level, one line says what the next chapter opens.
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[0]!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.getByRole('button', { name: /Levels/ }).click();
  await expect(page.getByTestId('today-next')).toHaveText('Finish "Words and lines" to open: beginner daily puzzle, daily set');
});

test('free practice: learned commands only, no goal, no hints, nothing saved', async ({ page }) => {
  // Chapters 0 and 1 only: h j k l, i, x and u are learned; w is not.
  const upTo = LEVELS.findIndex((l) => l.chapter === 2);
  await unlockLevels(page, upTo);
  await page.goto('/');
  await page.getByTestId('sandbox-open').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('hint-button')).toHaveCount(0);
  await expect(page.getByTestId('target')).toHaveCount(0);
  await expect(page.getByTestId('goal-progress')).toHaveText('No goal, no score');

  await pressKeys(page, ['j', 'l', 'l']);
  await expect(page.getByTestId('key-count')).toHaveText('3');
  // Not learned yet: blocked, with the usual hint, and not counted.
  await pressKeys(page, ['w']);
  await expect(page.getByTestId('hint')).toContainText('w');
  await expect(page.getByTestId('key-count')).toHaveText('3');
  expect(await editorText(page)).toEqual(SANDBOX_TEXTS[0]);
  // F4 shows no hints here.
  await page.keyboard.press('F4');
  await expect(page.getByTestId('hints')).toHaveCount(0);

  await page.getByTestId('another-text').click();
  await expect(page.locator('.cm-line').first()).toHaveText(SANDBOX_TEXTS[1]![0]!);
  await expect(page.getByTestId('key-count')).toHaveText('0');

  await page.getByRole('button', { name: /Levels/ }).click();
  const save = await readSave(page);
  expect(save.records ?? []).toEqual([]);
});

test('free practice with every chapter: * # and the new text objects work', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await page.goto('/');
  await page.getByTestId('sandbox-open').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  // "message" on the const line: * goes to its next use and # back. After #, n keeps going backward (and wraps).
  await pressKeys(page, ['5', 'j', 'w', 'w', '*', '#', 'c', 'i', 'w', 'm', 's', 'g', '<Esc>', 'n', '.', 'n', '.']);
  const text = await editorText(page);
  expect(text.slice(5, 8)).toEqual(['  const msg = "Hello, " + name + "!";', '  console.log(msg);', '  return msg;']);
  await pressKeys(page, ['k', 'k', 'f', '{', 'k', 'f', '(', 'c', 'i', '(', 'w', 'h', 'o', '<Esc>']);
  expect((await editorText(page))[4]).toBe('function greet(who) {');
  await pressKeys(page, ['j', 'j', 'j', 'j', 'd', 'i', '{']);
  // Six keys after the last change, all counted; nothing finished the "level".
  await expect(page.getByTestId('game')).toBeVisible();
  await expect(page.getByTestId('result')).toHaveCount(0);
});
