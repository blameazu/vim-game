import { test, expect, pressKeys, unlockLevels, openLevel } from './fixtures';
import { LEVELS } from '../src/levels';
import { parseKeys } from '../src/core/keys';

// Stage 38: `:s` that asks, and `:` on a selection. Each harness case was run in Vim 9.1.
const open = async (page: Parameters<typeof openLevel>[0], id: string) => {
  await unlockLevels(page, LEVELS.findIndex((l) => l.id === id));
  await openLevel(page, id);
};

test('Vim asks at every match, and only answers count as keys', async ({ page }) => {
  await open(page, 'replace-rest');
  await pressKeys(page, parseKeys(':%s/Old/New/gc<CR>'));
  await expect(page.getByTestId('mode')).toContainText('CONFIRM');
  await expect(page.locator('.cm-vim-panel')).toContainText('replace with New (y/n/a/q/l)');
  await pressKeys(page, ['x']);
  await expect(page.getByTestId('key-count')).toHaveText('15');
  await pressKeys(page, ['n', 'a']);
  await expect(page.getByTestId('result')).toBeVisible();
});

test('a selection starts the : line, and u takes a whole replacement back', async ({ page }) => {
  await open(page, 'select-replace');
  await pressKeys(page, parseKeys('Vj:'));
  await expect(page.locator('.cm-vim-panel input')).toHaveValue("'<,'>");
  await pressKeys(page, parseKeys('s/,/;/g<CR>u'));
  await expect(page.getByTestId('mode')).toContainText('NORMAL');
  await pressKeys(page, parseKeys('Vjj:s/,/;/g<CR>'));
  await expect(page.getByTestId('result')).toBeVisible();
});

test('hints for : and a selection, and for a small i in a block', async ({ page }) => {
  await open(page, 'select-sort');
  const hint = page.getByTestId('hint');
  await pressKeys(page, parseKeys(':sort<CR>'));
  await expect(hint).toContainText('Select them with V first');

  await openLevel(page, 'select-replace');
  await pressKeys(page, parseKeys('Vjj:%s/,/;/g<CR>'));
  await expect(hint).toContainText('Leave out the %');
  // The prompt stays open, so the % can be taken out.
  await pressKeys(page, parseKeys('<BS><BS><BS><BS><BS><BS><BS><BS>s/,/;/g<CR>'));
  await expect(page.getByTestId('result')).toBeVisible();

  await openLevel(page, 'ctrl-block-insert');
  await pressKeys(page, parseKeys('<C-v>jjji/'));
  await expect(hint).toContainText('press capital I');
  await pressKeys(page, parseKeys('<Esc>'));
});

test('replacing, sorting and :norm end as in Vim', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const cats = ['cat catalog cat', '  cat cat', 'concat', 'end'];
  for (const [line, ch, keys, text, cursor] of [
    [0, 4, ':%s/cat/dog/gc<CR>yyyyyy', ['dog dogalog dog', '  dog dog', 'condog', 'end'], [2, 0]],
    [0, 4, ':%s/cat/dog/gc<CR>ynnnnn', ['dog catalog cat', '  cat cat', 'concat', 'end'], [2, 3]],
    [0, 4, ':%s/cat/dog/gc<CR>na', ['cat dogalog dog', '  dog dog', 'condog', 'end'], [2, 0]],
    [0, 4, ':%s/cat/dog/gc<CR>nyl', ['cat dogalog dog', '  cat cat', 'concat', 'end'], [0, 0]],
    [0, 4, ':%s/cat/dog/gc<CR>y<Esc>', ['dog catalog cat', '  cat cat', 'concat', 'end'], [0, 4]],
    // Without g only the first match of a line is asked about.
    [0, 4, ':%s/cat/dog/c<CR>nyn', ['cat catalog cat', '  dog cat', 'concat', 'end'], [2, 3]],
    [1, 4, 'Vj:d<CR>', ['cat catalog cat', 'end'], [1, 0]],
    [1, 4, 'Vk:s/zz/a/<CR>', cats, [0, 4]],
    [1, 4, 'Vj:<Esc>', cats, [1, 0]],
    [1, 4, 'V:sort<CR>', cats, [1, 0]],
    [1, 4, 'Vk:norm A<lt>br><CR>', ['cat catalog cat<br>', '  cat cat<br>', 'concat', 'end'], [1, 12]],
  ] as [number, number, string, string[], [number, number]][]) {
    const typed = keys.split('<lt>').flatMap((part, i) => [...(i ? ['<'] : []), ...parseKeys(part)]);
    const frames = await page.evaluate(
      ([setup, k]) => (window as any).record(setup, k),
      [{ text: cats, start: { line, ch }, editable: true }, typed] as const,
    );
    expect.soft(frames.at(-1).text, keys).toEqual(text);
    expect.soft(frames.at(-1).cursor, keys).toEqual({ line: cursor[0], ch: cursor[1] });
    expect.soft(frames.at(-1).mode, keys).toBe('normal');
  }
});
