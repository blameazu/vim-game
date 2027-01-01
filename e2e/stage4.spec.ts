import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, clickLevel, contrastOf, pressKeys, readSave, settle, unlockLevels } from './fixtures';
import { LEVELS, TASKS, levelById } from '../src/levels';
import { STORAGE_KEY } from '../src/core/storage';
import { SETTINGS_KEY } from '../src/core/settings';
import { rankOf } from '../src/core/growth';
import { en } from '../src/i18n/en';

/** Store a save (any version) before the page loads, once per test. */
async function seed(page: Page, save: unknown, settings?: unknown) {
  await page.addInitScript(
    ([key, value, sKey, sValue]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key!, value!);
        if (sValue) localStorage.setItem(sKey!, sValue);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [STORAGE_KEY, JSON.stringify(save), SETTINGS_KEY, settings ? JSON.stringify(settings) : ''],
  );
}

/** A stage 3 player who finished every main level with 3 stars, plus one daily puzzle and one task. */
/** The main levels when these tests were written: the seeded save lands on rank 7. */
const SEEDED_LEVELS = LEVELS.slice(0, 66);

function stage3Save() {
  const best: Record<string, unknown> = {};
  for (const l of SEEDED_LEVELS) best[l.id] = { levelVersion: l.version, stars: 3, keys: l.recommended.keys.length };
  const task = TASKS[0]!;
  best[task.id] = { levelVersion: task.version, stars: 2, keys: 99 };
  const w = levelById('move-w-b')!;
  return {
    version: 3,
    records: [
      { levelId: w.id, levelVersion: w.version, startedAt: '2026-12-01T10:00:00.000Z', keys: w.recommended.keys.map((key, t) => ({ key, t })), totalKeys: w.recommended.keys.length, stars: 3, completed: true, hintsUsed: 0 },
      { levelId: 'daily-b01', levelVersion: 1, startedAt: '2026-12-02T10:00:00.000Z', keys: [], totalKeys: 3, stars: 3, completed: true, hintsUsed: 0, mode: { kind: 'daily', date: '2026-12-02', tier: 'beginner' } },
    ],
    best,
    personalBest: {},
    review: { f: { box: 1, due: '2026-12-10', last: '2026-12-07T10:00:00.000Z' } },
  };
}

test('a stage 3 save gets its XP, rank and mastery at once, and nothing is lost', async ({ page }) => {
  const old = stage3Save();
  await seed(page, old);
  await page.goto('/');
  // Every main level x 25 + task 20 + 2 stars x 5 + one daily 15.
  const total = SEEDED_LEVELS.length * 25 + 45;
  const r = rankOf(total);
  await page.getByTestId('nav-profile').click();
  await expect(page.getByTestId('dojo')).toBeVisible();
  await expect(page.getByTestId('rank')).toHaveText(`Rank ${r.rank} · ${en.growth.belts[r.belt]}`);
  await expect(page.getByTestId('xp')).toContainText(`${total} XP in all`);
  await expect(page.getByTestId('xp-from').locator('div', { hasText: 'Levels' })).toContainText(String(SEEDED_LEVELS.length * 25));
  await expect(page.getByTestId('xp-from').locator('div', { hasText: 'Real tasks' })).toContainText('30');
  await expect(page.getByTestId('xp-from').locator('div', { hasText: 'Daily puzzles' })).toContainText('15');
  // The move-w-b play counts as a good use of w and b.
  await expect(page.getByTestId('skill-w')).toContainText('★☆☆☆☆');
  await expect(page.getByTestId('skill-w')).toContainText('1/3');
  await expect(page.getByTestId('skill-f')).toContainText('☆☆☆☆☆');
  const save = await readSave(page);
  expect(save.version).toBe(4);
  expect(save.best).toEqual(old.best);
  expect(save.review).toEqual(old.review);
  expect(save.records).toHaveLength(2);
  expect(save.growth.dailies).toEqual(['2026-12-02|beginner']);
  expect(save.growth.uses.w).toEqual(['move-w-b|2026-12-01']);
  await page.screenshot({ path: 'test-results/dojo.png', fullPage: true });
  const axe = await (await settle(page), new AxeBuilder({ page })).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});

test('a finished level shows the XP it gave; replaying the same way gives none', async ({ page }) => {
  await page.goto('/');
  const first = LEVELS[0]!;
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  // The monk stands next to the editor, palms together in Normal mode.
  await expect(page.getByTestId('companion').getByTestId('monk')).toHaveAttribute('data-pose', 'normal');
  await expect(page.getByTestId(`emblem-${first.chapter}`)).toBeVisible();
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('xp-gain')).toHaveText('+25 XP');
  // Used once: the level itself said so (stage 109). From mastery 2 on it is news.
  await expect(page.getByTestId('mastery-up')).toHaveCount(0);
  await expect(page.getByTestId('result-scene').getByTestId('monk')).toBeVisible();
  await page.getByTestId('retry').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('xp-gain')).toHaveCount(0);
  await expect(page.getByTestId('growth-note')).toContainText('You already earned the XP here');
  await expect(page.getByTestId('mastery-up')).toHaveCount(0);
});

