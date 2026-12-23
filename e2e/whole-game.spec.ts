import { test, expect, pressKeys, unlockLevels, openLevel } from './fixtures';
import { DAILY_ADVANCED, DAILY_BEGINNER, LEVELS, TASKS } from '../src/levels';
import { DAILY_SET_AFTER, WINDOWS_AFTER } from '../src/core/newcomer';
import { dailyPuzzle } from '../src/core/daily';
import { golfForDate } from '../src/levels/golf';

// Stage 62: the features of many stages, played as one game.
const TODAY = '2026-12-23';
const upTo = (id: string) => LEVELS.findIndex((l) => l.id === id) + 1;

test('home offers a thing only when the player has learned what it needs', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.goto('/');
  await expect(page.getByTestId('endless-open')).toBeVisible();
  await expect(page.getByTestId('daily-set')).toHaveCount(0);
  await expect(page.getByTestId('today-next')).toContainText('daily set');
  await expect(page.getByTestId('windows-open')).toHaveCount(0);
});

test('the daily set opens with its last move', async ({ page }) => {
  await unlockLevels(page, upTo(DAILY_SET_AFTER));
  await page.goto('/');
  await expect(page.getByTestId('daily-set')).toBeVisible();
  await expect(page.getByTestId('windows-open')).toHaveCount(0);
});

test('window levels are offered once the player can edit', async ({ page }) => {
  await unlockLevels(page, upTo(WINDOWS_AFTER));
  await page.goto('/');
  await expect(page.getByTestId('windows-open')).toBeVisible();
});

test("Enter goes through today's puzzles one after the other, then home", async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00Z`));
  await unlockLevels(page, upTo('op-challenge'));
  await page.goto('/');
  await page.getByTestId('daily-beginner').click();
  const steps = [
    { level: dailyPuzzle(DAILY_BEGINNER, 'beginner', TODAY), next: 'Next: advanced daily puzzle (Enter)' },
    { level: dailyPuzzle(DAILY_ADVANCED, 'advanced', TODAY), next: 'Next: Daily shortest (Enter)' },
    { level: golfForDate(TODAY), next: 'Back to home (Enter)' },
  ];
  for (const { level, next } of steps) {
    await expect(page.getByTestId('game')).toHaveAttribute('data-level', level.id);
    await expect(page.locator('.cm-content')).toBeFocused();
    await pressKeys(page, level.recommended.keys);
    await expect(page.getByTestId('next')).toHaveText(next);
    await page.keyboard.press('Enter');
  }
  await expect(page.getByTestId('level-select')).toBeVisible();
  await expect(page.getByTestId('suggested')).toHaveCount(0);
});

test('after the last level the way on is the first real task, on the result and at home', async ({ page }) => {
  await unlockLevels(page, LEVELS.length - 1);
  const last = LEVELS.at(-1)!;
  await openLevel(page, last.id);
  await pressKeys(page, last.recommended.keys);
  await expect(page.getByTestId('next')).toHaveText('Next task (Enter)');
  await page.goto('/');
  await expect(page.getByTestId('continue')).toHaveText(`Real task: ${TASKS[0]!.title.en}`);
  // The finished chapters fold, so the open tasks are in view.
  await expect(page.getByTestId('done-chapters')).toBeVisible();
  await expect(page.getByTestId(`level-${TASKS[0]!.id}`)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', TASKS[0]!.id);
});
