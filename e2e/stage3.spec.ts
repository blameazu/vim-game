import type { Page } from '@playwright/test';
import { allowClipboard, BASE_URL, test, expect, clickLevel, pathsOf, pressKeys, unlockLevels, readSave, saveWith, skipFinishPause, typePath } from './fixtures';
import { DAILY_ADVANCED, DAILY_BEGINNER, LEVELS, TASKS, levelById } from '../src/levels';
import { addDays, dailyPuzzle } from '../src/core/daily';
import { starsFor } from '../src/core/scoring';
import { STORAGE_KEY } from '../src/core/storage';
import type { DailyTier, Level } from '../src/core/types';

const BASE_DATE = '2026-12-07';
const POOLS: Record<DailyTier, readonly Level[]> = { beginner: DAILY_BEGINNER, advanced: DAILY_ADVANCED };

/** A UTC date on which `level` is the daily puzzle of its tier. */
function dateFor(tier: DailyTier, level: Level): string {
  for (let i = 0; i < 400; i++) {
    const d = addDays(BASE_DATE, i);
    if (dailyPuzzle(POOLS[tier], tier, d).id === level.id) return d;
  }
  throw new Error(`no date for ${level.id}`);
}

async function atDate(page: Page, date: string) {
  await page.clock.setFixedTime(new Date(`${date}T12:00:00Z`));
}

const tierOf = (l: Level): DailyTier => (DAILY_BEGINNER.includes(l) ? 'beginner' : 'advanced');

// Every daily puzzle on its own date, typed live. The first of each part is opened from the home screen.
const PART = 8;
const dailies = [...DAILY_BEGINNER, ...DAILY_ADVANCED];
for (let c = 0; c < dailies.length; c += PART) {
  const part = dailies.slice(c, c + PART);
  test(`daily puzzles ${part[0]!.id} to ${part.at(-1)!.id}: every path finishes, as the puzzle of its day`, async ({ page }) => {
    await skipFinishPause(page);
    await unlockLevels(page, LEVELS.length);
    for (const [i, level] of part.entries()) {
      const tier = tierOf(level);
      const date = dateFor(tier, level);
      await atDate(page, date);
      if (i === 0) {
        await page.goto('/');
        await expect(page.getByTestId(`daily-${tier}`)).toHaveAttribute('data-level', level.id);
        await page.getByTestId(`daily-${tier}`).click();
      } else await page.goto(`/levels/${level.id}?daily=${date}&tier=${tier}`);
      for (const [n, path] of pathsOf(level).entries())
        await test.step(`${level.id}: ${path.name} path (${path.keys.join('')})`, async () => {
          if (n > 0) await page.getByTestId('retry').click();
          await expect(page.locator('.cm-content')).toBeFocused();
          await typePath(page, path.keys);
          const total = path.keys.length;
          await expect(page.getByTestId('result-keys')).toHaveText(`${total} ${total === 1 ? 'key' : 'keys'}`);
          const stars = starsFor(true, total, level.recommended.keys.length);
          const rec = (await readSave(page)).records.at(-1);
          expect(rec).toMatchObject({ levelId: level.id, totalKeys: total, stars, completed: true, mode: { kind: 'daily', date, tier } });
          expect(rec.keys.map((k: { key: string }) => k.key)).toEqual(path.keys);
          await expect(page.getByTestId('share-text')).toContainText(`daily ${date} (${tier})`);
        });
    }
  });
}

