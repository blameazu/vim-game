import { test, expect, openLevel, pressKeys, readSave, unlockLevels } from './fixtures';
import { LEVELS, TASKS } from '../src/levels';

// The long real tasks and the other sensible ways through a real task (stage 103).
const plays = TASKS.flatMap((l) => [
  ...(l.scroll ? [{ level: l, name: 'recommended', keys: l.recommended.keys }, { level: l, name: 'best known', keys: l.best.keys }] : []),
  ...(l.alike ? [{ level: l, name: 'just as good', keys: l.alike }] : []),
  ...(l.ways ?? []).map((w) => ({ level: l, name: w.name.en, keys: w.keys })),
]);

for (const { level, name, keys } of plays) {
  test(`${level.id}: ${name} finishes with 3 stars`, async ({ page }) => {
    await unlockLevels(page, LEVELS.length);
    await openLevel(page, level.id);
    await pressKeys(page, keys.slice(0, -1));
    await expect(page.getByTestId('key-count')).toHaveText(String(keys.length - 1));
    await expect(page.getByTestId('result')).toHaveCount(0);
    await pressKeys(page, keys.slice(-1));
    await expect(page.getByTestId('result')).toBeVisible();
    expect((await readSave(page)).records.at(-1)).toMatchObject({ levelId: level.id, totalKeys: keys.length, stars: 3 });
    const way = level.ways?.find((w) => w.name.en === name);
    if (!way) return;
    await expect(page.getByTestId('ways')).toContainText('your way');
    if (keys.length > level.recommended.keys.length) {
      await expect(page.getByTestId('coach-tip')).toContainText(way.name.en);
      await expect(page.getByTestId('coach-next')).toHaveCount(0);
    }
  });
}

test('a long file shows only what changes in the target, and the editor stays 12 lines high', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'task-conflict');
  await expect(page.getByTestId('target').getByTestId('target-same')).not.toHaveCount(0);
  await expect(page.getByTestId('target').getByTestId('target-gone').first()).toContainText('1 line goes away here');
  await expect(page.locator('.cm-gutterElement', { hasText: /^29$/ })).toHaveCount(1);
  const before = await page.locator('.cm-editor').boundingBox();
  await pressKeys(page, ['/', '<', '<', '<', '<CR>', 'd', 'd']);
  expect((await page.locator('.cm-editor').boundingBox())!.y).toBe(before!.y);
});
