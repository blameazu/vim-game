import type { Page } from '@playwright/test';
import { test, expect, openHarness, pressKeys, problemWith, readSave, skipFinishPause, typePath } from './fixtures';
import { gateAccepts } from '../src/core/verify';
import { LEVELS } from '../src/levels';
import { GOLF_SEEDS, golfForDate } from '../src/levels/golf';
import { addDays } from '../src/core/daily';
import { STORAGE_KEY } from '../src/core/storage';
import { simulate } from '../src/core/motions';
import type { MoveLevel } from '../src/core/types';

/** Two keys that end where they started (a wasted pair), checked with the movement model. */
function wastedPair(level: MoveLevel): string[] {
  for (const pair of [['l', 'h'], ['h', 'l'], ['j', 'k'], ['k', 'j']]) {
    const end = simulate(level.text, level.start, pair).at(-1)!.cursor;
    if (end.line === level.start.line && end.ch === level.start.ch) return pair;
  }
  throw new Error('no wasted pair');
}

const TODAY = '2026-12-08';

async function at(page: Page, date: string) {
  await page.clock.setFixedTime(new Date(`${date}T12:00:00Z`));
}

async function seed_(page: Page, save: unknown) {
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [STORAGE_KEY, JSON.stringify(save)],
  );
}

function levelsDone(upTo = LEVELS.length) {
  const best: Record<string, unknown> = {};
  for (const l of LEVELS.slice(0, upTo)) best[l.id] = { levelVersion: l.version, stars: 1, keys: 99 };
  return { version: 4, records: [], best, personalBest: {}, review: {}, growth: {} };
}

test('daily shortest: shown on the home screen, played from there, best kept and shared', async ({ page }) => {
  await at(page, TODAY);
  await seed_(page, levelsDone());
  await page.goto('/');
  const level = golfForDate(TODAY);
  const n = level.best.keys.length;
  const row = page.getByTestId('golf');
  await expect(row).toBeEnabled();
  await expect(row).toContainText(`Shortest: ${n} keys`);
  await row.click();
  await expect(page).toHaveURL(new RegExp(`/shortest/${TODAY}$`));
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', level.id);
  await expect(page.getByTestId('game')).toContainText(`The shortest path is ${n} keys`);
  await expect(page.locator('.cm-content')).toBeFocused();

  // A longer path first: two wasted keys at the start.
  await pressKeys(page, [...wastedPair(level), ...level.best.keys]);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/shortest/${TODAY}/result$`));
  await expect(page.getByTestId('share-text')).toContainText(`${n + 2} keys (+2, shortest ${n}) · 1 try`);
  await expect(page.getByTestId('share-text')).not.toContainText(level.best.keys.join(''));

  // Again, the shortest this time.
  await page.keyboard.press('r');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, level.best.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('result-keys')).toHaveText(`${n} keys`);
  await expect(page.getByTestId('share-text')).toContainText(`${n} keys (✓ shortest, shortest ${n}) · 2 tries`);
  await page.screenshot({ path: 'test-results/golf-result.png', fullPage: true });

  const save = await readSave(page);
  expect(save.records.at(-1)).toMatchObject({ levelId: level.id, totalKeys: n, completed: true, mode: { kind: 'golf', date: TODAY } });
  // No best result and no XP from the daily shortest.
  expect(save.best[level.id]).toBeUndefined();

  await page.goto('/');
  await expect(page.getByTestId('golf')).toContainText(`✓ Your best: ${n} keys · shortest: ${n} · 2 tries`);
  await page.screenshot({ path: 'test-results/golf-home.png', fullPage: true });
});

test('daily shortest opens after chapter 4; other days are closed', async ({ page }) => {
  await at(page, TODAY);
  const after = LEVELS.findIndex((l) => l.id === 'jump-challenge');
  await seed_(page, levelsDone(after));
  await page.goto('/');
  await expect(page.getByTestId('golf')).toHaveCount(0);
  await expect(page.getByTestId('today-next')).toContainText('Daily shortest');
  await page.goto(`/shortest/${TODAY}`);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId('today-next')).toBeVisible();
});

test('daily shortest: an old day redirects home', async ({ page }) => {
  await at(page, TODAY);
  await seed_(page, levelsDone());
  await page.goto(`/shortest/${addDays(TODAY, -3)}`);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId('golf')).toBeVisible();
  // Yesterday still opens, for a play across midnight.
  await page.goto(`/shortest/${addDays(TODAY, -1)}`);
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', golfForDate(addDays(TODAY, -1)).id);
});

// Every pool puzzle: its proven shortest path in the game's editor. A few of them are also played on their day.
const DAYS = GOLF_SEEDS.map((_, i) => addDays('2027-01-01', i));
test('daily shortest pool: every proven path finishes in the real editor, with its last key and with open commands only', async ({ page }) => {
  await openHarness(page);
  for (const date of DAYS) {
    const level = golfForDate(date);
    expect.soft(gateAccepts(level, level.best.keys), date).toBeNull();
    expect.soft(await problemWith(page, level, level.best.keys), date).toBeNull();
  }
});

test('daily shortest: puzzles opened by their address on their day', async ({ page }) => {
  await seed_(page, levelsDone());
  await skipFinishPause(page);
  for (const date of DAYS.filter((_, i) => i % 30 === 7)) {
    const level = golfForDate(date);
    await at(page, date);
    await page.goto(`/shortest/${date}`);
    await expect(page.getByTestId('game')).toHaveAttribute('data-level', level.id);
    await expect(page.locator('.cm-content')).toBeFocused();
    await typePath(page, level.best.keys);
    await expect(page.getByTestId('result-keys')).toHaveText(`${level.best.keys.length} keys`);
  }
});