test('past daily puzzles can be replayed; replays are marked and do not add to days done', async ({ page }) => {
  await atDate(page, BASE_DATE);
  await unlockLevels(page, LEVELS.length);
  await page.goto('/');
  await expect(page.getByTestId('daily-counts')).toHaveCount(0);
  const past = addDays(BASE_DATE, -2);
  const level = dailyPuzzle(DAILY_BEGINNER, 'beginner', past);
  await page.getByTestId('earlier').locator('summary').click();
  const button = page.getByTestId(`earlier-${past}-beginner`);
  await expect(button).toHaveAttribute('data-level', level.id);
  await expect(button).toContainText('Not played');
  await page.screenshot({ path: 'test-results/earlier.png', fullPage: true });
  await button.click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('game')).toContainText(`replay ${past}`);
  await pressKeys(page, level.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('share-text')).toContainText(`daily ${past} (beginner) · replay`);
  expect((await readSave(page)).records.at(-1).mode).toEqual({ kind: 'daily', date: past, tier: 'beginner' });
  await page.getByTestId('next').click();
  // The replay does not count; today's puzzle does.
  await expect(page.getByTestId('daily-counts')).toHaveCount(0);
  await page.getByTestId('earlier').locator('summary').click();
  await expect(page.getByTestId(`earlier-${past}-beginner`)).toContainText('Done: ★★★');
  const today = dailyPuzzle(DAILY_BEGINNER, 'beginner', BASE_DATE);
  await page.getByTestId('daily-beginner').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, today.recommended.keys);
  await expect(page.getByTestId('share-text')).not.toContainText('replay');
  await page.goto('/');
  await expect(page.getByTestId('daily-counts')).toHaveText('Daily puzzles: 1/7 days this week');
});

// Every real task, typed live, with nothing finished but what opens it. The first of each part is opened from the task list.
for (let c = 0; c < TASKS.length; c += PART) {
  const part = TASKS.slice(c, c + PART);
  test(`real tasks ${part[0]!.id} to ${part.at(-1)!.id}: every path finishes`, async ({ page }) => {
    await skipFinishPause(page);
    const opens = (level: Level) => LEVELS.findIndex((l) => l.id === level.unlockAfter) + 1;
    await unlockLevels(page, opens(part[0]!));
    for (const [i, level] of part.entries()) {
      if (i === 0) {
        await page.goto('/');
        await clickLevel(page, `level-${level.id}`);
      } else {
        await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [STORAGE_KEY, saveWith(opens(level))]);
        await page.goto(`/levels/${level.id}?task=1`);
      }
      for (const [n, path] of pathsOf(level).entries())
        await test.step(`${level.id}: ${path.name} path (${path.keys.join('')})`, async () => {
          if (n > 0) await page.getByTestId('retry').click();
          await expect(page.locator('.cm-content')).toBeFocused();
          await typePath(page, path.keys);
          const rec = (await readSave(page)).records.at(-1);
          expect(rec).toMatchObject({ levelId: level.id, totalKeys: path.keys.length, completed: true, mode: { kind: 'task' } });
        });
    }
  });
}

