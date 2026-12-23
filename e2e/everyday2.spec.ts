import { test, expect, pressKeys, unlockLevels, openLevel } from './fixtures';
import { LEVELS } from '../src/levels';
import { parseKeys } from '../src/core/keys';

// Stage 46: =, the clipboard and gv. Each harness case was run in Vim 9.1.
const open = async (page: Parameters<typeof openLevel>[0], id: string) => {
  await unlockLevels(page, LEVELS.findIndex((l) => l.id === id));
  await openLevel(page, id);
};

test('the clipboard is shown, copying reaches the goal, and the real one stays alone', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__real = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => (window as any).__real.push(t), readText: async () => 'the real one' } });
  });
  await open(page, 'clip-copy');
  const clipboard = page.getByTestId('clipboard');
  await expect(clipboard).toContainText('lunch at 12?');
  await expect(page.getByTestId('target')).toContainText('then copy it to the clipboard');
  await pressKeys(page, parseKeys('=ip'));
  await expect(page.getByTestId('goal-progress')).toContainText('Now copy it');
  // A plain y is not enough, and neither is one line.
  await pressKeys(page, parseKeys('yip"+yy'));
  await expect(clipboard).toContainText('function area(w, h) {');
  await expect(page.getByTestId('result')).toHaveCount(0);
  await pressKeys(page, parseKeys('"+yip'));
  await expect(page.getByTestId('result')).toBeVisible();
  expect(await page.evaluate(() => (window as any).__real)).toEqual([]);
});

test('copying first and straightening after does not finish: the copy is crooked', async ({ page }) => {
  await open(page, 'clip-copy');
  await pressKeys(page, parseKeys('"+yip=ip'));
  await expect(page.getByTestId('goal-progress')).toContainText('Now copy it');
  await expect(page.getByTestId('result')).toHaveCount(0);
});

test('the clipboard pastes in Normal and Insert mode; other registers stay closed', async ({ page }) => {
  await open(page, 'clip-paste');
  await pressKeys(page, parseKeys('"a'));
  await expect(page.getByTestId('key-count')).toHaveText('1');
  await pressKeys(page, parseKeys('<Esc>jf\'"+p'));
  await expect(page.getByTestId('result')).toBeVisible();
});

test('=, gv and pasting over a selection end like Vim', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const code = ['f(a) {', 'x(a);', '      if (a) {', 'y();', '  }', '    }'];
  const straight = ['f(a) {', '  x(a);', '  if (a) {', '    y();', '  }', '}'];
  const three = ['c = 1;', 'b = 2;', 'a = 3;', 'end'];
  const cases: [string[], number, string, string[], [number, number]][] = [
    [code, 0, 'gg=G', straight, [0, 0]],
    [code, 3, '=i{', [...code.slice(0, 3), '        y();', ...code.slice(4)], [3, 8]],
    [code, 1, '==', [code[0]!, '  x(a);', ...code.slice(2)], [1, 2]],
    [code, 1, 'Vj=', [code[0]!, '  x(a);', '  if (a) {', ...code.slice(3)], [1, 2]],
    [code, 1, '=ipu', code, [1, 0]],
    [three, 0, 'Vjj:sort<CR>gvd', ['end'], [0, 0]],
    [three, 0, 'Vj:s/=/is<CR>gvrx', ['xxxxxxx', 'xxxxxxx', 'a = 3;', 'end'], [0, 0]],
    [three, 0, 'V<Esc>gvrx', ['xxxxxx', 'b = 2;', 'a = 3;', 'end'], [0, 0]],
    [three, 1, 'V"+p', ['c = 1;', 'one', 'two', 'a = 3;', 'end'], [1, 0]],
  ];
  for (const [text, line, keys, end, at] of cases) {
    const last = await page.evaluate(([s, k]) => (window as any).record(s, k).at(-1), [{ text, start: { line, ch: 0 }, editable: true, clipboard: 'one\ntwo\n' }, parseKeys(keys)] as const);
    expect.soft(last.text, keys).toEqual(end);
    expect.soft([last.cursor.line, last.cursor.ch], keys).toEqual(at);
  }
});

test('a replacement that worked shows no red message', async ({ page }) => {
  await open(page, 'select-again');
  await pressKeys(page, parseKeys('Vj:s/tea/tee/<CR>'));
  await expect(page.locator('.cm-content')).toContainText('tee');
  await expect(page.locator('.cm-vim-message')).toHaveCount(0);
  await pressKeys(page, parseKeys('Vj:s/zzz/a/<CR>'));
  await expect(page.locator('.cm-vim-message')).toHaveText('E486: Pattern not found: zzz');
});

test(':g and :v end like Vim, and & stands for what was found', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const log = ['ok a', 'BAD b', '  ok c', '  BAD d', 'ok e'];
  const cases: [number, string, string[], [number, number]][] = [
    [4, ':g/BAD/d<CR>', ['ok a', '  ok c', 'ok e'], [2, 0]],
    [0, ':v/BAD/d<CR>', ['BAD b', '  BAD d'], [1, 2]],
    [0, ':g!/BAD/d<CR>', ['BAD b', '  BAD d'], [1, 2]],
    [0, ':g/BAD/s/BAD/<&>/<CR>', ['ok a', '<BAD> b', '  ok c', '  <BAD> d', 'ok e'], [3, 2]],
    [0, ':%s/ok/$&\\&/<CR>', ['$ok& a', 'BAD b', '  $ok& c', '  BAD d', '$ok& e'], [4, 0]],
  ];
  for (const [line, keys, end, at] of cases) {
    const last = await page.evaluate(([s, k]) => (window as any).record(s, k).at(-1), [{ text: log, start: { line, ch: 0 }, editable: true }, parseKeys(keys)] as const);
    expect.soft(last.text, keys).toEqual(end);
    expect.soft([last.cursor.line, last.cursor.ch], keys).toEqual(at);
  }
});

test('the question of :s///c shows the new text as it was typed', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await page.goto('/levels/task-https?task=1');
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, parseKeys(':%s/tp/&s/c<CR>'));
  await expect(page.locator('.cm-vim-panel')).toContainText('replace with &s');
});
