import type { Page } from '@playwright/test';
import { test, expect, clickLevel, openLevel, pressKeys, readSave, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';
import { typedPast, type TypedPast } from '../src/core/keyAdvice';
import type { Frame } from '../src/core/motions';

// The mistakes real learners make. The whole game with mistakes is in clumsy-all.spec.ts, which runs on request.

test.beforeEach(({ page }) => unlockLevels(page, LEVELS.length));

const text = (page: Page) => page.evaluate(() => (window as any).__gameView.state.doc.toString() as string);

test('the browser cannot change the text behind the back of the game', async ({ page }) => {
  await openLevel(page, 'append-a');
  for (const key of ['Control+z', 'Control+Backspace', 'Control+Delete', 'Control+x', 'Control+a', 'Control+Home', 'Alt+Backspace']) {
    await page.keyboard.press('F2');
    await expect(page.getByTestId('key-count')).toHaveText('0');
    await expect(page.locator('.cm-content')).toBeFocused();
    await pressKeys(page, ['a', 'q', 'r']);
    await expect.poll(() => text(page)).toBe('lqret tota = 10\nlet name = "Vim"');
    await page.keyboard.press(key);
    await pressKeys(page, ['s']);
    // The next letter lands where the player was typing.
    await expect.poll(() => text(page), key).toBe('lqrset tota = 10\nlet name = "Vim"');
    await expect(page.getByTestId('key-count')).toHaveText('4');
  }
});

test('habits from other editors get the Vim command for them', async ({ page }) => {
  const hint = page.getByTestId('hint');
  await openLevel(page, 'append-a');
  await page.keyboard.press('Control+z');
  await expect(hint).toContainText('In Vim, undo is u.');
  await page.keyboard.press('Control+v');
  await expect(hint).toContainText(`Chapter ${LEVELS.find((l) => l.newCommands.some((c) => c.keys.split(' ').includes('p')))!.chapter} teaches it`);
  await page.keyboard.press('a');
  await page.keyboard.press('Control+z');
  await expect(hint).toContainText('press Esc first, then u');
  await page.keyboard.press('ArrowLeft');
  await expect(hint).toContainText('Finish typing and press Esc, then move with');
  await page.keyboard.press('Control+s');
  await expect(hint).toContainText('No need to save with Ctrl-S');
  await page.keyboard.press('Escape');
  await expect(hint).not.toContainText('then press Esc'); // it was pressed
});

test(':wq out of habit does nothing, not even its letters', async ({ page }) => {
  await openLevel(page, 'survive-undo');
  const before = await text(page);
  await pressKeys(page, [':', 'x', '<CR>']); // x alone would delete a letter
  await expect(page.getByTestId('hint')).toContainText('No need to save with :x: the level ends by itself once the text is right.');
  await pressKeys(page, [':', 'q']);
  await expect(page.getByTestId('hint')).toContainText(':q does not leave the level.');
  expect(await text(page)).toBe(before);
  await expect(page.getByTestId('key-count')).toHaveText('0');
});

test('forgetting Esc: typed commands are pointed out until they are removed', async ({ page }) => {
  await openLevel(page, 'survive-insert');
  await pressKeys(page, ['i', 'V', 'i', 'm', 'j', 'j']);
  await expect(page.getByTestId('hint')).toContainText('you are still in Insert mode');
  await pressKeys(page, ['<BS>', '<BS>']);
  await expect(page.getByTestId('hint')).not.toContainText('you are still in Insert mode');
  await pressKeys(page, ['<Esc>']);
  await expect(page.getByTestId('result')).toBeVisible();
});

test('a typo that this level cannot repair: start over', async ({ page }) => {
  await openLevel(page, 'survive-insert');
  await pressKeys(page, ['i', 'V', 'u', '<Esc>']);
  await expect(page.getByTestId('hint')).toContainText('F2 starts over');
});

test('keys that Vim answers with a beep get a sentence', async ({ page }) => {
  const hint = page.getByTestId('hint');
  await openLevel(page, 'append-a');
  await pressKeys(page, ['u']);
  await expect(hint).toContainText('Nothing left to undo');
  await openLevel(page, 'find-f');
  await pressKeys(page, ['f', '#']);
  await expect(hint).toContainText('There is no # to the right of the cursor on this line.');
  await openLevel(page, 'search');
  await pressKeys(page, ['/', 'q', 'q', '<CR>']);
  await expect(hint).toContainText('qq is not in this text.');
});

test('giving up halfway: the level is still the next one, and starts fresh', async ({ page }) => {
  await openLevel(page, 'append-a');
  await pressKeys(page, ['e', 'e', 'a', 'x']);
  await page.getByRole('button', { name: /Levels/ }).first().click();
  await clickLevel(page, 'level-append-a');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await expect.poll(() => text(page)).toBe('let tota = 10\nlet name = "Vim"');
  await pressKeys(page, LEVELS.find((l) => l.id === 'append-a')!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  const save = await readSave(page);
  expect(save.records.filter((r: { levelId: string }) => r.levelId === 'append-a').map((r: { completed: boolean }) => r.completed)).toEqual([false, true]);
});

test('a clumsy finish: the coach sees that only slips were in the way', async ({ page }) => {
  await openLevel(page, 'survive-insert');
  await pressKeys(page, ['i', 'V', 'i', 'n', '<BS>', 'm', '<Esc>']);
  await expect(page.getByTestId('result')).toContainText('Your way was as good as the recommended one: 5 keys. The other 2 went into slips you fixed yourself: Backspace.');
});

test('the recommended path of no level looks like forgetting Esc', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  for (const level of LEVELS) {
    if (level.kind !== 'edit') continue;
    const frames = await page.evaluate<Frame[], unknown[]>(
      ([setup, keys]) => (window as any).record(setup, keys),
      [{ ...level, editable: true }, level.recommended.keys],
    );
    let past: TypedPast | null = null;
    frames.slice(1).forEach((f, i) => {
      const key = level.recommended.keys[i];
      past = f.mode === 'insert' && key !== '<CR>' ? typedPast(past, frames[i]!.text, f.text, level.target) : null;
      expect(past, `${level.id} key ${i + 1} (${key})`).toBeNull();
    });
  }
});
