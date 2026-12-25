import { test, expect, clickLevel, openHarness, pathsOf, problemWith, readSave, skipFinishPause, typePath, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';
import { starsFor } from '../src/core/scoring';

// Every level's recommended path and best known (or proven shortest) path, typed into the real editor: every key
// allowed and counted, the level ends, the record is right. A chapter is played as a player does, from one level to
// the next: only its first level is unlocked beforehand.
const PART = 6;
for (const chapter of new Set(LEVELS.map((l) => l.chapter))) {
  const all = LEVELS.filter((l) => l.chapter === chapter);
  for (let c = 0; c < all.length; c += PART) {
    const levels = all.slice(c, c + PART);
    test(`chapter ${chapter}, ${levels[0]!.id} to ${levels.at(-1)!.id}: every path finishes with the right key count`, async ({ page }) => {
      await skipFinishPause(page);
      await unlockLevels(page, LEVELS.indexOf(levels[0]!));
      await page.goto('/');
      await clickLevel(page, `level-${levels[0]!.id}`);
      for (const [i, level] of levels.entries()) {
        for (const [n, path] of pathsOf(level).entries()) {
          await test.step(`${level.id}: ${path.name} path (${path.keys.join('')})`, async () => {
            if (n > 0) await page.getByTestId('retry').click();
            await expect(page.getByTestId('game')).toHaveAttribute('data-level', level.id);
            await expect(page.locator('.cm-content')).toBeFocused();
            await typePath(page, path.keys);
            const total = path.keys.length;
            await expect(page.getByTestId('result-keys')).toHaveText(`${total} ${total === 1 ? 'key' : 'keys'}`);
            const stars = starsFor(true, total, level.recommended.keys.length);
            await expect(page.locator('.score-row [data-stars]')).toHaveAttribute('data-stars', String(stars));
            const rec = (await readSave(page)).records.at(-1);
            expect(rec).toMatchObject({ levelId: level.id, levelVersion: level.version, totalKeys: total, completed: true, stars });
            expect(rec.keys.map((k: { key: string }) => k.key)).toEqual(path.keys);
          });
        }
        if (i + 1 < levels.length) await page.getByTestId('next').click();
      }
    });
  }
}

// The tests above go from one level to the next: this one opens each from its row at home.
test('every level opens from its row on the home screen', async ({ page }) => {
  // 161 levels: about a minute in Firefox.
  test.slow();
  await unlockLevels(page, LEVELS.length);
  await page.goto('/');
  for (const level of LEVELS) {
    await clickLevel(page, `level-${level.id}`);
    await expect(page.getByTestId('game')).toHaveAttribute('data-level', level.id);
    await page.goBack();
  }
});

// The recorder (used for replays and the coach) gives the same end state as live play.
test('recorder replays every path to the level goal', async ({ page }) => {
  await openHarness(page);
  for (const level of LEVELS) for (const { keys } of pathsOf(level)) expect.soft(await problemWith(page, level, keys), `${level.id} ${keys.join('')}`).toBeNull();
});
