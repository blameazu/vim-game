import { test, expect, pressKeys, unlockLevels, openLevel, readSave } from './fixtures';
import { LEVELS } from '../src/levels';
import { starsFor } from '../src/core/scoring';
import { textEquals } from '../src/core/goals';

// Every level's recommended path and best known (or proven shortest) path,
// typed into the real editor: every key allowed and counted, the level ends, the record is right.
LEVELS.forEach((level, index) => {
  const paths = [{ name: 'recommended', keys: level.recommended.keys }];
  if (level.best.keys.join('') !== level.recommended.keys.join('')) {
    paths.push({ name: level.best.proven ? 'shortest' : 'best known', keys: level.best.keys });
  }
  for (const path of paths) {
    test(`${level.id}: ${path.name} path (${path.keys.join('')}) finishes with the right key count`, async ({ page }) => {
      await unlockLevels(page, index);
      await openLevel(page, level.id);
      for (let i = 0; i < path.keys.length - 1; i++) {
        await pressKeys(page, [path.keys[i]!]);
        // Every key was allowed: it was counted and no warning appeared.
        await expect(page.getByTestId('key-count')).toHaveText(String(i + 1));
        await expect(page.getByTestId('hint')).not.toContainText('not used');
        await expect(page.getByTestId('hint')).not.toContainText('does not');
      }
      await expect(page.getByTestId('result')).toHaveCount(0);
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

// The recorder (used for replays and the coach) gives the same end state as live play.
test('recorder replays every path to the level goal', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  for (const level of LEVELS) {
    for (const keys of [level.recommended.keys, level.best.keys]) {
      const frames = await page.evaluate(
        ([setup, k]) => (window as any).record(setup, k),
        [
          {
            text: level.text,
            start: level.start,
            editable: level.kind === 'edit',
            ...(level.kind === 'edit' && level.undoFrom ? { undoFrom: level.undoFrom } : {}),
            ...(level.kind === 'edit' && level.history ? { history: level.history } : {}),
      ...(level.kind === 'edit' && level.clipboard !== undefined ? { clipboard: level.clipboard } : {}),
          },
          keys,
        ] as const,
      );
      expect(frames.length, level.id).toBe(keys.length + 1);
      const last = frames.at(-1);
      if (level.kind === 'edit') {
        expect.soft(textEquals(last.text, level.target), `${level.id} ${keys.join('')}: ${JSON.stringify(last.text)}`).toBe(true);
        if (level.requireWq) expect(last.wq, level.id).toBe(true);
        else expect(last.mode, level.id).toBe('normal');
      } else {
        let done = 0;
        for (const f of frames) if (done < level.goals.length && f.cursor.line === level.goals[done]!.line && f.cursor.ch === level.goals[done]!.ch) done++;
        expect.soft(done, `${level.id} ${keys.join('')}`).toBe(level.goals.length);
      }
    }
  }
});