test('while playing, the monk follows the Vim mode and cheers at the finish', async ({ page }) => {
  const i = LEVELS.findIndex((l) => l.kind === 'edit' && l.allowed.includes('i'));
  const level = LEVELS[i]!;
  await unlockLevels(page, i);
  await page.goto(`/levels/${level.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  const monk = page.getByTestId('companion').getByTestId('monk');
  await expect(monk).toHaveAttribute('data-pose', 'normal');
  await page.keyboard.press('i');
  await expect(monk).toHaveAttribute('data-pose', 'insert');
  await page.keyboard.press('Escape');
  await expect(monk).toHaveAttribute('data-pose', 'normal');
  await page.getByTestId('restart').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, level.recommended.keys);
  await expect(page.getByTestId('companion').getByTestId('monk')).toHaveAttribute('data-pose', 'cheer');
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('result-scene').getByTestId('monk')).toHaveAttribute('data-pose', 'cheer');
});

test('the dojo: i and Esc change the stance, Esc again goes home', async ({ page }) => {
  await page.goto('/profile');
  const monk = page.getByTestId('dojo').getByTestId('monk');
  await expect(monk).toHaveAttribute('data-pose', 'normal');
  await page.keyboard.press('i');
  await expect(monk).toHaveAttribute('data-pose', 'insert');
  await expect(page.getByTestId('dojo')).toContainText('Insert stance');
  await page.keyboard.press('Escape');
  await expect(monk).toHaveAttribute('data-pose', 'normal');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('level-select')).toBeVisible();
});

test('rewards open by rank, change only looks, and are kept; locked ones cannot be picked', async ({ page }) => {
  await seed(page, stage3Save());
  await page.goto('/');
  await page.getByTestId('nav-profile').click();
  // Rank 7: crimson (3), dawn (4), jade (6) open; violet (9), snow (11), ember (10) locked.
  await expect(page.getByTestId('reward-gi-violet')).toBeDisabled();
  await expect(page.getByTestId('reward-gi-violet')).toContainText('opens at rank 9');
  await expect(page.getByTestId('reward-cursor-ember')).toBeDisabled();
  await page.getByTestId('reward-gi-crimson').click();
  await page.getByTestId('reward-dojo-dawn').click();
  await page.getByTestId('reward-cursor-jade').click();
  const monk = page.getByTestId('dojo').getByTestId('monk');
  await expect(monk).toHaveAttribute('data-gi', 'crimson');
  await expect(page.getByTestId('dojo').getByTestId('dojo-stage')).toHaveClass(/dojo-dawn/);
  await expect(page.getByTestId('reward-gi-crimson')).toHaveAttribute('aria-pressed', 'true');
  const before = JSON.stringify((await readSave(page)).best);
  // The dojo has its own address, so a reload stays there.
  await page.reload();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByTestId('dojo').getByTestId('monk')).toHaveAttribute('data-gi', 'crimson');
  expect(JSON.stringify((await readSave(page)).best)).toBe(before);
  // The cursor color shows in the editor.
  await page.getByTestId('nav-select').click();
  await clickLevel(page, `level-${LEVELS[0]!.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  const color = () => page.locator('.cm-fat-cursor').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  const picked = await color();
  expect(await contrastOf(page.locator('.cm-fat-cursor'), 'backgroundColor')).toBeGreaterThan(7);
  await page.evaluate(() => delete document.documentElement.dataset.cursor);
  expect(await color()).not.toBe(picked);
});

test('a reward chosen at a higher rank falls back when the progress no longer reaches it', async ({ page }) => {
  await seed(page, { version: 4, records: [], best: {}, personalBest: {}, review: {}, growth: { dailies: [], reviews: [], uses: {} } }, {
    version: 1, textSize: 'm', language: 'en', terminal: false, look: { gi: 'gold', dojo: 'snow', cursor: 'ember' },
  });
  await page.goto('/profile');
  await expect(page.getByTestId('dojo').getByTestId('monk')).toHaveAttribute('data-gi', 'indigo');
  await expect(page.getByTestId('dojo').getByTestId('dojo-stage')).toHaveClass(/dojo-night/);
  expect(await page.evaluate(() => document.documentElement.dataset.cursor)).toBe('classic');
});

test('pure terminal mode hides all art and keeps rank and rewards', async ({ page }) => {
  await page.goto('/profile/settings');
  await page.getByTestId('terminal-mode').check();
  await page.getByTestId('profile-tab-growth').click();
  await expect(page.getByTestId('monk')).toHaveCount(0);
  await expect(page.getByTestId('dojo')).toContainText('Rank 1');
  await page.getByTestId('nav-select').click();
  await expect(page.getByTestId('monk')).toHaveCount(0);
  await expect(page.locator('svg.emblem:visible')).toHaveCount(0);
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('companion')).toHaveCount(0);
  await expect(page.locator('svg.emblem')).toHaveCount(0);
  await pressKeys(page, LEVELS[0]!.recommended.keys);
  await expect(page.getByTestId('xp-gain')).toHaveText('+25 XP');
  await expect(page.getByTestId('monk')).toHaveCount(0);
  await page.goto('/profile');
  await expect(page.getByTestId('dojo')).toContainText('25 / 50 XP');
  await expect(page.getByTestId('monk')).toHaveCount(0);
  // Badges and belts are art too; the text marks and belt names stay.
  await expect(page.locator('svg.badge:visible, svg.belt-art:visible')).toHaveCount(0);
  await expect(page.getByTestId('belt-path')).toContainText('white belt');
  await expect(page.locator('.ach-mark:visible').first()).toBeVisible();
});
