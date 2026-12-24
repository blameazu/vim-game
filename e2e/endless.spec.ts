import { test, expect, openHarness, pressKeys, problemWith, unlockLevels } from './fixtures';
import { gateAccepts } from '../src/core/verify';
import { rng } from '../src/levels/kata';
import { levelOf, nextRound } from '../src/ui/endless/nextRound';
import { LADDER, SET_ROUNDS, STORAGE_KEY as ENDLESS_KEY, emptyEndless } from '../src/core/endless';
import { parseKeys } from '../src/core/keys';
import { EDIT_LADDER, EDIT_START } from '../src/core/endlessEdit';

const ROUNDS = Number(process.env.ENDLESS_ROUNDS ?? 10);
const EDIT_ROUNDS = Number(process.env.ENDLESS_EDIT_ROUNDS ?? 10);

async function seedEndless(page: import('@playwright/test').Page, open: number) {
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded-endless')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded-endless', '1');
      }
    },
    [ENDLESS_KEY, JSON.stringify({ ...emptyEndless(), open })],
  );
}

// The rounds themselves, many for every move and edit, in the game's editor. The tests after this one play a few
// of each live, on the endless screen: more with ENDLESS_ROUNDS, NEW_ROUNDS and the others.
test('for every move and edit, the path a round calls the shortest finishes it in the real editor', async ({ page }) => {
  test.setTimeout(120_000);
  await openHarness(page);
  const random = rng(106);
  const wishes = { random, today: '2026-12-24', daily: null, drill: null, practice: null, difficulty: 1, data: { ...emptyEndless(), open: LADDER.length, editOpen: EDIT_LADDER.length } };
  const problems: string[] = [];
  for (const [track, skills] of [['move', LADDER], ['edit', EDIT_LADDER]] as const)
    for (const pinned of skills) {
      // A half screen needs the window of the endless screen: played live below.
      if (/^<C-[du]>$/.test(pinned)) continue;
      for (let i = 0; i < 8; i++) {
        const playing = nextRound(null, { ...wishes, track, pinned, skip: true });
        const level = levelOf(playing, wishes.data, null, false);
        const problem = gateAccepts(level, level.best.keys) ?? (await problemWith(page, level, level.best.keys));
        if (problem) problems.push(`${pinned}: ${level.best.keys.join('')} from ${level.start.line},${level.start.ch} in ${JSON.stringify(level.text)} ${problem}`);
      }
    }
  expect(problems).toEqual([]);
});

/** Type the round's shortest path and wait for the next round (after `wait` ms of looking first, on the page's own clock). */
async function playRound(page: import('@playwright/test').Page, wait = 0): Promise<string[]> {
  const main = page.getByTestId('endless');
  // A set ended: go on to the next one.
  if (await page.getByTestId('endless-set-end').isVisible()) {
    await expect(page.getByTestId('endless-again')).toBeFocused();
    await page.keyboard.press('Enter');
  }
  const id = await main.getAttribute('data-round');
  const best = parseKeys((await main.getAttribute('data-best'))!.replace(/ /g, ''));
  await expect(page.locator('.cm-content')).toBeFocused();
  if (wait) await page.clock.fastForward(wait);
  await pressKeys(page, best);
  try {
    await expect(main).not.toHaveAttribute('data-round', id!);
  } catch (e) {
    // Say which round did not finish.
    const lines = await page.locator('.cm-line').allTextContents();
    throw new Error(`round not finished: ${best.join(' ')} from ${await main.getAttribute('data-start')}\n${lines.join('\n')}\n${e}`);
  }
  return best;
}

test('endless opens from home; shortest paths land in the real editor round after round', async ({ page }) => {
  await unlockLevels(page, 1);
  await seedEndless(page, LADDER.length);
  await page.goto('/');
  await page.getByTestId('endless-open').click();
  await expect(page).toHaveURL(/\/endless$/);
  for (let i = 0; i < ROUNDS; i++) {
    await playRound(page);
    // When a set ends, its summary stands alone (stage 56).
    if (!(await page.getByTestId('endless-set-end').isVisible())) await expect(page.getByTestId('endless-feedback')).toContainText('✓');
  }
  await expect(page.getByTestId('endless-streak')).toHaveText(String(ROUNDS));
  await expect(page.getByTestId('endless-acc')).toHaveText('100%');
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), ENDLESS_KEY);
  expect(saved.totalRounds).toBe(ROUNDS);
});

