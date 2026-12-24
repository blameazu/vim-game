import { ACHIEVEMENTS } from '../src/core/achievements';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, clickLevel, pressKeys, readSave, settle } from './fixtures';
import { LEVELS } from '../src/levels';
import { kataSeeds, makeKata, type KataSetId } from '../src/levels/kata';
import { STORAGE_KEY } from '../src/core/storage';
import { simulate } from '../src/core/motions';
import type { MoveLevel } from '../src/core/types';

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
  await clickLevel(page, `level-${LEVELS[index]!.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[index]!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
}

test('a new player sees this week’s quests; finishing levels earns achievements and finishes a quest', async ({ page }) => {
  await at(page, TODAY);
  await page.goto('/');
  // The first visit is about what the game is: quests wait for the first finished level.
  await expect(page.getByTestId('intro')).toBeVisible();
  await expect(page.getByTestId('quests')).toHaveCount(0);

  await playLevel(page, 0);
  // Two at once share a line.
  await expect(page.getByTestId('achievement-new')).toHaveCount(1);
  await expect(page.getByTestId('achievement-new')).toContainText('Three stars');
  await expect(page.getByTestId('achievement-new').first()).toContainText('First steps');
  await expect(page.getByTestId('achievement-new').first().getByTestId('badge-first-level')).toHaveAttribute('data-earned', 'true');
  await page.getByRole('button', { name: /Levels/ }).click();
  await expect(page.getByTestId('quests')).toBeVisible();
  await expect(page.getByTestId('quest-levels')).toContainText('1/10');
  await expect(page.getByTestId('quest-stars')).toContainText('1/7');
  await expect(page.getByTestId('quest-under')).toContainText('1/5');

  for (const i of [1, 2, 3]) {
    await playLevel(page, i);
    await page.getByRole('button', { name: /Levels/ }).click();
  }
  await playLevel(page, 4);
  // Fifth level under par: the "under" quest (5 levels) is done, the others still wait for the week.
  await expect(page.getByTestId('quest-finished')).toContainText('Quest done');
  await expect(page.getByTestId('xp-gain')).toHaveText('+55 XP');
  await expect(page.getByTestId('achievement-new').filter({ hasText: 'Quest done' })).toHaveCount(1);
  await page.screenshot({ path: 'test-results/quest-result.png', fullPage: true });
  await page.getByRole('button', { name: /Levels/ }).click();
  await expect(page.getByTestId('quest-under')).toHaveAttribute('data-done', 'true');
  await expect(page.getByTestId('quest-under')).toContainText('+30 XP');
  await expect(page.getByTestId('quest-levels')).toContainText('5/10');

  const save = await readSave(page);
  expect(save.growth.week.id).toBe('2026-W50');
  expect(save.growth.quests).toEqual(['2026-W50|under']);
  expect(save.growth.achieved).toEqual(expect.arrayContaining(['first-level', 'three-stars', 'first-quest']));

  // The dojo shows the wall.
  await page.getByTestId('nav-profile').click();
  await expect(page.getByTestId('ach-first-level')).toHaveAttribute('data-earned', 'true');
  await expect(page.getByTestId('ach-editor')).toHaveAttribute('data-earned', 'false');
  await expect(page.getByTestId('achievements')).toContainText(`${save.growth.achieved.length} of ${ACHIEVEMENTS.length} earned`);
  // Each achievement has its pixel badge: earned ones in color, the rest as gray silhouettes.
  await expect(page.getByTestId('badge-first-level')).toHaveAttribute('data-earned', 'true');
  await expect(page.getByTestId('badge-editor')).toHaveAttribute('data-earned', 'false');
  await expect(page.getByTestId('achievements').locator('svg.badge')).toHaveCount(ACHIEVEMENTS.length);
  // The belt path: five levels earned the second belt, the rest are ahead.
  await expect(page.getByTestId('belt-white')).toHaveAttribute('data-state', 'reached');
  await expect(page.getByTestId('belt-yellow')).toHaveAttribute('data-state', 'current');
  await expect(page.getByTestId('belt-yellow')).toContainText('you are here');
  await expect(page.getByTestId('belt-black')).toContainText('from rank 15 · ahead');
  await page.getByTestId('belt-path').screenshot({ path: 'test-results/belt-path.png' });
  await page.getByTestId('achievements').screenshot({ path: 'test-results/badges.png' });
  await expect(page.getByTestId('xp-from').locator('div', { hasText: 'Weekly quests' })).toContainText('30');
  const axe = await (await settle(page), new AxeBuilder({ page })).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

test('quests stay the same all week and change on Monday; last week’s plays do not count', async ({ page }) => {
  await at(page, TODAY);
  await page.goto('/');
  await playLevel(page, 0);
  await page.getByRole('button', { name: /Levels/ }).click();
  await expect(page.getByTestId('quest-levels')).toContainText('1/10');
  await at(page, '2026-12-13');
  await page.reload();
  await expect(page.getByTestId('quest-levels')).toContainText('1/10');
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
  await page.getByTestId('quests-summary').click();
  await expect(page.getByTestId('quest-skill')).toContainText('Use f like the recommended path in 3 levels');
  await page.getByTestId('quest-practice').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  const id = await page.getByTestId('game').getAttribute('data-level');
  expect(LEVELS.find((l) => l.id === id)!.recommended.keys).toContain('f');
});

test('the result screen celebrates, but not with reduced motion', async ({ page }) => {
  await page.goto('/');
  await playLevel(page, 0);
  const anim = () => page.locator('.stars-large .star').first().evaluate((el) => getComputedStyle(el).animationName);
  expect(await anim()).toBe('star-stamp');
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

/** The three sets are folded until a round was played today. */
async function openKata(page: Page, set: string) {
  await page.getByTestId('kata-fold').locator('summary').click();
  await page.getByTestId(`kata-${set}`).click();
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
      await openKata(page, set);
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

// Every stored kata path, typed in the real editor: rounds chained with "Next kata", in small parts that run side by side.
const KATA_CHUNK = 10;
for (const set of ['lines', 'finds', 'jumps'] as const) {
  const all = kataSeeds(set);
  for (let c = 0; c * KATA_CHUNK < all.length; c++) {
    const seeds = all.slice(c * KATA_CHUNK, (c + 1) * KATA_CHUNK);
    test(`kata ${set} part ${c + 1}: every stored path finishes in the real editor with its key count`, async ({ page }) => {
      test.setTimeout(120_000);
      await at(page, TODAY);
      await seed_(page, allLevelsDone());
      await pickSeed(page, set, seeds[0]!);
      await page.goto('/');
      await openKata(page, set);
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
          const rest = all.filter((x) => x !== seeds[i]);
          await page.evaluate(([idx, total]) => {
            Math.random = () => (idx! + 0.5) / total!;
          }, [rest.indexOf(s), rest.length]);
          await page.getByTestId('next').click();
        }
      }
    });
  }
}

test('kata: next round is a different one; after 3 rounds a day there is no more XP', async ({ page }) => {
  await at(page, TODAY);
  await seed_(page, allLevelsDone({ kata: { [TODAY]: 3 } }));
  await pickSeed(page, 'lines', 1);
  await page.goto('/');
  await expect(page.getByTestId('kata-today')).toContainText('3/3 today');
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

test('a kata round in progress survives the app re-rendering (the 30-second clock tick)', async ({ page }) => {
  await page.clock.install({ time: new Date(`${TODAY}T12:00:00Z`) });
  await seed_(page, allLevelsDone());
  await pickSeed(page, 'lines', 1);
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await openKata(page, 'lines');
  await expect(page.locator('.cm-content')).toBeFocused();
  const keys = makeKata('lines', 1).level.recommended.keys;
  await pressKeys(page, keys.slice(0, 2));
  await expect(page.getByTestId('key-count')).toHaveText('2');
  await page.clock.runFor(65_000);
  // Still the same attempt, nothing saved as given up, no render loop.
  await expect(page.getByTestId('key-count')).toHaveText('2');
  expect((await readSave(page)).records).toHaveLength(0);
  expect(errors.filter((e) => e.includes('Maximum update depth'))).toEqual([]);
  await pressKeys(page, keys.slice(2));
  await expect(page.getByTestId('result')).toBeVisible();
});

test('kata sets open with their chapters', async ({ page }) => {
  const best: Record<string, unknown> = {};
  for (const l of LEVELS.slice(0, LEVELS.findIndex((l) => l.id === 'move-mix') + 1)) best[l.id] = { levelVersion: l.version, stars: 1, keys: 99 };
  await seed_(page, { version: 4, records: [], best, personalBest: {}, review: {}, growth: {} });
  await page.goto('/');
  await expect(page.getByTestId('kata-lines')).toBeHidden();
  await page.getByTestId('kata-fold').locator('summary').click();
  await expect(page.getByTestId('kata-lines')).toBeEnabled();
  await expect(page.getByTestId('kata-finds')).toHaveCount(0);
  await expect(page.getByTestId('kata-jumps')).toHaveCount(0);
  await expect(page.getByTestId('kata-next')).toHaveText('Finish "Precise jumps" to open: Kata: Precise jumps');
});

// The ghost: the best finish, shown at the same key count when replaying a level.
test('the ghost is off by default, follows the best finish when on, and stays on after a reload', async ({ page }) => {
  const level = LEVELS.find((l): l is MoveLevel => l.kind === 'move' && l.recommended.keys.length >= 3)!;
  const idx = LEVELS.indexOf(level);
  const keys = level.recommended.keys;
  const frames = simulate(level.text, level.start, keys);
  const best: Record<string, unknown> = {};
  for (const l of LEVELS.slice(0, idx + 1)) best[l.id] = { levelVersion: l.version, stars: 3, keys: l.recommended.keys.length };
  const record = {
    levelId: level.id,
    levelVersion: level.version,
    startedAt: '2026-12-01T10:00:00.000Z',
    keys: keys.map((key, t) => ({ key, t })),
    totalKeys: keys.length,
    stars: 3,
    completed: true,
    hintsUsed: 0,
  };
  await seed_(page, { version: 4, records: [record], best, personalBest: {}, review: {}, growth: {} });
  await page.goto('/');
  await clickLevel(page, `level-${level.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  const toggle = page.getByTestId('ghost-toggle');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('ghost')).toHaveCount(0);

  /** Line and column of the ghost in the editor. */
  const ghostPos = () =>
    page.evaluate(() => {
      const view = (window as unknown as { __gameView: import('@codemirror/view').EditorView }).__gameView;
      const el = document.querySelector('[data-testid="ghost"]')!;
      const at = view.posAtDOM(el);
      const line = view.state.doc.lineAt(at);
      return { line: line.number - 1, ch: at - line.from };
    });

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  // The toggle keeps the editor focused, so the player can keep typing.
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('ghost-keys')).toContainText(`${keys.length} keys`);
  expect(await ghostPos()).toEqual(level.start);
  await pressKeys(page, [keys[0]!]);
  await expect.poll(ghostPos).toEqual(frames[1]!.cursor);
  await pressKeys(page, [keys[1]!]);
  await expect.poll(ghostPos).toEqual(frames[2]!.cursor);

  // The choice is a setting: still on after a reload and a restart.
  await page.reload();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('ghost-toggle')).toHaveAttribute('aria-pressed', 'true');
  expect(await ghostPos()).toEqual(level.start);
  await page.getByTestId('ghost-toggle').click();
  await expect(page.getByTestId('ghost')).toHaveCount(0);

  // A level never finished has no ghost to show.
  await page.getByRole('button', { name: /Levels/ }).click();
  await clickLevel(page, `level-${LEVELS[idx + 1]!.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('ghost-toggle')).toHaveCount(0);
});

test('home marks one row to do first, and the quests fold into one line', async ({ page }) => {
  await at(page, TODAY);
  const best: Record<string, unknown> = {};
  for (const l of LEVELS) best[l.id] = { levelVersion: l.version, stars: 3, keys: 1 };
  await seed_(page, { version: 3, records: [], best, personalBest: {}, review: {} });
  await page.goto('/');
  // Nothing to review: today's first daily is suggested, and only one row is.
  await expect(page.getByTestId('suggested')).toHaveCount(1);
  await expect(page.getByTestId('daily-beginner')).toContainText('first');
  await expect(page.getByTestId('quests-summary')).toContainText('0/3 done');
  await expect(page.getByTestId('quest-levels')).toBeHidden();
  await page.getByTestId('quests-summary').click();
  await expect(page.getByTestId('quest-levels')).toBeVisible();
  await page.screenshot({ path: 'test-results/home-suggested.png', fullPage: true });
});
