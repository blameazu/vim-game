import { test, expect, clickLevel, pressKeys, unlockLevels, openLevel, readSave } from './fixtures';
import { LEVELS } from '../src/levels';
import { naiveKeys } from '../src/core/naive';

const idx = (id: string) => LEVELS.findIndex((l) => l.id === id);
const hjkl = LEVELS[idx('move-hjkl')]!;
const first = LEVELS[0]!;

/** Open the h j k l level (unlocking everything before it). */
async function openHjkl(page: import('@playwright/test').Page) {
  await unlockLevels(page, idx('move-hjkl'));
  await openLevel(page, hjkl.id);
}

test('blocked keys are not counted and show a gentle hint', async ({ page }) => {
  await openHjkl(page);
  await page.keyboard.press('w');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await expect(page.getByTestId('hint')).toContainText('not used in this level');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await expect(page.getByTestId('hint')).toContainText('Arrow keys are off');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  // Esc is always allowed and counted.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('key-count')).toHaveText('1');
  await page.keyboard.press('l');
  await expect(page.getByTestId('key-count')).toHaveText('2');
  await expect(page.getByTestId('key-log')).toContainText('<Esc>');
});

test('typing text in Normal mode says to press i first', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.keyboard.press('V');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await expect(page.getByTestId('hint')).toContainText('V is not used in this level. Typing text? In Normal mode letters are commands: press i first.');
});

test('IME input is detected and not counted', async ({ page }) => {
  await openHjkl(page);
  await page.locator('.cm-content').evaluate((el) => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Process', keyCode: 229, bubbles: true, cancelable: true }));
  });
  await expect(page.getByTestId('hint')).toContainText('Press that key again');
  await expect(page.getByTestId('key-count')).toHaveText('0');
});

test('mouse clicks do not move the cursor', async ({ page }) => {
  await openHjkl(page);
  const line = page.locator('.cm-line').nth(2);
  await line.click({ position: { x: 60, y: 5 } });
  const head = await page.evaluate(() => (window as any).__gameView.state.selection.main.head);
  expect(head).toBe(0);
  await expect(page.getByTestId('key-count')).toHaveText('0');
});

test('F2 and the button restart the level and save the unfinished try', async ({ page }) => {
  await openHjkl(page);
  await pressKeys(page, ['l', 'l']);
  await expect(page.getByTestId('key-count')).toHaveText('2');
  await page.keyboard.press('F2');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, ['j']);
  await page.getByTestId('restart').click();
  await expect(page.getByTestId('key-count')).toHaveText('0');
  const save = await readSave(page);
  expect(save.records.map((r: any) => [r.totalKeys, r.completed])).toEqual([
    [2, false],
    [1, false],
  ]);
});

test('coach explains a wasteful path; keyboard retry and next level work', async ({ page }) => {
  const level = LEVELS[idx('move-w-b')]!;
  await unlockLevels(page, idx('move-w-b'));
  await openLevel(page, level.id);
  await pressKeys(page, [...'lllllllllll', 'j', 'w', 'w', 'b', 'b']);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('coach-tip')).toContainText('pressed l 11 times in a row');
  await expect(page.getByTestId('coach-why')).toContainText('w jumps over a whole word at once.');
  await expect(page.locator('.score-row [data-stars]')).toHaveAttribute('data-stars', '1');
  await expect(page.getByTestId('replay-player')).toBeVisible();
  await expect(page.getByTestId('replay-recommended')).toBeVisible();
  await page.screenshot({ path: 'test-results/result-screen.png', fullPage: true });

  await page.keyboard.press('r');
  await expect(page.getByTestId('game')).toBeVisible();
  await pressKeys(page, level.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('coach-tip')).toContainText('the same as the recommended path');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('game')).toBeVisible();
  await expect(page.locator('.game-title')).toContainText(LEVELS[idx('move-w-b') + 1]!.title.en);
});