test('a longer path shows the shortest one, and mastering the first moves opens the next', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.goto('/endless');
  await expect(page.getByTestId(`skill-${LADDER[6]}`)).toHaveClass(/skill-locked/);
  // Only the open moves and the next one have a row; the rest wait on one line (stage 56).
  await expect(page.getByTestId(`skill-${LADDER[7]}`)).toHaveCount(0);
  await expect(page.getByTestId('endless-later')).toContainText(String(LADDER.length - 7));
  // A blocked command does not count.
  await page.locator('.cm-content').focus();
  await page.keyboard.press('G');
  await expect(page.getByTestId('endless-keys')).toHaveText('0');
  // Two extra keys (down and back up) before the shortest path: the feedback names the shortest path.
  const main = page.getByTestId('endless');
  for (let i = 0; i < 10; i++) {
    const id = await main.getAttribute('data-round');
    const best = (await main.getAttribute('data-best'))!;
    await pressKeys(page, ['j', 'k']);
    if ((await main.getAttribute('data-round')) !== id) continue;
    await pressKeys(page, parseKeys(best.replace(/ /g, '')));
    await expect(main).not.toHaveAttribute('data-round', id!);
    if (!(await page.getByTestId('endless-feedback').textContent())!.includes('✓')) break;
  }
  await expect(page.getByTestId('endless-feedback')).toContainText(/You used \d+ keys\. Shortest:/);
  await expect(page.getByTestId('endless-streak')).toHaveText('0');
  for (let i = 0; i < 60; i++) {
    await playRound(page);
    if (await page.getByTestId('endless-opened').isVisible()) break;
  }
  await expect(page.getByTestId('endless-opened')).toContainText(LADDER[6]!);
  await expect(page.getByTestId(`skill-${LADDER[6]}`)).not.toHaveClass(/skill-locked/);
});

test('a sprint ends after 60 seconds with a score and a personal best', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.clock.install();
  await page.goto('/endless');
  await page.getByTestId('endless-mode-sprint').click();
  for (let i = 0; i < 3; i++) await playRound(page);
  // Stop the clock, then go on in small steps to the moment the time runs out.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  for (let i = 0; i < 125 && !(await page.getByTestId('endless-sprint-end').isVisible()); i++) await page.clock.runFor(500);
  await expect(page.getByTestId('endless-sprint-end')).toBeVisible();
  await expect(page.getByTestId('endless-sprint-end')).toContainText('3');
  // Keys still being typed when the time runs out do not close the score.
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('endless-sprint-end')).toBeVisible();
  await page.clock.runFor(1000);
  await expect(page.getByTestId('endless-again')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('endless-sprint-end')).toBeHidden();
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), ENDLESS_KEY);
  expect(saved.bestSprint).toBeGreaterThan(0);
  expect(saved.sessions.at(-1).mode).toBe('sprint');
});

test('edit rounds: the suggested path fixes the text in the real editor, round after round', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded-endless')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded-endless', '1');
      }
    },
    [ENDLESS_KEY, JSON.stringify({ ...emptyEndless(), open: LADDER.length, editOpen: EDIT_LADDER.length })],
  );
  await page.goto('/endless');
  await page.getByTestId('endless-track-edit').click();
  await expect(page.getByTestId('endless-target')).toBeVisible();
  for (let i = 0; i < EDIT_ROUNDS; i++) {
    await playRound(page);
    // When a set ends, its summary stands alone (stage 56).
    if (!(await page.getByTestId('endless-set-end').isVisible())) await expect(page.getByTestId('endless-feedback')).toContainText('✓');
  }
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), ENDLESS_KEY);
  expect(saved.totalRounds).toBe(EDIT_ROUNDS);
});

