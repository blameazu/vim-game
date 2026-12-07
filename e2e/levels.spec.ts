import { test, expect, pressKeys, unlockLevels, openLevel, readSave } from './fixtures';
import { LEVELS } from '../src/levels';
import { solveLevel } from '../src/core/solver';
import { starsFor } from '../src/core/scoring';

// Every level's recommended path and proven shortest path, typed into the real editor.
LEVELS.forEach((level, index) => {
  const shortest = solveLevel(level)!;
  const paths = [
    { name: 'recommended', keys: level.recommended.keys },
    { name: 'shortest', keys: shortest.keys },
  ];
  for (const path of paths) {
    test(`${level.id}: ${path.name} path (${path.keys.join('')}) finishes with the right key count`, async ({ page }) => {
      await unlockLevels(page, index);
      await openLevel(page, level.id);
      for (let i = 0; i < path.keys.length - 1; i++) {
        await pressKeys(page, [path.keys[i]!]);
        // Every key was allowed: it was counted and no "not used" hint appeared.
        await expect(page.getByTestId('key-count')).toHaveText(String(i + 1));
        await expect(page.getByTestId('hint')).not.toContainText('not used');
      }
      await pressKeys(page, [path.keys.at(-1)!]);
      await expect(page.getByTestId('result')).toBeVisible();
      const n = path.keys.length;
      await expect(page.getByTestId('result-keys')).toHaveText(`${n} ${n === 1 ? 'key' : 'keys'}`);
      const stars = starsFor(true, n, level.recommended.keys.length);
      await expect(page.locator('.score-row [data-stars]')).toHaveAttribute('data-stars', String(stars));

      const save = await readSave(page);
      const rec = save.records.at(-1);
      expect(rec).toMatchObject({ levelId: level.id, levelVersion: level.version, totalKeys: n, completed: true, stars });
      expect(rec.keys.map((k: { key: string }) => k.key)).toEqual(path.keys);
    });
  }
});
