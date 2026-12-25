import { test, expect, openHarness, pressKeys, problemWith, unlockLevels } from './fixtures';
import { gateAccepts } from '../src/core/verify';
import { rng } from '../src/levels/kata';
import { levelOf, TEXTS } from '../src/ui/endless/nextRound';
import { EDIT_LADDER, LADDER, STORAGE_KEY as ENDLESS_KEY, emptyEndless, type Round } from '../src/core/endless';
import { makeChoiceRound } from '../src/core/endlessChoice';
import { parseKeys } from '../src/core/keys';

// Stage 141: rounds that name no command, where the player chooses the way.

test('every way of a choice round fixes the text in the real editor, with the keys it claims', async ({ page }) => {
  test.setTimeout(120_000);
  await openHarness(page);
  const random = rng(141);
  const data = { ...emptyEndless(), open: LADDER.length, editOpen: EDIT_LADDER.length };
  const problems: string[] = [];
  let ways = 0;
  for (let i = 0; i < 40; i++) {
    const r = makeChoiceRound(TEXTS, [...EDIT_LADDER], [...LADDER], random)!;
    for (const w of r.ways) {
      const round: Round = { text: r.text, start: r.start, goal: r.at, target: r.target, best: w.keys, uses: [], focus: r.skill, choice: { ways: r.ways } };
      const level = levelOf({ round, onText: 0, long: false, textIndex: 0, id: i, shownAt: 0 }, data, null, false);
      const problem = gateAccepts(level, w.keys) ?? (await problemWith(page, level, w.keys));
      if (problem) problems.push(`${w.skill}: ${w.keys.join('')} in ${JSON.stringify(r.text)} ${problem}`);
      ways++;
    }
  }
  expect(problems).toEqual([]);
  expect(ways).toBeGreaterThan(80);
});

test('a player who knows the edits sometimes gets a round that names no command, and hears the shorter way', async ({ page }) => {
  const { LEVELS } = await import('../src/levels');
  await unlockLevels(page, LEVELS.length);
  const full = Array.from({ length: 12 }, () => ({ e: 1, t: 300 }));
  // Asked often enough to count as settled however slow a busy test machine types.
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded-endless')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded-endless', '1');
      }
    },
    [ENDLESS_KEY, JSON.stringify({ ...emptyEndless(), open: LADDER.length, editOpen: EDIT_LADDER.length, totalRounds: 500, skills: Object.fromEntries([...LADDER, ...EDIT_LADDER].map((c) => [c, full])), asked: Object.fromEntries(EDIT_LADDER.map((c) => [c, 40])) })],
  );
  await page.goto('/endless');
  await page.getByTestId('endless-track-edit').click();
  await expect(page.getByTestId('endless-target')).toBeVisible();
  const main = page.getByTestId('endless');
  const focus = page.getByTestId('endless-focus');
  let seen = 0;
  // About one edit round in seven: 40 rounds miss it about once in 700 runs.
  for (let i = 0; i < 40 && seen < 2; i++) {
    if (await page.getByTestId('endless-set-end').isVisible()) {
      await expect(page.getByTestId('endless-again')).toBeFocused();
      await page.keyboard.press('Enter');
    }
    await expect(page.locator('.cm-content')).toBeFocused();
    const id = await main.getAttribute('data-round');
    const best = parseKeys((await main.getAttribute('data-best'))!.replace(/ /g, ''));
    const choice = (await focus.getAttribute('data-choice')) !== null;
    if (choice) {
      seen++;
      await expect(focus).toContainText('no command named');
      await expect(focus.locator('kbd')).toHaveCount(0);
    }
    // The first one is played the long way round: two keys too many.
    const extra = choice && seen === 1 ? ['<Esc>', '<Esc>'] : [];
    await pressKeys(page, [...extra, ...best]);
    await expect(main).not.toHaveAttribute('data-round', id!);
    if (choice) await expect(page.getByTestId('endless-feedback')).toContainText(seen === 1 ? 'Fewest we found' : 'as few as any way we found');
  }
  expect(seen).toBeGreaterThanOrEqual(1);
});