// Stage 116: a player who has mastered every edit sometimes gets two things to fix, in two places.
test('with every edit mastered, the suggested path fixes two places in the real editor', async ({ page }) => {
  const { LEVELS } = await import('../src/levels');
  await unlockLevels(page, LEVELS.length);
  const full = Array.from({ length: 12 }, () => ({ e: 1, t: 300 }));
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded-endless')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded-endless', '1');
      }
    },
    [ENDLESS_KEY, JSON.stringify({ ...emptyEndless(), open: LADDER.length, editOpen: EDIT_LADDER.length, totalRounds: 500, skills: Object.fromEntries([...LADDER, ...EDIT_LADDER].map((c) => [c, full])) })],
  );
  await page.goto('/endless');
  await page.getByTestId('endless-track-edit').click();
  await expect(page.getByTestId('endless-target')).toBeVisible();
  let two = 0;
  // Fewer rounds than a set, so no set ends in between.
  for (let i = 0; i < 20 && two < 3; i++) {
    await expect(page.locator('.cm-content')).toBeFocused();
    // A player looks at a round before typing: meanwhile the helper makes a two-place round for later.
    await page.waitForTimeout(300);
    if (((await page.getByTestId('endless').getAttribute('data-uses')) ?? '').split(' ').length === 2) two++;
    await playRound(page);
  }
  expect(two).toBeGreaterThanOrEqual(1);
});

test('edit rounds open with x, dd and r; mastering them opens the next edit', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.goto('/endless');
  await page.getByTestId('endless-track-edit').click();
  await expect(page.getByTestId(`skill-${EDIT_LADDER[EDIT_START]}`)).toHaveClass(/skill-locked/);
  for (let i = 0; i < 80; i++) {
    await playRound(page);
    if (await page.getByTestId('endless-opened').isVisible()) break;
  }
  await expect(page.getByTestId('endless-opened')).toContainText(EDIT_LADDER[EDIT_START]!);
});

test('a pinned move is asked for every round; home shows today and the days in a row', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.goto('/endless');
  await page.getByTestId('pin-w').click();
  await expect(page.getByTestId('pin-w')).toHaveAttribute('aria-pressed', 'true');
  for (let i = 0; i < 4; i++) {
    await expect(page.getByTestId('endless-focus')).toContainText('w');
    await expect(page.getByTestId('endless-focus').locator('kbd')).toHaveText('w');
    await playRound(page);
  }
  await page.getByTestId('pin-w').click();
  await expect(page.getByTestId('pin-w')).toHaveAttribute('aria-pressed', 'false');
  await page.goto('/');
  await expect(page.getByTestId('endless-entry-sub')).toContainText('4/25');
});

test('half screens: <C-d> and <C-u> rounds on a long text with line numbers, typed with the real Ctrl keys', async ({ page }) => {
  await unlockLevels(page, 1);
  await seedEndless(page, LADDER.length);
  await page.goto('/endless');
  for (const c of ['<C-d>', '<C-u>']) {
    await page.getByTestId(`pin-${c}`).click();
    for (let i = 0; i < 4; i++) {
      await expect(page.getByTestId('endless-focus').locator('kbd')).toHaveText(c);
      await expect(page.getByTestId('editor')).toHaveAttribute('data-scroll', 'true');
      await expect(page.locator('.cm-lineNumbers')).toBeVisible();
      await playRound(page);
      await expect(page.getByTestId('endless-feedback')).toContainText('✓');
    }
    await page.getByTestId(`pin-${c}`).click();
  }
  // The page did not reload on Ctrl keys, and the rounds were stored.
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), ENDLESS_KEY);
  expect(saved.totalRounds).toBe(8);
  expect(saved.skills['<C-d>'].length).toBeGreaterThan(0);
});

test('Ctrl edits: <C-a>/<C-x> fix numbers and <C-v> fixes a column, in the real editor', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded-endless')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded-endless', '1');
      }
    },
    [ENDLESS_KEY, JSON.stringify({ ...emptyEndless(), open: LADDER.length, editOpen: EDIT_LADDER.length })],
  );
  await page.goto('/endless');
  await page.getByTestId('endless-track-edit').click();
  for (const c of ['<C-a>', '<C-v>']) {
    await page.getByTestId(`pin-${c}`).click();
    for (let i = 0; i < Number(process.env.CTRL_EDIT_ROUNDS ?? 2); i++) {
      await expect(page.getByTestId('endless-focus').locator('kbd')).toHaveText(c);
      await playRound(page);
      await expect(page.getByTestId('endless-feedback')).toContainText('✓');
    }
    await page.getByTestId(`pin-${c}`).click();
  }
});

