import { LEVELS } from '../src/levels';
import { STORAGE_KEY, emptySave } from '../src/core/storage';
import type { PlayRecord } from '../src/core/types';
import { expect, pressKeys, test, unlockLevels } from './fixtures';

/** Stage 98: what the player can do now, what is next, how far it is. */

const index = (id: string) => LEVELS.findIndex((l) => l.id === id);

test('home names the part of the path, the commands learned and those of last time', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T03:00:00Z'));
  const n = index('delete-dd');
  const records: PlayRecord[] = LEVELS.slice(0, n).map((l, i) => ({
    levelId: l.id, levelVersion: l.version, startedAt: i < n - 1 ? '2026-12-20T03:00:00.000Z' : '2026-12-22T03:00:00.000Z',
    keys: l.recommended.keys.map((key, t) => ({ key, t })), totalKeys: l.recommended.keys.length, hintsUsed: 0, completed: true, stars: 3,
  }));
  const best = Object.fromEntries(LEVELS.slice(0, n).map((l) => [l.id, { levelVersion: l.version, stars: 3, keys: l.recommended.keys.length }]));
  await page.addInitScript(([k, s]) => localStorage.getItem(k) ?? localStorage.setItem(k, s), [STORAGE_KEY, JSON.stringify({ ...emptySave(), records, best })] as const);
  await page.goto('/');
  await expect(page.getByTestId('lead-part')).toContainText('Part 2, Change text');
  await expect(page.getByTestId('lead-stats')).toContainText(/\d+ commands learned/);
  // The map: one sign for each chapter in sight, the player at the one to go on with, and the list opens there.
  const here = page.getByTestId('way-map').locator('[aria-current="step"]');
  await expect(here).toHaveAttribute('data-testid', `sign-${LEVELS[n]!.chapter}`);
  await expect(page.getByTestId('sign-0')).toHaveAccessibleName(/^0\. Survival, /);
  const folded = page.getByTestId('sign-1');
  await folded.click();
  await expect(page.getByTestId(`level-${LEVELS.find((l) => l.chapter === 1)!.id}`)).toBeInViewport();
  await expect(page.getByTestId('way-map').getByRole('button').last()).toBeDisabled();
  const last = LEVELS.slice(0, n).filter((l) => l.newCommands.length > 0).at(-1)!;
  await expect(page.getByTestId('last-time')).toContainText(last.newCommands.at(-1)!.keys);
  // Back in: after a level of today the line has done its work.
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[n]!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.goto('/');
  await expect(page.getByTestId('lead-part')).toBeVisible();
  await expect(page.getByTestId('last-time')).toHaveCount(0);
});

// The last chapter of a part, then one before it.
for (const [chapter, part] of [[8, /end of part 2, Change text/], [3, null]] as const) {
  test(`the end of chapter ${chapter} says what the player can do now, and when it ends a part`, async ({ page }) => {
    const i = LEVELS.findIndex((l) => l.chapter > chapter) - 1;
    await unlockLevels(page, i);
    await page.goto(`/levels/${LEVELS[i]!.id}`);
    await expect(page.locator('.cm-content')).toBeFocused();
    await pressKeys(page, LEVELS[i]!.recommended.keys);
    await expect(page.getByTestId('can-do')).toContainText('You can now:');
    if (part) await expect(page.getByTestId('way-done')).toContainText(part);
    else await expect(page.getByTestId('way-done')).toHaveCount(0);
    // Enough for everyday edits: the first time the game sends them to their own editor (stage 145).
    await expect(page.getByTestId('end-real-vim')).toHaveCount(part ? 1 : 0);
    // Every earlier try took 99 keys, so there is nothing to boast about.
    await expect(page.getByTestId('chapter-saved')).toHaveCount(0);
  });
}

test('the list of chapters says what each is for and how far its part is', async ({ page }) => {
  await unlockLevels(page, 3);
  await page.goto('/chapters');
  await expect(page.locator('#part-0')).toContainText('3 of 24 levels');
  await expect(page.getByTestId('route-0')).toContainText('Open a file in Vim, change it, save it and get out.');
});
