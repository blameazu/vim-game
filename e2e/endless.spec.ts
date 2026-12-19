import { test, expect, pressKeys, unlockLevels } from './fixtures';
import { LADDER, STORAGE_KEY as ENDLESS_KEY, emptyEndless } from '../src/core/endless';
import { parseKeys } from '../src/core/keys';

const ROUNDS = Number(process.env.ENDLESS_ROUNDS ?? 25);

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

/** Type the round's shortest path and wait for the next round. */
async function playRound(page: import('@playwright/test').Page): Promise<string[]> {
  const main = page.getByTestId('endless');
  const id = await main.getAttribute('data-round');
  const best = parseKeys((await main.getAttribute('data-best'))!.replace(/ /g, ''));
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, best);
  await expect(main).not.toHaveAttribute('data-round', id!);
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
    await expect(page.getByTestId('endless-feedback')).toContainText('✓');
  }
  await expect(page.getByTestId('endless-streak')).toHaveText(String(ROUNDS));
  await expect(page.getByTestId('endless-acc')).toHaveText('100%');
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), ENDLESS_KEY);
  expect(saved.totalRounds).toBe(ROUNDS);
});

test('a longer path shows the shortest one, and mastering the first moves opens the next', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.goto('/endless');
  await expect(page.getByTestId(`skill-${LADDER[6]}`)).toContainText('🔒');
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
  await expect(page.getByTestId(`skill-${LADDER[6]}`)).not.toContainText('🔒');
});

test('a sprint ends after 60 seconds with a score and a personal best', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.clock.install();
  await page.goto('/endless');
  await page.getByTestId('endless-mode-sprint').click();
  for (let i = 0; i < 3; i++) await playRound(page);
  await page.clock.runFor(61_000);
  await expect(page.getByTestId('endless-sprint-end')).toBeVisible();
  await expect(page.getByTestId('endless-sprint-end')).toContainText('3');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('endless-sprint-end')).toBeHidden();
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), ENDLESS_KEY);
  expect(saved.bestSprint).toBeGreaterThan(0);
  expect(saved.sessions.at(-1).mode).toBe('sprint');
});