test('one change in several places (stage 87): . , n with . , a macro and cgn with . fix the text in the real editor', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded-endless')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded-endless', '1');
      }
    },
    [ENDLESS_KEY, JSON.stringify({ ...emptyEndless(), open: LADDER.length, editOpen: EDIT_LADDER.length })],
  );
  await page.goto('/endless');
  await page.getByTestId('endless-track-edit').click();
  for (const c of ['.', 'n.', 'q', 'cgn']) {
    await page.getByTestId(`pin-${c}`).click();
    for (let i = 0; i < Number(process.env.REPEAT_EDIT_ROUNDS ?? 1); i++) {
      await expect(page.getByTestId('endless-focus').locator('kbd')).toHaveText(c);
      await playRound(page);
      await expect(page.getByTestId('endless-feedback')).toContainText('✓');
    }
    await page.getByTestId(`pin-${c}`).click();
  }
});

test('an edit the main path has not taught yet says which chapter teaches it (stage 87)', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key!, value!),
    [ENDLESS_KEY, JSON.stringify({ ...emptyEndless(), open: LADDER.length, editOpen: EDIT_LADDER.indexOf('.') })],
  );
  await page.goto('/endless');
  await page.getByTestId('endless-track-edit').click();
  await expect(page.getByTestId('skill-.')).toHaveClass(/skill-locked/);
  await expect(page.getByTestId('skill-.')).toContainText(/chapter 8|第 8 章/);
});

test('a first visit (stage 90): no numbers before the first round, what to do, h first, no daily set yet', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.goto('/endless');
  await expect(page.getByTestId('endless-kpm')).toHaveText('–');
  await expect(page.getByTestId('endless-acc')).toHaveText('–');
  await expect(page.getByTestId('endless-focus').locator('kbd')).toHaveText(LADDER[0]!);
  await expect(page.getByTestId('endless-focus')).toContainText('▼');
  // The daily set opens on the main path later, as on the home screen.
  await expect(page.getByTestId('endless-mode-daily')).toHaveCount(0);
  await playRound(page);
  await expect(page.getByTestId('endless-acc')).toHaveText('100%');
});

test('a round that misses a move asks for it next round', async ({ page }) => {
  const { solveShortest } = await import('../src/core/solver');
  const { KATA_TEXTS } = await import('../src/levels/kata');
  const { MORE_TEXTS } = await import('../src/levels/endlessTexts');
  await unlockLevels(page, 1);
  await page.goto('/endless');
  const main = page.getByTestId('endless');
  await expect(page.locator('.cm-content')).toBeFocused();
  for (let i = 0; i < 40; i++) {
    const id = await main.getAttribute('data-round');
    const best = parseKeys((await main.getAttribute('data-best'))!.replace(/ /g, ''));
    if (!best.includes('w') && !best.includes('b')) {
      await playRound(page);
      continue;
    }
    // Get there with h j k l only.
    const text = (await page.locator('.cm-line').allTextContents()).map((l) => l.replace(/\u200b/g, ''));
    const [sl, sc] = (await main.getAttribute('data-start'))!.split(',').map(Number);
    const [gl, gc] = (await main.getAttribute('data-goal'))!.split(',').map(Number);
    expect([...KATA_TEXTS, ...MORE_TEXTS].some((t) => t.join('\n') === text.join('\n'))).toBe(true);
    const slow = solveShortest(text, { line: sl!, ch: sc! }, [{ line: gl!, ch: gc! }], ['h', 'j', 'k', 'l'])!.keys;
    if (slow.length <= best.length) {
      await playRound(page);
      continue;
    }
    await pressKeys(page, slow);
    await expect(main).not.toHaveAttribute('data-round', id!);
    const retry = page.getByTestId('endless-retry');
    await expect(retry).toBeVisible();
    const missed = best.find((k) => k === 'w' || k === 'b')!;
    await expect(retry).toContainText(missed);
    await expect(page.getByTestId('endless-focus').locator('kbd')).toHaveText(missed);
    return;
  }
  throw new Error('no round used w or b');
});

test('skipping by the button or F2 ends the streak, and holding F2 skips once', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.goto('/endless');
  const round = async () => Number(await page.getByTestId('endless').getAttribute('data-round'));
  await playRound(page);
  await expect(page.getByTestId('endless-streak')).toHaveText('1');
  await page.getByTestId('endless-skip').click();
  await expect(page.getByTestId('endless-streak')).toHaveText('0');
  // The first round, the played one and the skipped one came before.
  await expect.poll(round).toBe(3);
  await page.keyboard.down('F2');
  await page.keyboard.down('F2');
  await page.keyboard.down('F2');
  await page.keyboard.up('F2');
  await expect.poll(round).toBe(4);
});

