import { test, expect, pressKeys } from './fixtures';
import { LEVELS, levelById } from '../src/levels';
import { STORAGE_KEY } from '../src/core/storage';
import { FRESH } from '../src/levels/fresh';

// Stage 77: commands come back without being named.
const TODAY = '2026-12-20';

function finished(n: number, date: string, review: Record<string, unknown> = {}) {
  const best: Record<string, unknown> = {};
  const records = LEVELS.slice(0, n).map((l) => {
    const keys = l.recommended.keys;
    best[l.id] = { levelVersion: l.version, stars: 3, keys: keys.length };
    return { levelId: l.id, levelVersion: l.version, startedAt: `${date}T10:00:00.000Z`, keys: keys.map((key, t) => ({ key, t })), totalKeys: keys.length, stars: 3, completed: true, hintsUsed: 0 };
  });
  return { version: 4, records, best, personalBest: {}, review, growth: {} };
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

test('a review from memory names the command only on the result', async ({ page }) => {
  const save = finished(LEVELS.findIndex((l) => l.id === 'repeat-find') + 1, '2026-12-19', { ';': { box: 1, due: TODAY, last: '2026-12-17T10:00:00.000Z' } });
  await open(page, save);
  const row = page.getByTestId('review-;');
  await expect(row).toContainText('From memory');
  await expect(row).not.toContainText(';');
  await expect(row).not.toContainText('Repeat');
  await row.click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', 'repeat-find');
  await expect(page.locator('.game-header')).toContainText('from memory');
  await expect(page.locator('.mission')).not.toContainText(';');
  await expect(page.locator('.new-commands')).toHaveCount(0);
  await expect(page.getByTestId('demo')).toHaveCount(0);
  await expect(page.getByTestId('ghost-toggle')).toHaveCount(0);
  expect(await page.title()).not.toContain(levelById('repeat-find')!.title.en);
  await pressKeys(page, levelById('repeat-find')!.recommended.keys);
  await expect(page.getByTestId('review-note')).toContainText('It was about ;');
  const card = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).review[';'], STORAGE_KEY);
  expect(card).toMatchObject({ box: 2, due: '2026-12-27' });
});

test('a level done with the full hint comes back the next day', async ({ page }) => {
  await open(page, finished(LEVELS.findIndex((l) => l.id === 'repeat-find'), '2026-12-19'));
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.keyboard.press('F4');
  await page.keyboard.press('F4');
  // Start over, and press what the hint said.
  await page.keyboard.press('F2');
  await expect(page.getByTestId('hints')).toHaveCount(0);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, levelById('repeat-find')!.recommended.keys);
  await expect(page.getByTestId('next')).toBeVisible();
  await page.goto('/');
  await expect(page.getByTestId('continue')).toBeVisible();
  await expect(page.getByTestId('review')).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2026-12-21T12:00:00Z'));
  await page.goto('/');
  await expect(page.getByTestId('review-,')).toContainText('You used the full hint');
});

test('after two good reviews the command is asked for in a text the player has not seen', async ({ page }) => {
  await open(page, finished(LEVELS.length, '2026-12-19', { gv: { box: 2, due: TODAY, last: '2026-12-19T10:00:00.000Z' } }));
  const row = page.getByTestId('review-gv');
  await expect(row).toContainText('From memory');
  await row.click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', 'select-again~2');
  await expect(page.locator('.mission')).toContainText('In the three prices');
  await expect(page.locator('.mission')).not.toContainText('gv');
  // Reloading keeps the text, and starting over does not lose it.
  await page.reload();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, ['V', 'j']);
  await page.keyboard.press('F2');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await pressKeys(page, FRESH.find((l) => l.id === 'select-again~2')!.recommended.keys);
  await expect(page.getByTestId('review-note')).toContainText('It was about gv');
  const save = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
  expect(save.review.gv).toMatchObject({ box: 3, due: '2027-01-03' });
  expect(save.best['select-again~2']).toBeUndefined();
});

// Stage 135: endless practice puts a review off, but not for good, and the row says so.
test('commands drilled every day in endless practice still come back, and the rows do not say they were unused', async ({ page }) => {
  const { STORAGE_KEY: ENDLESS_KEY, emptyEndless, LADDER } = await import('../src/core/endless');
  const samples = Array.from({ length: 12 }, () => ({ e: 1, t: 400 }));
  const endless = { ...emptyEndless(), open: LADDER.length, skills: Object.fromEntries(LADDER.map((c) => [c, samples])), last: Object.fromEntries(LADDER.map((c) => [c, '2026-12-19'])), days: { '2026-12-19': 25 } };
  await page.addInitScript(([key, value]) => localStorage.getItem(key!) || localStorage.setItem(key!, value!), [ENDLESS_KEY, JSON.stringify(endless)]);
  await open(page, finished(LEVELS.findIndex((l) => l.id === 'repeat-find') + 1, '2026-12-01'));
  const rows = page.locator('.review-list > li > button');
  await expect(rows).toHaveCount(3);
  let drilled = 0;
  for (const row of await rows.all()) {
    const command = (await row.getAttribute('data-testid'))!.slice('review-'.length);
    // Commands endless practice has no rounds for were really not used.
    if ((LADDER as readonly string[]).includes(command)) {
      drilled++;
      await expect(row).toContainText('Quick in endless practice');
      await expect(row).not.toContainText('Not used');
    } else await expect(row).toContainText('Not used');
  }
  expect(drilled).toBeGreaterThan(0);
});
