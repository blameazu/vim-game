import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, pressKeys, readSave, settle } from './fixtures';
import { LEVELS } from '../src/levels';
import { kataSeeds, makeKata, type KataSetId } from '../src/levels/kata';
import { STORAGE_KEY } from '../src/core/storage';

const TODAY = '2026-12-08'; // a Tuesday, ISO week 2026-W50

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
  await seed_(page, { version: 3, records: [missed], best, personalBest: {}, review: {} });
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

/** Make the next kata button pick this pool seed (pool seeds are 1..N, picked with Math.random). */
async function pickSeed(page: Page, set: KataSetId, seed: number) {
  const n = kataSeeds(set).length;
  await page.addInitScript(([s, total]) => {
    Math.random = () => (s! - 0.5) / total!;
  }, [seed, n]);
}

function allLevelsDone(extra: Record<string, unknown> = {}) {
  const best: Record<string, unknown> = {};
  for (const l of LEVELS) best[l.id] = { levelVersion: l.version, stars: 1, keys: 99 };
  return { version: 4, records: [], best, personalBest: {}, review: {}, growth: extra };
}

// Kata: the stored proven shortest paths typed live in the real editor, a few seeds per set.
for (const [set, seeds] of [['lines', [1, 2, 3]], ['finds', [1, 2]], ['jumps', [1, 2]]] as const) {
  for (const seed of seeds) {
    test(`kata ${set} ${seed}: the proven shortest path works in the real editor`, async ({ page }) => {
      await at(page, TODAY);
      const { level } = makeKata(set, seed);
      await seed_(page, allLevelsDone());
      await pickSeed(page, set, seed);
      await page.goto('/');
      await page.getByTestId(`kata-${set}`).click();
      await expect(page.getByTestId('game')).toHaveAttribute('data-level', level.id);
      await expect(page.locator('.cm-content')).toBeFocused();
      const keys = level.recommended.keys;
      for (let i = 0; i < keys.length - 1; i++) {
        await pressKeys(page, [keys[i]!]);
        await expect(page.getByTestId('key-count')).toHaveText(String(i + 1));
        await expect(page.getByTestId('hint')).not.toContainText('not used');
      }
      await expect(page.getByTestId('result')).toHaveCount(0);
      await pressKeys(page, [keys.at(-1)!]);
      await expect(page.getByTestId('result')).toBeVisible();
      await expect(page.getByTestId('result-keys')).toHaveText(`${keys.length} keys`);
      await expect(page.getByTestId('xp-gain')).toContainText('+10 XP');
      const save = await readSave(page);
      expect(save.records.at(-1)).toMatchObject({ levelId: level.id, totalKeys: keys.length, stars: 3, mode: { kind: 'kata', set } });
      // Kata rounds keep no best result.
      expect(save.best[level.id]).toBeUndefined();
    });
  }
}

// Every stored kata path, typed in the real editor: rounds chained with "Next kata".
for (const set of ['lines', 'finds', 'jumps'] as const) {
  test(`kata ${set}: every stored path finishes in the real editor with its key count`, async ({ page }) => {
    test.setTimeout(240_000);
    await at(page, TODAY);
    const seeds = kataSeeds(set);
    await seed_(page, allLevelsDone());
    await pickSeed(page, set, seeds[0]!);
    await page.goto('/');
    await page.getByTestId(`kata-${set}`).click();
    for (let i = 0; i < seeds.length; i++) {
      const { level } = makeKata(set, seeds[i]!);
      await expect(page.getByTestId('game')).toHaveAttribute('data-level', level.id);
      await expect(page.locator('.cm-content')).toBeFocused();
      await pressKeys(page, level.recommended.keys);
      await expect(page.getByTestId('result')).toBeVisible();
      await expect(page.getByTestId('result-keys')).toHaveText(`${level.recommended.keys.length} keys`);
      if (i + 1 < seeds.length) {
        const s = seeds[i + 1]!;
        // newKataSeed drops the last seed from the list before picking.
        const rest = seeds.filter((x) => x !== seeds[i]);
        await page.evaluate(([idx, total]) => {
          Math.random = () => (idx! + 0.5) / total!;
        }, [rest.indexOf(s), rest.length]);
        await page.getByTestId('next').click();
      }
    }
  });
}

test('kata: next round is a different one; after 3 rounds a day there is no more XP', async ({ page }) => {
  await at(page, TODAY);
  await seed_(page, allLevelsDone({ kata: { [TODAY]: 3 } }));
  await pickSeed(page, 'lines', 1);
  await page.goto('/');
  await expect(page.getByTestId('kata-today')).toContainText('3 of 3');
  await expect(page.getByTestId('kata-finds')).toBeEnabled();
  await page.getByTestId('kata-lines').click();
  const { level } = makeKata('lines', 1);
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', level.id);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, level.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('xp-gain')).toHaveCount(0);
  await expect(page.getByTestId('next')).toHaveText(/Next kata/);
  await page.getByTestId('next').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  const next = await page.getByTestId('game').getAttribute('data-level');
  expect(next).toMatch(/^kata-lines-\d+$/);
  expect(next).not.toBe(level.id);
});

test('kata sets open with their chapters', async ({ page }) => {
  const best: Record<string, unknown> = {};
  for (const l of LEVELS.slice(0, LEVELS.findIndex((l) => l.id === 'move-mix') + 1)) best[l.id] = { levelVersion: l.version, stars: 1, keys: 99 };
  await seed_(page, { version: 4, records: [], best, personalBest: {}, review: {}, growth: {} });
  await page.goto('/');
  await expect(page.getByTestId('kata-lines')).toBeEnabled();
  await expect(page.getByTestId('kata-finds')).toBeDisabled();
  await expect(page.getByTestId('kata-jumps')).toBeDisabled();
});