test('two tabs add up their rounds, and resetting progress deletes them', async ({ page, context }) => {
  await unlockLevels(page, 1);
  await page.goto('/endless');
  const other = await context.newPage();
  await other.goto('/endless');
  await playRound(page);
  await playRound(other);
  await playRound(page);
  const total = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null')?.totalRounds ?? null, ENDLESS_KEY);
  expect(await total()).toBe(3);
  await other.close();
  await page.goto('/profile/settings');
  await page.getByTestId('reset').click();
  await page.getByTestId('confirm-yes').click();
  expect(await total()).toBe(0);
});

test('a daily pace goal from the last days: beating it is celebrated once, and the days show as a chart', async ({ page }) => {
  await unlockLevels(page, 1);
  // Three earlier days at 5 keys/min: today's goal is 5, which real typing beats.
  const day = (back: number) => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10);
  const slow = { m: { r: 10, k: 50, u: 60, ms: 600_000 } };
  const log = { [day(9)]: slow, [day(3)]: slow, [day(2)]: slow, [day(1)]: slow };
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded-endless')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded-endless', '1');
      }
    },
    [ENDLESS_KEY, JSON.stringify({ ...emptyEndless(), log })],
  );
  await page.goto('/endless');
  await expect(page.getByTestId('endless-days')).toBeVisible();
  await expect(page.getByTestId('endless-pace')).toHaveCount(0);
  for (let i = 0; i < 10; i++) {
    await playRound(page);
    if (i < 9) await expect(page.getByTestId('endless-pace-beat')).toHaveCount(0);
  }
  await expect(page.getByTestId('endless-pace')).toContainText('goal 5');
  await expect(page.getByTestId('endless-pace')).toContainText('✓');
  await expect(page.getByTestId('endless-pace-beat')).toBeVisible();
  // The weekly line compares with the week before (one slow day there).
  await expect(page.getByTestId('endless-trend')).toContainText('5');
  await page.reload();
  await playRound(page);
  // Celebrated once a day.
  await expect(page.getByTestId('endless-pace-beat')).toHaveCount(0);
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), ENDLESS_KEY);
  expect(saved.log[day(0)].m.r).toBe(11);
  expect(saved.paceDone.m).toBe(day(0));
});

test('a set of rounds ends with a summary, races the best set, and goes on with Enter or stops', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.goto('/endless');
  await expect(page.getByTestId('endless-set')).toContainText(`0/${SET_ROUNDS}`);
  for (let i = 0; i < SET_ROUNDS; i++) await playRound(page);
  const end = page.getByTestId('endless-set-end');
  await expect(end).toBeVisible();
  await expect(end).toContainText(String(SET_ROUNDS));
  // Quick, accurate rounds: no speed advice (stage 70).
  await expect(page.getByTestId('endless-set-tip')).toHaveCount(0);
  // Typing on does not skip it; after a short pause Enter starts the next set.
  await page.keyboard.press('j');
  await expect(end).toBeVisible();
  await expect(page.getByTestId('endless-again')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(end).toHaveCount(0);
  await expect(page.getByTestId('endless-set')).toContainText(`0/${SET_ROUNDS}`);
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), ENDLESS_KEY);
  expect(saved.bestSet.m).toBeGreaterThan(0);
  for (let i = 0; i < 3; i++) await playRound(page);
  await expect(page.getByTestId('endless-race')).toContainText(/▲|▼/);
  // A sprint does not count sets.
  await page.getByTestId('endless-mode-sprint').click();
  await expect(page.getByTestId('endless-set')).toHaveCount(0);
});

test('stopping after a set goes back home', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.goto('/endless');
  for (let i = 0; i < SET_ROUNDS; i++) await playRound(page);
  await page.getByTestId('endless-stop').click();
  await expect(page).not.toHaveURL(/\/endless$/);
});

