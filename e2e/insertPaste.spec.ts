import { test, expect, pressKeys, unlockLevels, openLevel } from './fixtures';
import { LEVELS } from '../src/levels';
import { parseKeys } from '../src/core/keys';

// Stage 38: Ctrl-r while typing, and J. Each harness case was run in Vim 9.1.
test('Ctrl-r pastes while typing, with real keys', async ({ page }) => {
  await unlockLevels(page, LEVELS.findIndex((l) => l.id === 'insert-paste'));
  await openLevel(page, 'insert-paste');
  await pressKeys(page, parseKeys('y$jjA<Space><C-r>'));
  await expect(page.getByTestId('mode')).toContainText('INSERT');
  // A register that is not taught here is refused, and Esc gives up only the paste.
  await pressKeys(page, ['z']);
  await expect(page.getByTestId('key-count')).toHaveText('7');
  await pressKeys(page, ['<Esc>']);
  await expect(page.getByTestId('mode')).toContainText('INSERT');
  await pressKeys(page, parseKeys('<C-r>0<Space>is<Space>on<Space>its<Space>way<Esc>'));
  await expect(page.getByTestId('result')).toBeVisible();
});

test('Ctrl-r while typing and J end as in Vim', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const names = ['alpha beta', 'one two', 'x'];
  const gaps = ['f(', '  a,', '', '  )', 'end'];
  for (const [text, line, ch, keys, result, cursor] of [
    [names, 0, 0, 'yiwA <C-r>0 <C-r>0<Esc>', ['alpha beta alpha alpha', 'one two', 'x'], [0, 21]],
    [names, 0, 0, 'yiwjciw<C-r>0<Esc>j.', ['alpha beta', 'alpha two', 'alpha'], [2, 4]],
    // `.` types the same letters again, as Vim does; it does not paste anew.
    [names, 0, 0, 'ciw"<C-r>""<Esc>j0.', ['"alpha" beta', '"alpha" two', 'x'], [1, 6]],
    [names, 0, 0, 'yiwA<C-r>0<Esc>u', names, [0, 9]],
    [gaps, 0, 0, 'J', ['f( a,', '', '  )', 'end'], [0, 2]],
    [gaps, 1, 2, 'J', ['f(', '  a,', '  )', 'end'], [1, 3]],
    [gaps, 1, 0, '3J', ['f(', '  a,)', 'end'], [1, 4]],
    [gaps, 2, 0, 'J', ['f(', '  a,', ')', 'end'], [2, 0]],
    [gaps, 4, 1, 'J', gaps, [4, 1]],
  ] as [string[], number, number, string, string[], [number, number]][]) {
    const frames = await page.evaluate(
      ([setup, k]) => (window as any).record(setup, k),
      [{ text, start: { line, ch }, editable: true }, parseKeys(keys.replace(/ /g, '<Space>'))] as const,
    );
    expect.soft(frames.at(-1).text, keys).toEqual(result);
    expect.soft(frames.at(-1).cursor, keys).toEqual({ line: cursor[0], ch: cursor[1] });
  }
});