test('daily puzzles open after their chapter; the result can be shared without the path', async ({ page, context }) => {
  await allowClipboard(context);
  await atDate(page, BASE_DATE);
  const beginner = dailyPuzzle(DAILY_BEGINNER, 'beginner', BASE_DATE);
  // Finished up to chapter 2's last level: beginner opens, advanced stays locked.
  await unlockLevels(page, LEVELS.findIndex((l) => l.id === 'move-mix') + 1);
  await page.goto('/');
  await expect(page.getByTestId('next-daily')).toHaveText('new in 12h 0m');
  await expect(page.getByTestId('daily-advanced')).toHaveCount(0);
  await expect(page.getByTestId('today-next')).toContainText('Big jumps');
  await expect(page.getByTestId('today-next')).toContainText('Daily shortest');
  // Real tasks appear once the first one opens (stage 109).
  await expect(page.getByTestId('level-task-json')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/home.png', fullPage: true });

  await page.getByTestId('daily-beginner').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('game')).toContainText('Daily');
  await pressKeys(page, beginner.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  const n = beginner.recommended.keys.length;
  const text = `Vim Path Coach daily ${BASE_DATE} (beginner)\n★★★ ${n} keys · 3 stars at ${n} or fewer\n${BASE_URL}/`;
  await expect(page.getByTestId('share-text')).toHaveText(text);
  await page.getByTestId('share-copy').click();
  await expect(page.getByTestId('share')).toContainText('Copied');
  // The Windows clipboard turns \n into \r\n.
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe(text);
  await page.screenshot({ path: 'test-results/daily-result.png', fullPage: true });

  // The home button (Enter when no button has focus) goes home, where today's puzzle shows as done.
  await expect(page.getByTestId('next')).toHaveText(/home/);
  await page.getByTestId('next').click();
  await expect(page.getByTestId('daily-beginner')).toContainText(`✓ ★★★ ${n} keys`);
  // The next UTC day brings a different puzzle.
  await atDate(page, addDays(BASE_DATE, 1));
  await page.reload();
  await expect(page.getByTestId('daily-beginner')).toContainText('Not played yet');
  await expect(page.getByTestId('daily-beginner')).not.toHaveAttribute('data-level', beginner.id);
});

test('review explains why a command comes up and schedules it after practice', async ({ page }) => {
  await atDate(page, BASE_DATE);
  const level = levelById('find-f')!; // recommended path uses f
  const i = LEVELS.indexOf(level);
  const best: Record<string, unknown> = {};
  for (const l of LEVELS.slice(0, i + 1)) best[l.id] = { levelVersion: l.version, stars: 1, keys: 99 };
  const slow = ['l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l'];
  const record = {
    levelId: level.id, levelVersion: level.version, startedAt: `${addDays(BASE_DATE, -1)}T10:00:00.000Z`,
    keys: slow.map((key, t) => ({ key, t })), totalKeys: slow.length, stars: 1, completed: true, hintsUsed: 0,
  };
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [STORAGE_KEY, JSON.stringify({ version: 2, records: [record], best, personalBest: {} })],
  );
  await page.goto('/');
  const item = page.getByTestId('review-f');
  await expect(item).toContainText('f would have helped once');
  await expect(item).toContainText(`"${level.title.en}"`);
  await page.screenshot({ path: 'test-results/review.png', fullPage: true });
  await item.click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('game')).toContainText('Review f');
  // Practice on a level whose recommended path uses f (3 stars, no hint).
  const played = levelById((await page.getByTestId('game').getAttribute('data-level'))!)!;
  expect(played.recommended.keys).toContain('f');
  await pressKeys(page, played.recommended.keys);
  await expect(page.getByTestId('review-note')).toContainText('comes back later');
  const save = await readSave(page);
  expect(save.version).toBe(4);
  expect(save.review.f).toMatchObject({ box: 0, due: addDays(BASE_DATE, 1) });
  // Enter would go on with the next review of today.
  await page.goto('/');
  await expect(page.getByTestId('review-count')).toContainText('1/');
  await expect(page.getByTestId('review-f')).toHaveCount(0);
  // Due again tomorrow, with the reason.
  await atDate(page, addDays(BASE_DATE, 1));
  await page.reload();
  await expect(page.getByTestId('review-f')).toContainText('Last practiced yesterday');
});