// Stage 54: the daily set, the same for everyone on a UTC day, and a link to race a friend.
test('daily set: same rounds as anywhere, a result to share, and a friend link to race', async ({ page }) => {
  const { dailyRound, DAILY_ROUNDS } = await import('../src/core/endlessDaily');
  const { LEVELS } = await import('../src/levels');
  const { STORAGE_KEY } = await import('../src/core/storage');
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00Z'));
  const best: Record<string, unknown> = {};
  for (const l of LEVELS) best[l.id] = { levelVersion: l.version, stars: 3, keys: 1 };
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [STORAGE_KEY, JSON.stringify({ version: 3, records: [], best, personalBest: {}, review: {} })],
  );
  await page.goto('/');
  await expect(page.getByTestId('daily-set')).toContainText('race your friends');
  await page.getByTestId('daily-set').click();
  await expect(page).toHaveURL(/\/endless\/daily\?date=2026-12-23$/);
  await expect(page.getByTestId('endless-daily-intro')).toContainText('same 25 rounds');
  const main = page.getByTestId('endless');
  const playOne = async (i: number, extra: string[] = []) => {
    const r = dailyRound('2026-12-23', i);
    // The same round as the code makes anywhere else: everyone gets these.
    await expect(main).toHaveAttribute('data-best', r.best.join(' '));
    const id = await main.getAttribute('data-round');
    await expect(page.locator('.cm-content')).toBeFocused();
    await pressKeys(page, [...extra, ...r.best]);
    await expect(main).not.toHaveAttribute('data-round', id!);
  };
  // F2 starts the set over, from its first round.
  await playOne(0);
  await playOne(1);
  await expect(page.getByTestId('endless-daily')).toContainText('2/25');
  await page.keyboard.press('F2');
  await expect(page.getByTestId('endless-daily')).toContainText('0/25');
  // A move outside the set's ten is stopped and not counted.
  await page.keyboard.press('f');
  await expect(page.getByTestId('endless-keys')).toHaveText('0');
  for (let i = 0; i < DAILY_ROUNDS; i++) await playOne(i, i === 2 ? ['j', 'k'] : []);
  const end = page.getByTestId('endless-daily-end');
  await expect(end).toBeVisible();
  await expect(page.getByTestId('endless-daily-marks')).toHaveText('■■□■■ ■■■■■ ■■■■■ ■■■■■ ■■■■■');
  const share = (await page.getByTestId('share-text').textContent())!;
  expect(share).toContain('daily set 2026-12-23');
  expect(share).toContain('24/25 shortest');
  const kpm = Number(/(\d+) keys\/min/.exec(share)![1]);
  expect(kpm).toBeGreaterThan(0);
  expect(share).toContain(`/endless/daily?date=2026-12-23&vs=${kpm}&s=2`);
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), ENDLESS_KEY);
  expect(saved.dailySets['2026-12-23'].kpm).toBe(kpm);
  expect(saved.dailySets['2026-12-23'].perfect).toBe(24);
  // Home shows today's result.
  await page.goto('/');
  await expect(page.getByTestId('daily-set')).toContainText(`${kpm} keys/min`);

  // A friend's link: the same set, raced against their speed (here a slow friend).
  await page.goto('/endless/daily?date=2026-12-23&vs=1&s=2');
  for (let i = 0; i < 3; i++) await playOne(i);
  await expect(page.getByTestId('endless-race')).toContainText('ahead of your friend');
  for (let i = 3; i < DAILY_ROUNDS; i++) await playOne(i);
  await expect(page.getByTestId('endless-daily-vs')).toContainText('You beat your friend');
  // Enter plays it again, from the first round.
  await page.waitForTimeout(900);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('endless-daily')).toContainText('0/25');
  // Back to endless leaves the set (and its address).
  await page.getByTestId('endless-mode-endless').click();
  await expect(page).toHaveURL(/\/endless$/);
  await expect(page.getByTestId('endless-set')).toBeVisible();
});

test('a daily set from a date to come opens as today\'s', async ({ page }) => {
  const { dailyRound } = await import('../src/core/endlessDaily');
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00Z'));
  await page.goto('/endless/daily?date=2027-01-05');
  await expect(page.getByTestId('endless')).toHaveAttribute('data-best', dailyRound('2026-12-23', 0).best.join(' '));
  await expect(page.getByTestId('endless-daily-intro')).toContainText('2026-12-23');
});

