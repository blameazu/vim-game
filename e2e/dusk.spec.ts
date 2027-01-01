import type { Page } from '@playwright/test';
import { test, expect, openHarness, pressKeys, problemWith, unlockLevels } from './fixtures';
import { STORAGE_KEY as ENDLESS_KEY, emptyEndless } from '../src/core/endless';
import { EDIT_LADDER, LADDER } from '../src/core/endlessData';
import { LEVELS } from '../src/levels';
import { rng } from '../src/levels/kata';
import { knownOf, type Road } from '../src/core/dusk';
import { levelFor, nextTarget } from '../src/ui/dusk/round';

// Stage 154: a run before dark.

const page1 = (page: Page) => page.getByTestId('dusk');
const light = async (page: Page) => Number(/\d+/.exec(await page.getByTestId('dusk-light').innerText())![0]);

/** Presses the suggested keys of the target in front of the player, after `extra` keys that lead nowhere. */
async function playOne(page: Page, extra: string[] = []) {
  const main = page1(page);
  const id = await main.getAttribute('data-round');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, [...extra, ...(await main.getAttribute('data-best'))!.split(' ')]);
  await expect.poll(async () => (await main.getAttribute('data-round')) !== id).toBe(true);
}

async function start(page: Page, way = 0) {
  await expect(page.getByTestId(`dusk-way-0`)).toBeFocused();
  if (way) await page.keyboard.press('l');
  await expect(page.getByTestId(`dusk-way-${way}`)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page1(page)).toHaveAttribute('data-phase', 'road');
}

test('a run: a road, a camp, the night, and again', async ({ page }) => {
  await page.clock.install();
  await unlockLevels(page, 60);
  await page.goto('/before-dark');
  await start(page, 1);
  await expect(page.getByTestId('dusk-steps')).toHaveText('0 steps');
  for (let i = 0; i < 5; i++) await playOne(page);
  // The camp: nothing runs, and keys typed on do not choose a road.
  await expect(page1(page)).toHaveAttribute('data-phase', 'camp');
  // So quick that the sun is still high: a shortcut.
  await expect(page.getByTestId('dusk-steps')).toHaveText('10 steps');
  await expect(page.getByTestId('dusk-shortcut')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page1(page)).toHaveAttribute('data-phase', 'camp');
  const before = await light(page);
  await page.clock.runFor(60_000);
  expect(await light(page)).toBe(before);
  await start(page);
  // The sun waits for the first key.
  const there = await light(page);
  await page.clock.runFor(5000);
  expect(await light(page)).toBe(there);
  await playOne(page);
  await expect(page.getByTestId('dusk-steps')).toHaveText('11 steps');
  await page.clock.runFor(50_000);
  await expect(page.getByTestId('dusk-over')).toContainText('dark after 11 steps');
  await expect(page.getByTestId('dusk-last')).toBeVisible();
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), ENDLESS_KEY);
  expect(saved.dusk).toMatchObject({ best: 11, runs: 1 });
  // The same rounds as in endless practice: they count there too.
  expect(saved.totalRounds).toBe(6);
  await expect(page.getByTestId('dusk-again')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page1(page)).toHaveAttribute('data-phase', 'camp');
  await expect(page.getByTestId('dusk-steps')).toHaveText('0 steps');
  await expect(page.getByTestId('dusk-best')).toHaveText('farthest 11');
  // Left at once: no run.
  await page.goto('/');
  await expect(page.getByTestId('dusk-open')).toContainText('Farthest: 11 steps');
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).dusk.runs, ENDLESS_KEY)).toBe(1);
});

test('a slow road has no shortcut, and the camp says what cost keys', async ({ page }) => {
  await page.clock.install();
  await unlockLevels(page, 20);
  await page.goto('/before-dark');
  // The road with moves: two keys that lead nowhere are two keys too many.
  await start(page, (await page.getByTestId('dusk-way-0').innerText()).includes('Move') ? 0 : 1);
  await playOne(page);
  for (let i = 0; i < 4; i++) {
    await page.clock.runFor(6000);
    await playOne(page, ['l', 'h']);
  }
  await expect(page.getByTestId('dusk-steps')).toHaveText('5 steps');
  await expect(page.getByTestId('dusk-shortcut')).toHaveCount(0);
  await expect(page.getByTestId('dusk-coach')).toContainText('fewer');
});

test('away from the text the sun waits, and the text is covered', async ({ page }) => {
  await page.clock.install();
  await unlockLevels(page, 20);
  await page.goto('/before-dark');
  await start(page);
  await playOne(page);
  await page.getByTestId('dusk-skip').focus();
  await expect(page.getByTestId('dusk-paused')).toBeVisible();
  const before = await light(page);
  await page.clock.runFor(60_000);
  expect(await light(page)).toBe(before);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dusk-paused')).toHaveCount(0);
  await page.clock.runFor(3000);
  expect(await light(page)).toBeLessThan(before);
  // Another window in front: the same.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.getByTestId('dusk-paused')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByTestId('dusk-paused')).toHaveCount(0);
});

test('another target costs light and is no step; a key the road does not have is refused and not counted', async ({ page }) => {
  await page.clock.install();
  await unlockLevels(page, 20);
  await page.goto('/before-dark');
  await start(page);
  const before = await light(page);
  const id = await page1(page).getAttribute('data-round');
  await page.keyboard.press('F2');
  await expect(page1(page)).not.toHaveAttribute('data-round', id!);
  expect(await light(page)).toBe(before - 2);
  await expect(page.getByTestId('dusk-steps')).toHaveText('0 steps');
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.keyboard.press('Q');
  await expect(page.getByTestId('dusk-keys')).toHaveText('0');
  await expect(page.getByTestId('dusk-feedback')).toContainText('ⓘ');
});

test('home shows the way there once there are roads to choose from', async ({ page }) => {
  await unlockLevels(page, 3);
  await page.goto('/');
  await expect(page.getByTestId('endless-open')).toBeVisible();
  await expect(page.getByTestId('dusk-open')).toHaveCount(0);
});

test('every move and edit can be walked with its suggested keys, and with no others', async ({ page }) => {
  const data = emptyEndless();
  const known = knownOf(data, new Set(LEVELS.flatMap((l) => l.allowed)));
  const random = rng(77);
  await openHarness(page);
  for (const c of [...LADDER, ...EDIT_LADDER])
    for (const n of [0, 6]) {
      const road: Road = { id: c, kind: known.moves.includes(c) ? 'move' : 'edit', commands: [c], gift: 0 };
      const r = nextTarget(null, { data, known, road, n, today: '2027-01-01', random, seen: new Set() });
      expect(await problemWith(page, levelFor(r, 1, known, 'x'), r.best), `${c}: ${r.best.join('')} on ${JSON.stringify(r)}`).toBeNull();
    }
});
