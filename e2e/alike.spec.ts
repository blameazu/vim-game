import { test, expect, openLevel, pressKeys, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';
import { emptySave, STORAGE_KEY } from '../src/core/storage';
import { parseKeys } from '../src/core/keys';

// Ways as good as the recommended one that take a few keys more (stage 153). Every one of them is typed in
// levels.spec, stage3.spec and long-tasks.spec; this looks at what the result screen says.
test('a way just as good gets 3 stars, and the coach does not correct it', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'op-delete');
  await pressKeys(page, parseKeys('fvdwdwjF:ld$'));
  await expect(page.locator('.score-row [data-stars]')).toHaveAttribute('data-stars', '3');
  await expect(page.getByTestId('coach-tip')).toHaveText('12 keys, as good as the recommended path with 11.');
  await expect(page.getByTestId('coach-why')).toHaveText('You pressed dwdw, the recommended path d2w. Use the one that comes to you first.');
  await expect(page.getByTestId('coach-next')).toHaveCount(0);
});

test('a detour as long as that is still told the shorter way', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'op-delete');
  await pressKeys(page, parseKeys('wwwwdwdwjF:ld$'));
  await expect(page.getByTestId('coach-tip')).not.toContainText('as good as');
});

test('a play from before that is short enough now has its third star', async ({ page }) => {
  const level = LEVELS.find((l) => l.id === 'op-delete')!;
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key!, value!),
    [
      STORAGE_KEY,
      JSON.stringify({
        ...emptySave(),
        records: [{ levelId: level.id, levelVersion: level.version, startedAt: '2026-12-01T10:00:00.000Z', keys: [], totalKeys: 12, stars: 2, completed: true, hintsUsed: 0 }],
        best: Object.fromEntries(LEVELS.map((l) => [l.id, { levelVersion: l.version, stars: 2, keys: l.recommended.keys.length + 1 }])),
      }),
    ],
  );
  await page.goto('/');
  await expect(page.getByTestId(`level-${level.id}`).locator('[data-stars]')).toHaveAttribute('data-stars', '3');
});
