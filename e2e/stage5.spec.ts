import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, pressKeys, readSave, settle } from './fixtures';
import { LEVELS } from '../src/levels';
import { STORAGE_KEY } from '../src/core/storage';

const TODAY = '2026-12-08'; // a Tuesday, ISO week 2026-W50

async function at(page: Page, date: string) {
  await page.clock.setFixedTime(new Date(`${date}T12:00:00Z`));
}

async function seed(page: Page, save: unknown) {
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

async function playLevel(page: Page, index: number) {
  await page.getByTestId(`level-${LEVELS[index]!.id}`).click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[index]!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
}

test('a new player sees this week’s quests; finishing levels earns achievements and finishes a quest', async ({ page }) => {
  await at(page, TODAY);
  await page.goto('/');
  await expect(page.getByTestId('quests')).toBeVisible();
  await expect(page.getByTestId('quest-levels')).toContainText('0/5');
  await expect(page.getByTestId('quest-stars')).toContainText('0/3');
  await expect(page.getByTestId('quest-under')).toContainText('0/2');

  await playLevel(page, 0);
  await expect(page.getByTestId('achievement-new')).toHaveCount(2);
  await expect(page.getByTestId('achievement-new').first()).toContainText('First steps');
  await page.getByRole('button', { name: /Levels/ }).click();

  await playLevel(page, 1);
  // Second level under par: the "under" quest (2 levels) is done.
  await expect(page.getByTestId('quest-finished')).toContainText('Quest done');
  await expect(page.getByTestId('xp-gain')).toHaveText('+55 XP');
  await expect(page.getByTestId('achievement-new')).toContainText('Quest done');
  await page.screenshot({ path: 'test-results/quest-result.png', fullPage: true });
  await page.getByRole('button', { name: /Levels/ }).click();
  await expect(page.getByTestId('quest-under')).toHaveAttribute('data-done', 'true');
  await expect(page.getByTestId('quest-under')).toContainText('done, +30 XP');
  await expect(page.getByTestId('quest-levels')).toContainText('2/5');

  const save = await readSave(page);
  expect(save.growth.week.id).toBe('2026-W50');
  expect(save.growth.quests).toEqual(['2026-W50|under']);
  expect(save.growth.achieved).toEqual(['first-level', 'three-stars', 'first-quest']);

  // The dojo shows the wall.
  await page.getByTestId('open-dojo').click();
  await expect(page.getByTestId('ach-first-level')).toHaveAttribute('data-earned', 'true');
  await expect(page.getByTestId('ach-editor')).toHaveAttribute('data-earned', 'false');
  await expect(page.getByTestId('achievements')).toContainText('3 of 24 earned');
  await expect(page.getByTestId('xp-from')).toContainText('Weekly quests: 30 XP');
  const axe = await (await settle(page), new AxeBuilder({ page })).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

test('quests stay the same all week and change on Monday; last week’s plays do not count', async ({ page }) => {
  await at(page, TODAY);
  await page.goto('/');
  await playLevel(page, 0);
  await page.getByRole('button', { name: /Levels/ }).click();
  await expect(page.getByTestId('quest-levels')).toContainText('1/5');
  await at(page, '2026-12-13');
  await page.reload();
  await expect(page.getByTestId('quest-levels')).toContainText('1/5');
  await at(page, '2026-12-14');
  await page.reload();
  await expect(page.getByTestId('quest-levels')).toContainText('0/5');
  expect((await readSave(page)).growth.week.id).toBe('2026-W51');
});

test('a skill quest names the command and opens a level to practice it', async ({ page }) => {
  await at(page, TODAY);
  const best: Record<string, unknown> = {};
  for (const l of LEVELS.slice(0, 19)) best[l.id] = { levelVersion: l.version, stars: 3, keys: 1 };
  const f = LEVELS.find((l) => l.id === 'find-f')!;
  const missed = { levelId: f.id, levelVersion: f.version, startedAt: '2026-12-01T10:00:00.000Z', keys: [...'llllllllllllllll'].map((key, t) => ({ key, t })), totalKeys: 16, stars: 1, completed: true, hintsUsed: 0 };
  await seed(page, { version: 3, records: [missed], best, personalBest: {}, review: {} });
  await page.goto('/');
  await expect(page.getByTestId('quest-skill')).toContainText('Use f well in 3 different levels');
  await page.getByTestId('quest-practice').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  const id = await page.getByTestId('game').getAttribute('data-level');
  expect(LEVELS.find((l) => l.id === id)!.recommended.keys).toContain('f');
});

test('the result screen celebrates, but not with reduced motion', async ({ page }) => {
  await page.goto('/');
  await playLevel(page, 0);
  const anim = () => page.locator('.stars-large .star').first().evaluate((el) => getComputedStyle(el).animationName);
  expect(await anim()).toBe('star-pop');
  await expect(page.getByTestId('growth-note').locator('.monk-cheer')).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await anim()).toBe('none');
  expect(await page.getByTestId('achievement-new').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
});