// Stage 65: moves and edits from chapters 7-21 that endless practice had no rounds for.
test('new rounds from the main path: + - gE and ~ >> C gU ci( land in the real editor', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded-endless')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded-endless', '1');
      }
    },
    [ENDLESS_KEY, JSON.stringify({ ...emptyEndless(), open: LADDER.length, editOpen: EDIT_LADDER.length })],
  );
  await page.goto('/endless');
  const rounds = Number(process.env.NEW_ROUNDS ?? 1);
  for (const c of ['+', '-', 'gE']) {
    await page.getByTestId(`pin-${c}`).click();
    for (let i = 0; i < rounds; i++) {
      await expect(page.getByTestId('endless-focus').locator('kbd')).toHaveText(c);
      await playRound(page);
      await expect(page.getByTestId('endless-feedback')).toContainText('✓');
    }
    await page.getByTestId(`pin-${c}`).click();
  }
  await page.getByTestId('endless-track-edit').click();
  for (const c of ['~', '>>', 'C', 'gU', 'ci(']) {
    await page.getByTestId(`pin-${c}`).click();
    for (let i = 0; i < rounds; i++) {
      await expect(page.getByTestId('endless-focus').locator('kbd')).toHaveText(c);
      await playRound(page);
      await expect(page.getByTestId('endless-feedback')).toContainText('✓');
    }
    await page.getByTestId(`pin-${c}`).click();
  }
});

test('a finished chapter can be drilled in one step: its commands only, open here or not', async ({ page }) => {
  const { LEVELS } = await import('../src/levels');
  const { STORAGE_KEY } = await import('../src/core/storage');
  const best: Record<string, unknown> = {};
  for (const l of LEVELS) best[l.id] = { levelVersion: l.version, stars: 3, keys: 1 };
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [STORAGE_KEY, JSON.stringify({ version: 3, records: [], best, personalBest: {}, review: {} })],
  );
  await page.goto('/chapters');
  // Chapter 21 teaches ge, gE, +, -, _ and |: endless practice has rounds for the first four.
  await page.getByTestId('route-drill-21').click();
  await expect(page).toHaveURL(/\/endless\/chapter\/21$/);
  await expect(page.getByTestId('endless-drill')).toContainText('ge gE + -');
  for (let i = 0; i < 6; i++) {
    await expect(page.getByTestId('endless-focus').locator('kbd')).toHaveText(/^(ge|gE|\+|-)$/);
    await playRound(page);
  }
  await page.getByTestId('endless-drill-stop').click();
  await expect(page).toHaveURL(/\/endless$/);
  await expect(page.getByTestId('endless-drill')).toHaveCount(0);
  // Chapter 15 has edits only: the drill starts on edit rounds.
  await page.goto('/endless/chapter/15');
  await expect(page.getByTestId('endless-track-edit')).toHaveAttribute('aria-pressed', 'true');
  for (let i = 0; i < 3; i++) {
    await expect(page.getByTestId('endless-focus').locator('kbd')).toHaveText(/^(>>|gU)$/);
    await playRound(page);
  }
  // A chapter with nothing to drill (macros) shows no button.
  await page.goto('/chapters');
  await expect(page.getByTestId('route-drill-12')).toHaveCount(0);
});

// Stage 70: where the time goes. A player who looks long before the first key is told so, and can practice it.
test('a set played slowly before the first key ends with advice on that, and two rounds that practice it', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.clock.install();
  await page.goto('/endless');
  for (let i = 0; i < SET_ROUNDS; i++) await playRound(page, 1700);
  const tip = page.getByTestId('endless-set-tip');
  await expect(tip).toHaveAttribute('data-kind', 'think');
  await expect(tip).toContainText(/before the first key/);
  // The timing stays in memory: nothing about it is saved.
  const saved = await page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k) ?? '').join(''));
  expect(saved).not.toMatch(/think|pauses|times/);
  await page.getByTestId('endless-practice').click();
  await expect(page.getByTestId('endless-practicing')).toContainText('short rounds');
  await playRound(page);
  await expect(page.getByTestId('endless-practice-result')).toContainText(/First key after \d\.\d s \(in the set: \d\.\d s\)\. 1 more\./);
  await playRound(page);
  await expect(page.getByTestId('endless-practice-result')).toContainText('Practice done');
  await expect(page.getByTestId('endless-practicing')).toHaveCount(0);
});

// Stage 78: a helper does the next round's searches while this one is played; the rounds stay the same.
test('a helper prepares the next rounds in the background, and rounds go on as before', async ({ page }) => {
  await unlockLevels(page, 1);
  const helper = page.waitForEvent('worker');
  await page.goto('/endless');
  expect((await helper).url()).toMatch(/endlessWorker/);
  for (let i = 0; i < 4; i++) await playRound(page);
  await expect(page.getByTestId('endless-feedback')).toContainText('✓');
});