test('stats show most used commands, the trend and what to practice', async ({ page }) => {
  await atDate(page, BASE_DATE);
  await unlockLevels(page, 3);
  await page.goto('/profile/records');
  await expect(page.getByTestId('stats-top')).toContainText('No finished plays yet');
  await page.getByTestId('nav-select').click();
  const first = LEVELS[0]!;
  await clickLevel(page, `level-${first.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.keyboard.press('l');
  await page.getByTestId('nav-profile').click();
  await page.getByTestId('profile-tab-records').click();
  await expect(page.getByTestId('stat-finished')).toHaveText('Finished plays1');
  await expect(page.getByTestId('stats-trend')).toContainText('12-07');
  await expect(page.getByTestId('stats-trend')).toContainText('100% · 1 play');
  await page.screenshot({ path: 'test-results/stats.png', fullPage: true });
});

test('stage 2 progress (save version 2) is read: stars, personal bests and the daily unlock', async ({ page }) => {
  await atDate(page, BASE_DATE);
  const best: Record<string, unknown> = {};
  for (const l of LEVELS.slice(0, LEVELS.findIndex((x) => x.id === 'move-mix') + 1)) best[l.id] = { levelVersion: l.version, stars: 3, keys: 5 };
  const v2 = {
    version: 2,
    records: [{ levelId: 'move-mix', levelVersion: 1, startedAt: '2026-12-01T00:00:00.000Z', keys: [{ key: 'w', t: 1 }], totalKeys: 1, stars: 3, completed: true, hintsUsed: 0 }],
    best,
    personalBest: { search: { levelVersion: levelById('search')!.version, keys: ['/', 'x', '<CR>'] } },
  };
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [STORAGE_KEY, JSON.stringify(v2)],
  );
  await page.goto('/');
  await expect(page.getByTestId('level-move-mix').locator('[data-stars]')).toHaveAttribute('data-stars', '3');
  await expect(page.getByTestId(`level-${LEVELS[LEVELS.findIndex((x) => x.id === 'move-mix') + 1]!.id}`)).toBeEnabled();
  await expect(page.getByTestId('daily-beginner')).toBeEnabled();
  // Playing something writes version 3 and keeps everything from version 2.
  await clickLevel(page, 'level-move-hjkl');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, levelById('move-hjkl')!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  const save = await readSave(page);
  expect(save.version).toBe(4);
  expect(save.records).toHaveLength(2);
  expect(save.personalBest).toEqual(v2.personalBest);
  expect(save.review).toEqual({});
});

test('linewise deletes that reach the last line leave no empty line (like real Vim)', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const text = ['one', '  two', 'three', 'four'];
  const cases: [string[], string[], { line: number; ch: number }][] = [
    [['j', 'j', 'd', 'j'], ['one', '  two'], { line: 1, ch: 2 }],
    [['j', 'j', '2', 'd', 'd'], ['one', '  two'], { line: 1, ch: 2 }],
    [['j', 'd', 'G'], ['one'], { line: 0, ch: 0 }],
    [['G', 'd', 'd'], ['one', '  two', 'three'], { line: 2, ch: 0 }],
    [['d', 'G'], [''], { line: 0, ch: 0 }],
    [['j', 'd', 'j'], ['one', 'four'], { line: 1, ch: 0 }],
    [['G', 'd', 'k', 'p'], ['one', '  two', 'three', 'four'], { line: 2, ch: 0 }],
  ];
  for (const [keys, want, cursor] of cases) {
    const frames = await page.evaluate(([t, k]) => (window as any).record({ text: t, start: { line: 0, ch: 0 }, editable: true }, k), [text, keys] as const);
    expect(frames.at(-1).text, keys.join('')).toEqual(want);
    expect(frames.at(-1).cursor, keys.join('')).toEqual(cursor);
  }
});

test('home offers to start or continue the main path and counts down to the next dailies', async ({ page }) => {
  await atDate(page, BASE_DATE);
  await page.goto('/');
  await expect(page.getByTestId('continue')).toHaveText(`Start: 1. ${LEVELS[0]!.title.en}`);
  // No countdown before any daily puzzle is open.
  await expect(page.getByTestId('next-daily')).toHaveCount(0);
  await page.evaluate(() => localStorage.clear());
  await unlockLevels(page, 3);
  await page.reload();
  await expect(page.getByTestId('continue')).toHaveText(`Continue: 4. ${LEVELS[3]!.title.en}`);
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', LEVELS[3]!.id);
});

test('a finished real task leads to the next one; Enter on home continues the main path', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await page.goto('/');
  await clickLevel(page, 'level-task-json');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, levelById('task-json')!.recommended.keys);
  await expect(page.getByTestId('next')).toHaveText('Next task (Enter)');
  await page.keyboard.press('Enter');
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', TASKS[1]!.id);
  await expect(page.getByTestId('game')).toContainText('Task');

  // From the last task, back to the ones still to do.
  await page.getByRole('button', { name: /Levels/ }).click();
  await clickLevel(page, `level-${TASKS.at(-1)!.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, TASKS.at(-1)!.recommended.keys);
  await expect(page.getByTestId('next')).toHaveText('Next task (Enter)');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', TASKS[1]!.id);
});

test('the Continue button has focus on the home screen, so Enter starts the next level', async ({ page }) => {
  await unlockLevels(page, 2);
  await page.goto('/');
  await expect(page.getByTestId('continue')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', LEVELS[2]!.id);
});
