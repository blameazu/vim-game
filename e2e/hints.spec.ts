import { appendFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { clickLevel, expect, openHarness, openLevel, pressKeys, problemWith, skipFinishPause, test, unlockLevels } from './fixtures';
import { LEVELS, TASKS } from '../src/levels';
import { FRESH } from '../src/levels/fresh';
import { freshOf } from '../src/core/fresh';
import { parseKeys } from '../src/core/keys';
import { gateAccepts } from '../src/core/verify';
import type { WayOn } from '../src/core/wayOn';
import type { Key, Level } from '../src/core/types';

/*
 * The last hint, wherever the player is: at the start, part of the way, and after a mistake. Pressing exactly
 * what it shows has to finish the level. Every level and real task is checked in the game's editor alone, a few
 * also live; HINTS_ALL=1 takes them all live.
 */
const ALL = process.env.HINTS_ALL === '1';
/** Every way it pressed, for `scripts/compare-vim.ts hints`. */
const LOG = 'test-results-hints.jsonl';
const every = [...LEVELS, ...TASKS, ...FRESH];
const chosen = every.filter((_, i) => ALL || i % 44 === 25);

const hints = async (page: Page, n = 3) => {
  for (let i = 0; i < n; i++) await page.keyboard.press('F4');
  await expect(page.getByTestId('way-on')).toBeVisible();
};
const shown = (page: Page) => page.getByTestId('way-on-keys').locator('li').allTextContents();

/** Press what the last hint says until the level is done; says how it went. */
async function follow(page: Page, level: Level): Promise<'on' | 'restart'> {
  const restart = (await page.getByTestId('way-on').textContent())!.startsWith('Press F2');
  if (restart) {
    await page.keyboard.press('F2');
    await expect(page.getByTestId('key-count')).toHaveText('0');
    await expect(page.locator('.cm-content')).toBeFocused();
    await expect(page.getByTestId('way-on')).toContainText('from here');
  }
  // What the game took: a refused key never reached Vim.
  const taken = await page.getByTestId('key-log').locator('li').allTextContents().catch(() => []);
  const keys = await shown(page);
  await pressKeys(page, keys);
  if (ALL) appendFileSync(LOG, JSON.stringify({ id: level.id, keys: [...taken, ...keys] }) + '\n');
  await expect(page.getByTestId('result'), `${level.id} finishes`).toBeVisible();
  return restart ? 'restart' : 'on';
}

/** The start, places on the recommended path, and a wrong command or two. */
function starts(level: Level): [string, Key[]][] {
  const path = level.recommended.keys;
  const cuts = [...new Set([0, 1, path.length >> 1, Math.floor(path.length * 0.75), path.length - 1])].filter((n) => n < path.length);
  const wrong = ['x', 'dd', 'w', 'l', 'j'].filter((w) => level.allowed.includes(w));
  const tries: [string, Key[]][] = cuts.map((n) => [`after ${n} keys`, path.slice(0, n)]);
  // After Ctrl-r the next key names a register, not a command.
  const places = [...new Set([0, path.length >> 1])].filter((n) => path[n - 1] !== '<C-r>');
  for (const w of wrong.slice(0, 2)) for (const n of places) tries.push([`${w} after ${n} keys`, [...path.slice(0, n), ...parseKeys(w)]]);
  return tries;
}

const PART = 40;
for (let c = 0; c < every.length; c += PART) {
  const part = every.slice(c, c + PART);
  test(`last hints of ${part[0]!.id} to ${part.at(-1)!.id}: what they say finishes the level`, async ({ page }) => {
    await openHarness(page);
    for (const level of part) {
      const from = starts(level);
      const ways = await page.evaluate(([l, k]) => (window as unknown as { lastHints: (l: unknown, k: unknown) => WayOn[] }).lastHints(l, k), [level, from.map(([, keys]) => keys)] as const);
      for (const [i, [name, played]] of from.entries()) {
        const { restart, keys } = ways[i]!;
        // A wrong key can finish a level or be refused; both are fine here, and played live.
        if (gateAccepts(level, played) || (played.length > 0 && !(await problemWith(page, level, played)))) continue;
        const whole = restart ? keys : [...played, ...keys];
        expect.soft(gateAccepts(level, whole), `${level.id} ${name}: ${whole.join('')}`).toBeNull();
        expect.soft(await problemWith(page, level, whole), `${level.id} ${name}: ${whole.join('')}`).toBeNull();
      }
    }
  });
}

for (const level of chosen)
  test(`last hint: ${level.id}`, async ({ page }) => {
    test.setTimeout(240_000);
    await skipFinishPause(page);
    await unlockLevels(page, LEVELS.length);
    const tries = starts(level);
    const went: string[] = [];
    const teaching = freshOf(level.id);
    if (teaching) await page.goto(`/levels/${level.id}?review=${encodeURIComponent(LEVELS.find((l) => l.id === teaching)!.newCommands[0]!.keys)}&memory=1`);
    else {
      await page.goto('/');
      await clickLevel(page, `level-${level.id}`);
    }
    for (const [name, keys] of tries) {
      await expect(page.locator('.cm-content')).toBeFocused();
      await pressKeys(page, keys);
      // A wrong key can finish a level or be refused; both are fine here.
      if (await page.getByTestId('result').isVisible()) {
        await page.getByTestId('retry').click();
        continue;
      }
      await test.step(name, async () => {
        await hints(page);
        went.push(`${name}: ${await follow(page, level)}`);
      });
      await page.getByTestId('retry').click();
    }
    console.log(`${level.id} | ${went.join(', ')}`);
  });

test('the open editor keeps its search, copies and typing when the last hint is worked out', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'cgn-dot');
  await pressKeys(page, parseKeys('*cgnentry<Esc>'));
  await hints(page);
  expect(await shown(page)).toEqual(['.', '.']);
  await pressKeys(page, ['.', '.']);
  await expect(page.getByTestId('result')).toBeVisible();
});

test('F4 again works it out from the new place', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'cgn-dot');
  await hints(page);
  expect((await shown(page)).join('')).toBe('*cgnentry<Esc>..');
  await pressKeys(page, ['*', 'j']);
  await page.keyboard.press('F4');
  await expect(page.getByTestId('way-on-keys').locator('li').first()).not.toHaveText('*');
  await follow(page, LEVELS.find((l) => l.id === 'cgn-dot')!);
  await expect(page.getByTestId('result')).toContainText('at most 2 stars');
});

test('a longer way: the result says when to use the command that was missed', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'cgn-dot');
  await pressKeys(page, parseKeys('ciwentry<Esc>/item<CR>ciwentry<Esc>/item<CR>ciwentry<Esc>'));
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('coach-next')).toContainText('Next time: use gn when the same word needs the same change');
});

test('on a small screen the hint and the text it is about are both in view', async ({ page }) => {
  await page.setViewportSize({ width: 1187, height: 620 });
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'cgn-dot');
  await hints(page);
  const bar = (await page.locator('.dock').boundingBox())!;
  const lines = (await page.locator('.cm-content').boundingBox())!;
  expect(lines.y + lines.height).toBeLessThanOrEqual(bar.y + 1);
  await expect(page.getByTestId('way-on')).toBeInViewport({ ratio: 1 });
});
