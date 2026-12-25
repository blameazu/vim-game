import { test, expect, pressKeys } from './fixtures';
import { LEVELS, TASKS, levelById } from '../src/levels';
import { STORAGE_KEY } from '../src/core/storage';
import { DAILY_ADVANCED, DAILY_BEGINNER } from '../src/levels/daily';

// Stage 47: players who come back after a break.
const TODAY = '2026-12-20';

/** The first `n` levels finished with the recommended path on `date`. */
function finished(n: number, date: string, stars = 3) {
  const best: Record<string, unknown> = {};
  const records = LEVELS.slice(0, n).map((l) => {
    const keys = l.recommended.keys;
    best[l.id] = { levelVersion: l.version, stars, keys: keys.length };
    return { levelId: l.id, levelVersion: l.version, startedAt: `${date}T10:00:00.000Z`, keys: keys.map((key, t) => ({ key, t })), totalKeys: keys.length, stars, completed: true, hintsUsed: 0 };
  });
  return { version: 4, records, best, personalBest: {}, review: {}, growth: {} };
}

async function open(page: import('@playwright/test').Page, save: unknown) {
  await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00Z`));
  await page.addInitScript(
    ([key, value]) => {
      if (!localStorage.getItem(key!)) localStorage.setItem(key!, value!);
    },
    [STORAGE_KEY, JSON.stringify(save)],
  );
  await page.goto('/');
}

/** How many levels are finished right after V was learned. */
const AFTER_V = LEVELS.findIndex((l) => l.id === 'visual-line') + 1;

test('after a long break: welcome, a warm-up of three, then on with the next level', async ({ page }) => {
  await open(page, finished(AFTER_V, '2026-10-20'));
  await expect(page.getByTestId('welcome-back')).toContainText('@@ v V');
  await expect(page.getByTestId('review-count')).toContainText('0/3');
  // The button starts them; they are not listed as well.
  await expect(page.getByTestId('review-why')).toHaveCount(0);
  // The commands learned so far are one click away.
  await page.getByTestId('cheat-sheet').locator('summary').click();
  await expect(page.getByTestId('cheat-sheet')).toContainText('inner word');
  await expect(page.getByTestId('cheat-sheet')).toContainText('when you want to change a word');
  await page.getByTestId('cheat-sheet').locator('summary').click();

  await page.getByTestId('warm-up').click();
  for (let i = 0; i < 3; i++) {
    // Each play ends at its own time: cards with the same time are one review.
    await page.clock.setFixedTime(new Date(`${TODAY}T12:0${i + 1}:00Z`));
    await expect(page.locator('.cm-content')).toBeFocused();
    const level = levelById((await page.getByTestId('game').getAttribute('data-level'))!)!;
    await pressKeys(page, level.recommended.keys);
    await expect(page.getByTestId('next')).toContainText(i < 2 ? 'Next review' : 'Back to home');
    await page.keyboard.press('Enter');
  }
  await expect(page.getByTestId('review')).toContainText("Today's reviews are done");
  await expect(page.getByTestId('review-count')).toContainText('3/3');
  await expect(page.getByTestId('warm-up')).toHaveCount(0);
  await expect(page.getByTestId('continue')).toBeFocused();
  await expect(page.getByTestId('continue')).toContainText(`${AFTER_V + 1}.`);
});

test('after the reviews of the day: one more by choice, from home and from the result', async ({ page }) => {
  await open(page, finished(AFTER_V, '2026-12-01'));
  let minute = 1;
  const play = async () => {
    await page.clock.setFixedTime(new Date(`${TODAY}T12:${String(minute++).padStart(2, '0')}:00Z`));
    await expect(page.locator('.cm-content')).toBeFocused();
    const id = (await page.getByTestId('game').getAttribute('data-level'))!;
    await pressKeys(page, levelById(id)!.recommended.keys);
    await expect(page.getByTestId('review-note')).toBeVisible();
    return id;
  };
  const played: string[] = [];
  await page.getByTestId('warm-up').click();
  for (let i = 0; i < 3; i++) {
    played.push(await play());
    await expect(page.getByTestId('more-review')).toHaveCount(i < 2 ? 0 : 1);
    // Enter still leads home: more is a choice, not the next step.
    await page.keyboard.press('Enter');
  }
  await expect(page.getByTestId('continue')).toBeFocused();
  await expect(page.getByTestId('review-why')).toHaveCount(0);
  await page.getByTestId('more-review').click();
  played.push(await play());
  await expect(page.getByTestId('next')).toContainText('Back to home');
  await page.getByTestId('more-review').click();
  played.push(await play());
  expect(new Set(played).size).toBe(5);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('review-count')).toContainText('3/3');
});

test('the next day there is no welcome, only Continue', async ({ page }) => {
  await open(page, finished(10, '2026-12-19'));
  await expect(page.getByTestId('continue')).toBeFocused();
  await expect(page.getByTestId('welcome-back')).toHaveCount(0);
});

test('a review on a level that does not teach the command says what it does', async ({ page }) => {
  await open(page, finished(40, '2026-12-19'));
  await expect(page.getByTestId('continue')).toBeVisible();
  await page.goto('/levels/op-challenge?review=;');
  await expect(page.getByTestId('reminder')).toContainText('repeat the last f/t');
  await page.goto('/levels/repeat-find?review=;');
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('reminder')).toHaveCount(0);
});

test('at the end of the path: real tasks first, then the reviews of the day, then a real editor', async ({ page }) => {
  const save = finished(LEVELS.length, '2026-12-19');
  save.best[LEVELS[9]!.id] = { levelVersion: LEVELS[9]!.version, stars: 2, keys: 99 };
  Object.assign(save.records[9]!, { stars: 2, totalKeys: 99 });
  await open(page, save);
  await expect(page.getByTestId('path-done')).toContainText('If you use Vim every day');
  await expect(page.getByTestId('continue')).toContainText('Real task:');
  await page.getByTestId('to-real-vim').click();
  await expect(page.getByTestId('real-vim')).toBeVisible();

  for (const l of TASKS) save.best[l.id] = { levelVersion: l.version, stars: 3, keys: l.recommended.keys.length };
  const put = async () => {
    await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [STORAGE_KEY, JSON.stringify(save)]);
    await page.goto('/');
  };
  // Nothing is due yet: there is nothing left to do here, and the game says so.
  await put();
  await expect(page.getByTestId('continue')).toHaveText('Use it in real Vim');
  await expect(page.getByTestId('more-stars')).toContainText('More stars: 10.');
  // Two weeks later, with a play yesterday: the reviews come first.
  save.records = save.records.map((r) => ({ ...r, startedAt: r.startedAt.replace('2026-12-19', '2026-12-08') }));
  save.records.push({ ...save.records.at(-1)!, startedAt: '2026-12-19T18:00:00.000Z' });
  await put();
  await expect(page.getByTestId('continue')).toHaveText("Today's reviews: 3 short levels");
  await expect(page.getByTestId('to-real-vim')).toBeVisible();
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('game')).toBeVisible();
});

test('months after the path: puzzles solved before say so, and nothing done is promised again', async ({ page }) => {
  const save = finished(LEVELS.length, '2026-12-19');
  for (const l of [...TASKS, ...DAILY_BEGINNER, ...DAILY_ADVANCED]) save.best[l.id] = { levelVersion: l.version, stars: 3, keys: l.recommended.keys.length };
  await open(page, save);
  await expect(page.getByTestId('daily-beginner')).toContainText('Solved before in');
  await expect(page.getByTestId('path-done')).toContainText('three reviews a day');
  await expect(page.getByTestId('path-done')).not.toContainText('real tasks');
  // Every puzzle has its three stars: the week asks for something else.
  await expect(page.getByTestId('quests')).not.toContainText('daily');
});

test('two months after the path: the warm-up names its commands', async ({ page }) => {
  const save = finished(LEVELS.length, '2026-10-20');
  save.review = Object.fromEntries(['x', 'dd', 'f', 'w', 'p'].map((c) => [c, { box: 3, due: '2026-11-15', last: '2026-10-20T10:00:00.000Z' }]));
  await open(page, save);
  await page.getByTestId('warm-up').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByText('From memory')).toHaveCount(0);
});
