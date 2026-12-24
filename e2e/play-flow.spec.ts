import { devtools, allowClipboard, clickLevel, test, expect, openLevel, pressKeys, readSave, unlockLevels } from './fixtures';
import { parseKeys } from '../src/core/keys';
import { LEVELS } from '../src/levels';
import { SANDBOX_TEXTS } from '../src/levels/sandbox';

const first = LEVELS[0]!;
const exLevel = LEVELS.find((l) => l.kind === 'edit' && l.allowed.includes(':s'))!;
const upTo = (id: string) => LEVELS.findIndex((l) => l.id === id) + 1;

test('leaving right after the last key keeps the finish and does not pull the player back to the result', async ({ page }) => {
  await page.goto('/');
  await clickLevel(page, `level-${first.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, first.recommended.keys);
  await page.goBack();
  await expect(page.getByTestId('continue')).toBeVisible();
  await page.waitForTimeout(900);
  await expect(page.getByTestId('result')).toHaveCount(0);
  const save = await readSave(page);
  expect(save.best[first.id]?.stars).toBe(3);
});

test('F2 right after the last key starts over and stays there; the finish is saved', async ({ page }) => {
  await openLevel(page, first.id);
  await pressKeys(page, first.recommended.keys);
  await page.keyboard.press('F2');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await page.waitForTimeout(900);
  await expect(page.getByTestId('result')).toHaveCount(0);
  await expect(page.getByTestId('key-count')).toHaveText('0');
  expect((await readSave(page)).best[first.id]?.stars).toBe(3);
});

test('free practice: :wq does not finish anything', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await page.goto('/practice/0');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, [':', 'w', 'q', '<CR>']);
  await page.waitForTimeout(900);
  await expect(page.getByTestId('result')).toHaveCount(0);
  await expect(page.getByTestId('goal-progress')).toHaveText('No goal, no score');
  await pressKeys(page, ['x', ':', 'w', 'q', '<CR>']);
  await expect(page.getByTestId('hint')).not.toContainText('target');
  expect((await readSave(page)).records ?? []).toEqual([]);
});

test('holding F2 restarts once and holding F4 shows one hint', async ({ page }) => {
  await openLevel(page, first.id);
  await page.keyboard.down('F4');
  await page.keyboard.down('F4');
  await page.keyboard.up('F4');
  await expect(page.getByTestId('hints')).toBeVisible();
  await expect(page.getByTestId('hint-button')).toBeEnabled();
  await page.keyboard.press(first.recommended.keys[0]!);
  await page.keyboard.down('F2');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  const attempts = () => page.evaluate(() => (history.state as any).screen.attempt as number);
  const n = await attempts();
  await page.keyboard.down('F2');
  await page.keyboard.down('F2');
  await page.waitForTimeout(100);
  expect(await attempts()).toBe(n);
  await page.keyboard.up('F2');
});

test('R held on the result screen does not play into the new try', async ({ page }) => {
  const l = LEVELS.find((x) => x.newCommands.some((c) => c.keys === 'r'))!;
  await unlockLevels(page, upTo(l.id));
  await openLevel(page, l.id);
  await pressKeys(page, l.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.keyboard.down('r');
  await expect(page.locator('.cm-content')).toBeFocused();
  for (let i = 0; i < 4; i++) await page.keyboard.down('r');
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await page.keyboard.up('r');
  await page.keyboard.down('r');
  await expect(page.getByTestId('key-count')).toHaveText('1');
  await page.keyboard.up('r');
});

test('on the result screen Enter and Space work on the focused link or fold, not as shortcuts', async ({ page }) => {
  await openLevel(page, first.id);
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  // By name: "the first fold" may change, because the leaderboard comes in when it has loaded.
  const fold = page.getByTestId('feedback');
  await fold.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(fold).toHaveAttribute('open', '');
  await page.keyboard.press('Space');
  await expect(fold).not.toHaveAttribute('open', '');
  await page.getByTestId('nav-profile').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/profile$/);
});

test('paste and shortcut deletes do not change the : line: only counted keys do', async ({ page, context }) => {
  await allowClipboard(context);
  await unlockLevels(page, upTo(exLevel.id));
  await openLevel(page, exLevel.id);
  await page.evaluate(() => navigator.clipboard.writeText('PASTED'));
  await pressKeys(page, [':', 's', '/', 'a']);
  const input = page.locator('.cm-vim-panel input');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(input).toHaveValue('s/a');
  await page.keyboard.press('ControlOrMeta+Backspace');
  await expect(input).toHaveValue('s/a');
  await pressKeys(page, ['b', '<BS>']);
  await expect(input).toHaveValue('s/a');
  await expect(page.getByTestId('key-count')).toHaveText('6');
});

test('an input method does not write into the : line', async ({ page }) => {
  await unlockLevels(page, upTo(exLevel.id));
  await openLevel(page, exLevel.id);
  await pressKeys(page, [':', 's', '/', 'a']);
  const input = page.locator('.cm-vim-panel input');
  const cdp = await devtools(page);
  await cdp.send('Input.imeSetComposition', { text: 'ni', selectionStart: 2, selectionEnd: 2 });
  await cdp.send('Input.insertText', { text: '你' });
  await expect(input).toHaveValue('s/a');
  await expect(page.getByTestId('hint')).toContainText('input method was on');
  await pressKeys(page, ['b']);
  await expect(input).toHaveValue('s/ab');
});

test('keys go to the end of the : line, after a click in it or select all', async ({ page }) => {
  await unlockLevels(page, upTo(exLevel.id));
  await openLevel(page, exLevel.id);
  await pressKeys(page, [':', 's', '/', 'a']);
  const input = page.locator('.cm-vim-panel input');
  await input.click({ position: { x: 1, y: 5 } });
  await pressKeys(page, ['b']);
  await expect(input).toHaveValue('s/ab');
  await page.keyboard.press('ControlOrMeta+a');
  await pressKeys(page, ['c']);
  await expect(input).toHaveValue('s/abc');
});

test('a click beside the editor does not close the : line without a key', async ({ page }) => {
  await unlockLevels(page, upTo(exLevel.id));
  await openLevel(page, exLevel.id);
  await pressKeys(page, [':', 's']);
  await page.locator('#mission-h').click();
  await page.waitForTimeout(100);
  await expect(page.getByTestId('mode')).toHaveText('-- COMMAND --');
  await expect(page.locator('.cm-vim-panel input')).toBeFocused();
  await pressKeys(page, ['<Esc>']);
  await expect(page.getByTestId('mode')).toHaveText('-- NORMAL --');
  await expect(page.locator('.cm-content')).toBeFocused();
});

test('a command that finds nothing never breaks the result screen: di< after the last angle brackets', async ({ page }) => {
  const l = LEVELS.find((x) => x.newCommands.some((c) => c.keys === 'i<'))!;
  await unlockLevels(page, upTo(l.id));
  await openLevel(page, l.id);
  await pressKeys(page, ['j', '$', 'd', 'i', '<', 'k', '0']);
  await expect(page.locator('.cm-line').first()).toHaveText(l.text[0]!);
  await pressKeys(page, l.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('result-keys')).toContainText(String(l.recommended.keys.length + 7));
});

test('searching for ] } { - and < finds them, in the real editor', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const text = ['none', 'a[1] {b} (c) d-e <f> g.h'];
  for (const c of [']', '}', '{', '-', '<', '} .c']) {
    const query = [...c].map((k) => (k === ' ' ? '<Space>' : k));
    const end = await page.evaluate(
      ([t, q]) => (window as any).record({ text: t, start: { line: 0, ch: 0 }, editable: true }, ['/', ...q, '<CR>']).at(-1).cursor,
      [text, query] as const,
    );
    expect.soft(end, c).toEqual({ line: 1, ch: text[1]!.indexOf(c === '} .c' ? '} (c' : c) });
  }
});

test('a count before typing repeats all of it on Esc, in the game and in the replay', async ({ page, context }) => {
  await unlockLevels(page, LEVELS.length);
  const harness = await context.newPage();
  await harness.goto('/harness.html');
  await expect(harness).toHaveTitle('harness ready');
  await page.bringToFront();
  for (const [keys, lines] of [
    ['3i=<Esc>', ['===TODO']],
    ['3Aab<Esc>', ['TODOababab']],
    ['2onew<Esc>', ['TODO', 'new', 'new', SANDBOX_TEXTS[2]![1]!]],
  ] as const) {
    await page.goto('/practice/2');
    await expect(page.locator('.cm-content')).toBeFocused();
    await pressKeys(page, parseKeys(keys));
    for (const [i, line] of lines.entries()) await expect.soft(page.locator('.cm-line').nth(i), keys).toHaveText(line);
    const replay = await harness.evaluate(
      ([t, k]) => (window as any).record({ text: t, start: { line: 0, ch: 0 }, editable: true }, k).at(-1).text,
      [SANDBOX_TEXTS[2]!, parseKeys(keys)] as const,
    );
    expect.soft(replay.slice(0, lines.length), `replay of ${keys}`).toEqual(lines);
    // One u takes all of it back.
    await pressKeys(page, ['u']);
    await expect.soft(page.locator('.cm-line').first(), `${keys} then u`).toHaveText('TODO');
    await expect.soft(page.locator('.cm-line').nth(1), `${keys} then u`).toHaveText(SANDBOX_TEXTS[2]![1]!);
  }
});

test('. and macros repeat typing with its Backspaces, in the game and in the replay', async ({ page, context }) => {
  await unlockLevels(page, LEVELS.length);
  const harness = await context.newPage();
  await harness.goto('/harness.html');
  await expect(harness).toHaveTitle('harness ready');
  await page.bringToFront();
  const text = SANDBOX_TEXTS[2]!;
  for (const [keys, first, second] of [
    ['cwDONX<BS>E<Esc>j0.', 'DONE', 'DONE ] buy milk, eggs and bread'],
    ['A<BS>x<Esc>j.', 'TODx', '[ ] buy milk, eggs and breax'],
    ['qaAyz<BS>!<Esc>jq@a', 'TODOy!', '[ ] buy milk, eggs and bready!'],
    ['3iab<BS><Esc>', 'aaaTODO', text[1]!],
  ] as const) {
    await page.goto('/practice/2');
    await expect(page.locator('.cm-content')).toBeFocused();
    await pressKeys(page, parseKeys(keys));
    await expect.soft(page.locator('.cm-line').nth(0), keys).toHaveText(first);
    await expect.soft(page.locator('.cm-line').nth(1), keys).toHaveText(second);
    const replay = await harness.evaluate(
      ([t, k]) => (window as any).record({ text: t, start: { line: 0, ch: 0 }, editable: true }, k).at(-1).text,
      [text, parseKeys(keys)] as const,
    );
    expect.soft(replay.slice(0, 2), `replay of ${keys}`).toEqual([first, second]);
  }
});

test('leaving in the same moment as the finishing key stays on the page the player went to', async ({ page }) => {
  await unlockLevels(page, upTo('survive-undo'));
  await openLevel(page, 'survive-undo');
  await page.evaluate(() => {
    document.querySelector('.cm-content')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'u', code: 'KeyU', bubbles: true, cancelable: true }));
    history.pushState({}, '', '/');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  // Longer than the pause before the result screen.
  await page.waitForTimeout(1000);
  await expect(page.getByTestId('continue')).toBeVisible();
  await expect(page.getByTestId('result')).toHaveCount(0);
});