test('progress is saved and unlocks the next level after reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId(`level-${LEVELS[1]!.id}`)).toBeDisabled();
  await clickLevel(page, `level-${first.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.goto('/');
  await expect(page.getByTestId(`level-${LEVELS[1]!.id}`)).toBeEnabled();
  await expect(page.getByTestId(`level-${first.id}`).locator('[data-stars]')).toHaveAttribute('data-stars', '3');
});

test('the game still works when localStorage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked');
      },
    });
  });
  await page.goto('/');
  await expect(page.getByText('Progress cannot be saved')).toBeVisible();
  await clickLevel(page, `level-${first.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
});

test('hints come step by step and cap the stars at 2', async ({ page }) => {
  await openHjkl(page);
  await page.keyboard.press('F4');
  await expect(page.getByTestId('hints')).toContainText(hjkl.hints[0].en.replace(/`/g, ''));
  await page.getByTestId('hint-button').click();
  await expect(page.getByTestId('hints').locator('p')).toHaveCount(3);
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await pressKeys(page, hjkl.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.locator('.score-row [data-stars]')).toHaveAttribute('data-stars', '2');
  await expect(page.getByTestId('result')).toContainText('With a hint, this try gets at most 2 stars');
  const save = await readSave(page);
  expect(save.records.at(-1)).toMatchObject({ hintsUsed: 2, stars: 2 });
});

test('edit levels show the target with differences and end in Normal mode', async ({ page }) => {
  await openLevel(page, first.id);
  await expect(page.getByTestId('target')).toContainText('I like Vim.');
  await expect(page.getByTestId('target').locator('mark')).toHaveCount(1);
  await pressKeys(page, ['i', 'V', 'i', 'm']);
  await expect(page.getByTestId('mode')).toHaveText('-- INSERT --');
  await expect(page.getByTestId('target').locator('mark')).toHaveCount(0);
  // Text matches, but the level waits for Normal mode.
  await expect(page.getByTestId('result')).toHaveCount(0);
  await pressKeys(page, ['<Esc>']);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.screenshot({ path: 'test-results/edit-result.png', fullPage: true });
});

test(':wq only finishes when the text matches', async ({ page }) => {
  const i = idx('survive-wq');
  await unlockLevels(page, i);
  await openLevel(page, LEVELS[i]!.id);
  await pressKeys(page, [':', 'w', 'q', '<CR>']);
  await expect(page.getByTestId('hint')).toContainText('Not yet');
  await expect(page.getByTestId('result')).toHaveCount(0);
  await pressKeys(page, [':', 'q', '<CR>']);
  await expect(page.getByTestId('hint')).toContainText('not used here');
  await pressKeys(page, ['<Esc>', 'x', ':', 'w', 'q', '<CR>']);
  await expect(page.getByTestId('result')).toBeVisible();
});

test('stage 1 progress (save version 1) is read and keeps levels unlocked', async ({ page }) => {
  await page.addInitScript((key) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const best = { 'move-hjkl': { levelVersion: 1, stars: 3, keys: 9 }, 'move-w-b': { levelVersion: 1, stars: 2, keys: 10 } };
    localStorage.setItem(key, JSON.stringify({ version: 1, records: [], best }));
  }, 'vim-path-coach/save');
  await page.goto('/');
  await expect(page.getByTestId('level-move-hjkl').locator('[data-stars]')).toHaveAttribute('data-stars', '3');
  await expect(page.getByTestId('level-move-w-b').locator('[data-stars]')).toHaveAttribute('data-stars', '2');
  await expect(page.getByTestId('level-move-e')).toBeEnabled();
  await expect(page.getByTestId('level-hjkl-route')).toBeEnabled();
  await expect(page.getByTestId('level-move-0-dollar')).toBeDisabled();
  await page.screenshot({ path: 'test-results/level-select.png', fullPage: true });
  // What was learned is listed on the records tab.
  await page.goto('/profile/records');
  await expect(page.getByTestId('cheat-sheet')).toContainText('next word');
});

test('beating the best known path is congratulated and saved as a personal best', async ({ page }) => {
  const i = idx('open-o');
  const level = LEVELS[i]!;
  let replaced = false;
  // Serve the level data (its own file, or whichever file of CI's bundle holds it) with an older, longer "best known" path, so the real best one beats it.
  await page.route(/\/src\/levels\/ch5-8-edits\.ts|\/assets\/[^/]*\.js/, async (route) => {
    const res = await route.fetch();
    const src = await res.text();
    const body = src.replace(/best: known\(['"]Oeggs<Esc>Goapples<Esc>['"]\)/, 'best: known("Oeggs<Esc>jjoapples<Esc>")');
    replaced ||= body !== src;
    await route.fulfill({ response: res, body });
  });
  await unlockLevels(page, i);
  await openLevel(page, level.id);
  expect(replaced).toBe(true);
  await pressKeys(page, level.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('coach-tip')).toContainText('New best known');
  await expect(page.getByTestId('best-known')).toContainText('(yours)');
  await page.screenshot({ path: 'test-results/personal-best.png', fullPage: true });
  const save = await readSave(page);
  expect(save.personalBest[level.id]).toEqual({ levelVersion: level.version, keys: level.recommended.keys });

  // Next time the stored personal best is shown as the best known path.
  await page.keyboard.press('r');
  await pressKeys(page, level.recommended.keys);
  await expect(page.getByTestId('best-known')).toContainText('(yours)');
});

test('reset progress, from the settings tab, asks first', async ({ page }) => {
  await page.goto('/');
  await clickLevel(page, `level-${first.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.goto('/profile/settings');

  // Cancel keeps progress.
  await page.getByTestId('reset').click();
  await expect(page.getByTestId('confirm')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('confirm')).toHaveCount(0);
  expect((await readSave(page)).best[first.id]).toBeTruthy();
  await page.getByTestId('reset').click();
  await page.getByTestId('confirm-yes').click();
  await expect(page.getByRole('status')).toContainText('Progress deleted.');
  expect((await readSave(page)).best).toEqual({});
  await page.getByTestId('nav-select').click();
  await expect(page.getByTestId(`level-${LEVELS[1]!.id}`)).toBeDisabled();
});

test('text that arrives without a key press (paste, input events) is ignored', async ({ page }) => {
  await openLevel(page, first.id);
  const doc = () => page.evaluate(() => (window as any).__gameView.state.doc.toString());
  await page.keyboard.insertText('xyz');
  expect(await doc()).toBe(first.text.join(String.fromCharCode(10)));
  await page.keyboard.press('i');
  await page.keyboard.insertText('xyz');
  expect(await doc()).toBe(first.text.join(String.fromCharCode(10)));
  await page.keyboard.press('V');
  await expect(page.locator('.cm-content')).toHaveText('I like V.');
  await expect(page.getByTestId('key-count')).toHaveText('2');
});

test('an edit level does not finish while still in Insert mode', async ({ page }) => {
  const i = idx('obj-word');
  await unlockLevels(page, i);
  await openLevel(page, LEVELS[i]!.id);
  // caw deletes the same text as daw, but leaves Insert mode on.
  await pressKeys(page, ['c', 'i', 'w', 'd', 'o', 'g', '<Esc>', 'f', 'b', 'c', 'a', 'w']);
  await expect(page.getByTestId('mode')).toHaveText('-- INSERT --');
  await page.waitForTimeout(800);
  await expect(page.getByTestId('result')).toHaveCount(0);
  await pressKeys(page, ['<Esc>']);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('result-keys')).toHaveText('13 keys');
});

test('targets on empty lines are drawn', async ({ page }) => {
  const i = idx('paragraphs');
  await unlockLevels(page, i);
  await openLevel(page, LEVELS[i]!.id);
  const marks = page.locator('.cm-goal-empty');
  await expect(marks).toHaveCount(3);
  const first = page.locator('.cm-goal-empty.cm-goal-current[data-goal="1"]');
  await expect(first).toBeVisible();
  const box = await first.boundingBox();
  expect(box!.width).toBeGreaterThan(4);
  await page.screenshot({ path: 'test-results/empty-line-targets.png' });
  await pressKeys(page, ['}', '}']);
  await expect(page.locator('.cm-goal-empty.cm-goal-done')).toHaveCount(1);
  await expect(page.locator('.cm-goal-empty.cm-goal-current')).toHaveAttribute('data-goal', '2');
});

test('if a screen cannot load (old files after an update), the game reloads once and then explains', async ({ page, errors }) => {
  await page.route(/\/src\/ui\/GameScreen\.tsx|\/assets\/PlayPage-[^/]*\.js/, (route) => route.fulfill({ status: 404, body: 'gone' }));
  await page.goto('/');
  const first = LEVELS[0]!;
  // First failure: reload to pick up the new version (the address keeps the level).
  const reloaded = page.waitForEvent('load');
  await clickLevel(page, `level-${first.id}`);
  await reloaded;
  await expect(page).toHaveURL(new RegExp(`/levels/${first.id}$`));
  // Still failing after the reload: a calm message instead of a blank page.
  await expect(page.getByTestId('error')).toContainText('Your progress is saved');
  await page.getByRole('button', { name: 'Back to home' }).click();
  await expect(page.getByTestId('level-select')).toBeVisible();
  // The failed loads are expected here.
  errors.length = 0;
});

test('text size can be changed and is kept after a reload', async ({ page }) => {
  await page.goto('/profile/settings');
  const size = () => page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.fontSize = 'var(--font-size-editor)';
    const sizes = { text: parseFloat(getComputedStyle(document.body).fontSize), editor: parseFloat(getComputedStyle(probe).fontSize) };
    probe.remove();
    return sizes;
  });
  await expect(page.getByTestId('text-size-m')).toHaveAttribute('aria-pressed', 'true');
  const middle = await size();
  await page.getByTestId('text-size-l').click();
  await expect(page.getByTestId('text-size-l')).toHaveAttribute('aria-pressed', 'true');
  const large = await size();
  expect(large.text).toBeGreaterThan(middle.text);
  expect(large.editor).toBeGreaterThan(middle.editor);
  await page.reload();
  // The app starts after the language loads: wait for the page.
  await expect(page.getByTestId('text-size-l')).toHaveAttribute('aria-pressed', 'true');
  expect(await size()).toEqual(large);
  await page.getByTestId('nav-select').click();
  await clickLevel(page, `level-${LEVELS[0]!.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  expect(await page.locator('.cm-content').evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBe(large.editor);
  // Progress is a separate key: changing the size never touches it.
  const progress = (await page.evaluate(() => localStorage.getItem('vim-path-coach/save'))) ?? '';
  expect(progress).not.toContain('textSize');
  expect(JSON.parse(progress || '{"records":[]}').records).toEqual([]);
});

test('a player who does not press anything for a while reads that there is a hint', async ({ page }) => {
  const level = LEVELS.find((l) => l.id === 'cgn-dot')!;
  await page.clock.install();
  await unlockLevels(page, LEVELS.indexOf(level));
  await openLevel(page, level.id);
  await page.clock.runFor(30_000);
  await expect(page.getByTestId('stuck')).toHaveCount(0);
  await page.clock.runFor(15_000);
  await expect(page.getByTestId('stuck')).toContainText('F4');
  // Any key takes it away, and the wait starts over.
  await page.keyboard.press('l');
  await expect(page.getByTestId('stuck')).toHaveCount(0);
  // One hint seen, still no idea: there is another one.
  await page.keyboard.press('F4');
  await page.clock.runFor(41_000);
  await expect(page.getByTestId('stuck')).toBeVisible();
});

test('after many keys without a hint, the game mentions F4 and F2', async ({ page }) => {
  const level = LEVELS.find((l) => l.id === 'move-w-b')!;
  await unlockLevels(page, LEVELS.indexOf(level));
  await openLevel(page, level.id);
  const n = Math.max(level.recommended.keys.length * 3, level.recommended.keys.length + 15);
  await expect(page.getByTestId('stuck')).toHaveCount(0);
  // Wander without finishing: l then h, again and again.
  for (let i = 0; i < n; i++) await page.keyboard.press(i % 2 ? 'h' : 'l');
  await expect(page.getByTestId('stuck')).toContainText('F4');
  await page.keyboard.press('F4');
  await expect(page.getByTestId('stuck')).toHaveCount(0);
});


test(':s is checked by its form, counts every key, and u undoes it', async ({ page }) => {
  const i = idx('sub-s');
  await unlockLevels(page, i);
  await openLevel(page, LEVELS[i]!.id);
  const line = page.locator('.cm-line').nth(1);
  // :%s is not open in this level: the change is blocked with a hint.
  await pressKeys(page, [...':%s/true/off/', '<CR>']);
  await expect(page.getByTestId('hint')).toContainText('not used here');
  await expect(line).toContainText('debug = true');
  await pressKeys(page, ['<Esc>', ...':s/4/8/', '<CR>']);
  await expect(line).toContainText('workers = 8');
  await pressKeys(page, ['u']);
  await expect(line).toContainText('workers = 4');
  await pressKeys(page, [...':s/true/off/', '<CR>']);
  await expect(page.getByTestId('result')).toBeVisible();
});

test('recording a macro shows under the editor until q stops it', async ({ page }) => {
  const i = idx('macro-q');
  await unlockLevels(page, i);
  await openLevel(page, LEVELS[i]!.id);
  await pressKeys(page, ['q', 'a']);
  // codemirror-vim shows it where Vim does, below the text.
  const panel = page.locator('.cm-panels');
  await expect(panel).toContainText('recording @a');
  await pressKeys(page, [...'I"', '<Esc>', ...'A",', '<Esc>', 'j']);
  await expect(panel).toContainText('recording @a');
  await pressKeys(page, ['q']);
  await expect(page.getByText('recording @a')).toHaveCount(0);
  await pressKeys(page, ['@', 'a', '@', '@']);
  await expect(page.getByTestId('result')).toBeVisible();
});

test('Visual mode: the status bar says so, closed keys are blocked, and u undoes the whole change', async ({ page }) => {
  const i = idx('visual-v');
  await unlockLevels(page, i);
  await openLevel(page, LEVELS[i]!.id);
  await pressKeys(page, ['v']);
  await expect(page.getByTestId('mode')).toHaveText('-- VISUAL --');
  // A selection is drawn.
  await pressKeys(page, ['e']);
  await expect(page.locator('.cm-selectionBackground').first()).toBeVisible();
  // `}` is not open in this level.
  await pressKeys(page, ['}']);
  await expect(page.getByTestId('hint')).toContainText('}');
  await pressKeys(page, ['j', 'd']);
  await expect(page.getByTestId('mode')).toHaveText('-- NORMAL --');
  await expect(page.locator('.cm-line')).toHaveCount(1);
  await pressKeys(page, ['u']);
  await expect(page.locator('.cm-line')).toHaveCount(2);
  await expect(page.locator('.cm-line').first()).toHaveText('Keep this part, remove from here');
  await pressKeys(page, ['V']);
  await expect(page.getByTestId('mode')).toHaveText('-- VISUAL LINE --');
  await pressKeys(page, ['<Esc>', ...'vjbhd']);
  await expect(page.getByTestId('result')).toBeVisible();
});

test('a jump leaves a short trail, the first use of the new command is explained, and the result shows the h j k l cost', async ({ page }) => {
  const level = LEVELS[idx('move-w-b')]!;
  await unlockLevels(page, idx('move-w-b'));
  await openLevel(page, level.id);
  await page.keyboard.press('w');
  // The text the cursor passed over lights up, then fades.
  await expect(page.getByTestId('trail')).toHaveCount(1);
  await expect(page.getByTestId('trail')).toHaveCount(0, { timeout: 2000 });
  await expect(page.getByTestId('first-use')).toContainText('First w: next word');
  // A one-letter step leaves no trail.
  await page.keyboard.press('l');
  await page.waitForTimeout(50);
  await expect(page.getByTestId('trail')).toHaveCount(0);
  await page.keyboard.press('h');
  await pressKeys(page, level.recommended.keys.slice(1));
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('naive-keys')).toContainText('With only h j k l this takes');
  await expect(page.getByTestId('naive-keys')).toContainText('You saved');
});

test('editing levels compare with h j k l, x and i', async ({ page }) => {
  const level = LEVELS.find((l) => l.kind === 'edit' && (naiveKeys(l)?.keys ?? 0) > l.recommended.keys.length)!;
  await unlockLevels(page, idx(level.id));
  await openLevel(page, level.id);
  await pressKeys(page, level.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('naive-keys')).toContainText('Only h j k l, x, i');
  await expect(page.getByTestId('naive-keys')).toContainText(`${naiveKeys(level)!.keys} keys`);
});

test('cgn then . changes each match in turn; a slower path gets a coach tip naming gn', async ({ page }) => {
  const level = LEVELS[idx('cgn-dot')]!;
  await unlockLevels(page, idx('cgn-dot'));
  await openLevel(page, level.id);
  await pressKeys(page, ['*', 'c', 'g', 'n', ...'entry', '<Esc>']);
  await expect(page.locator('.cm-content')).toContainText('use(entry);');
  await expect(page.locator('.cm-content')).toContainText('let item');
  await pressKeys(page, ['.', '.']);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('result-keys')).toContainText('12');
  await page.screenshot({ path: 'test-results/cgn-result.png', fullPage: true });
  // The rename-style path with n is longer, and the coach says what gn does.
  await page.goto(`/levels/${level.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, ['c', 'i', 'w', ...'entry', '<Esc>', 'j', 'b', '.', 'j', '.']);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('coach-why')).toContainText('gn');
});

test('deleting and then typing gets a coach tip for c + motion', async ({ page }) => {
  const level = LEVELS[idx('op-change')]!;
  await unlockLevels(page, idx('op-change'));
  await openLevel(page, level.id);
  await pressKeys(page, ['w', 'd', 'w', 'i', ...'color', '<Space>', '<Esc>', 'f', 'r', 'd', 'w', 'i', ...'blue', '<Esc>']);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('coach-tip')).toContainText('You deleted and then started typing with dwi');
  await expect(page.getByTestId('coach-tip')).toContainText('You did this 2 times.');
  await page.screenshot({ path: 'test-results/coach-delete-then-type.png', fullPage: true });
});

test('on an edit level the coach names the line that cost the most extra keys', async ({ page }) => {
  await unlockLevels(page, idx('again-count-dot'));
  await openLevel(page, 'again-count-dot');
  await pressKeys(page, ['c', 'w', ...'none', '<Esc>', '+', 'f', '1', 'c', '3', 'w', ...'none', '<Esc>']);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('coach-tip')).toContainText('To change line 2, you used 11 keys');
  await expect(page.getByTestId('coach-tip')).toContainText('jF13.');
  await page.screenshot({ path: 'test-results/coach-edit-line.png', fullPage: true });
});
