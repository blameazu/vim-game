import { allowClipboard, test, expect, openLevel, pressKeys, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';
import { parseKeys } from '../src/core/keys';

// Small ways the editor could differ from Vim, from the motion model or from the score check.

const open = async (page: Parameters<typeof openLevel>[0], id: string) => {
  await unlockLevels(page, LEVELS.findIndex((l) => l.id === id));
  await openLevel(page, id);
};

test('* pressed inside a word does not count a target at the start of that word', async ({ page }) => {
  await open(page, 'star');
  // On the first target's word, two letters in; * goes on to the second target.
  await pressKeys(page, parseKeys('jjj'));
  await expect(page.getByTestId('goal-progress')).toHaveText('Target 1 of 3');
  await pressKeys(page, ['*']);
  await expect(page.getByTestId('goal-progress')).toHaveText('Target 1 of 3');
  await pressKeys(page, parseKeys('nnn'));
  await expect(page.getByTestId('goal-progress')).toHaveText('Target 2 of 3');
});

const cursor = (page: Parameters<typeof openLevel>[0]) =>
  page.evaluate(() => {
    const view = (window as any).__gameView;
    const head = view.state.selection.main.head;
    const line = view.state.doc.lineAt(head);
    return `${line.number}:${head - line.from}`;
  });

test('a search that is given up or left empty does not change what n looks for', async ({ page }) => {
  await open(page, 'search');
  await pressKeys(page, parseKeys('/re<Esc>n'));
  expect(await cursor(page)).toBe('1:0');
  await pressKeys(page, parseKeys('/re<BS><BS><BS>n'));
  expect(await cursor(page)).toBe('1:0');
  await pressKeys(page, parseKeys('/user<CR>'));
  expect(await cursor(page)).toBe('2:8');
  // An empty prompt searches for the last pattern again, not for the letters taken back.
  await pressKeys(page, parseKeys('/if<BS><BS><CR>'));
  expect(await cursor(page)).toBe('2:18');
});

test('brackets in / and :s patterns are plain text, as in Vim', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'search');
  await pressKeys(page, parseKeys('/user)<CR>'));
  expect(await cursor(page)).toBe('3:7');
  await openLevel(page, 'sub-all');
  await pressKeys(page, parseKeys(':%s/sum(/total(/<CR>'));
  await expect(page.locator('.cm-line').first()).toHaveText('function total(arr) {');
  await openLevel(page, 'global-delete');
  await pressKeys(page, parseKeys(':g/debug(/d<CR>'));
  await expect(page.locator('.cm-line')).toHaveCount(6);
});

test('G and gg with a count past the last line go to its first letter', async ({ page }) => {
  await open(page, 'jump-challenge');
  await pressKeys(page, parseKeys('28G'));
  expect(await cursor(page)).toBe('12:8');
  await pressKeys(page, parseKeys('gg99gg'));
  expect(await cursor(page)).toBe('12:8');
});

test('a macro can hold a : command', async ({ page }) => {
  await open(page, 'macro-challenge');
  await pressKeys(page, parseKeys('qa:s/a/4/<CR>j'));
  await pressKeys(page, parseKeys('q2@a'));
  await expect(page.locator('.cm-line')).toHaveText(['Lovel4ce Ada', 'Hopper Gr4ce', 'Turing 4lan', 'Ritchie Dennis', 'Liskov Barbara']);
  await expect(page.getByTestId('mode')).toHaveText('-- NORMAL --');
  expect(await cursor(page)).toMatch(/^4:/);
});

test('a q to find or replace with does not end a recording', async ({ page }) => {
  await open(page, 'macro-challenge');
  await pressKeys(page, parseKeys('qarqjq@a'));
  await expect(page.locator('.cm-line')).toHaveText(['qovelace Ada', 'qopper Grace', 'Turing Alan', 'Ritchie Dennis', 'Liskov Barbara']);
  expect(await cursor(page)).toBe('3:0');
});

test('a count before an Insert command repeats the typed text', async ({ page }) => {
  await open(page, 'macro-challenge');
  const first = page.locator('.cm-line').first();
  await pressKeys(page, parseKeys('3iab<Esc>'));
  await expect(first).toHaveText('abababLovelace Ada');
  await pressKeys(page, parseKeys('u'));
  await expect(first).toHaveText('Lovelace Ada');
  await pressKeys(page, parseKeys('2ohi<Esc>'));
  await expect(page.locator('.cm-line')).toHaveText(['Lovelace Ada', 'hi', 'hi', 'Hopper Grace', 'Turing Alan', 'Ritchie Dennis', 'Liskov Barbara']);
});

test('. repeats typed text without the letters taken back', async ({ page }) => {
  await open(page, 'macro-challenge');
  await pressKeys(page, parseKeys('ihex<BS>y<Esc>j0.'));
  await expect(page.locator('.cm-line')).toHaveText(['heyLovelace Ada', 'heyHopper Grace', 'Turing Alan', 'Ritchie Dennis', 'Liskov Barbara']);
});

test('the recorder (replays, coach) types counts and Backspace like the live game', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const last = (keys: string) =>
    page.evaluate((k) => (window as any).record({ text: ['foo', 'bar'], start: { line: 0, ch: 0 }, editable: true }, k).at(-1).text, parseKeys(keys));
  expect(await last('3iab<Esc>')).toEqual(['abababfoo', 'bar']);
  expect(await last('ihex<BS>y<Esc>j0.')).toEqual(['heyfoo', 'heybar']);
});

test('taking back a new last line with Backspace leaves no empty line behind', async ({ page }) => {
  await open(page, 'macro-challenge');
  const lines = ['Lovelace Ada', 'Hopper Grace', 'Turing Alan', 'Ritchie Dennis'];
  await pressKeys(page, parseKeys('GA<CR><BS>!'));
  await expect(page.locator('.cm-line')).toHaveText([...lines, 'Liskov Barbara!']);
  await pressKeys(page, parseKeys('<Esc>o<BS>?<Esc>'));
  await expect(page.locator('.cm-line')).toHaveText([...lines, 'Liskov Barbara!?']);
});

test('the Normal-mode cursor never stands past the last letter', async ({ page }) => {
  await open(page, 'macro-challenge');
  await pressKeys(page, parseKeys('Dp'));
  expect(await cursor(page)).toBe('1:11');
  // x deletes the letter under it.
  await pressKeys(page, parseKeys('x'));
  await expect(page.locator('.cm-line').first()).toHaveText('Lovelace Ad');
});

test(':s with nothing to look for says so and closes the prompt', async ({ page }) => {
  await open(page, 'sub-all');
  await pressKeys(page, parseKeys(':%s//x/g<CR>'));
  await expect(page.getByTestId('mode')).toHaveText('-- NORMAL --');
  await pressKeys(page, parseKeys('j'));
  expect(await cursor(page)).toBe('2:0');
});

test('@@ before any macro does nothing, and di< outside < > throws no error', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'macro-challenge');
  await pressKeys(page, parseKeys('xjyyk@@'));
  await expect(page.locator('.cm-line').first()).toHaveText('ovelace Ada');
  expect(await cursor(page)).toBe('1:0');
  await openLevel(page, 'obj-more-challenge');
  await pressKeys(page, parseKeys('di<'));
  await expect(page.getByTestId('mode')).toHaveText('-- NORMAL --');
});

test('text gets into the prompt only through counted keys', async ({ page, context }) => {
  await allowClipboard(context);
  await open(page, 'search');
  const prompt = page.locator('.cm-vim-panel input');
  await page.evaluate(() => navigator.clipboard.writeText('render'));
  await pressKeys(page, parseKeys('/u'));
  await page.keyboard.press('Control+v');
  await expect(prompt).toHaveValue('u');
  // What an input method commits arrives without a key.
  await page.keyboard.insertText('ser');
  await expect(prompt).toHaveValue('u');
  await page.keyboard.press('Control+a');
  await pressKeys(page, parseKeys('sr<BS>e'));
  await expect(prompt).toHaveValue('use');
  await expect(page.getByTestId('key-count')).toHaveText('6');
});

test('a click does not close the prompt', async ({ page }) => {
  await open(page, 'search');
  const prompt = page.locator('.cm-vim-panel input');
  await pressKeys(page, parseKeys('/us'));
  await page.locator('.mission').click();
  await page.locator('.cm-content').click();
  await expect(prompt).toBeFocused();
  await pressKeys(page, parseKeys('er<CR>'));
  expect(await cursor(page)).toBe('2:8');
});

test('a Mac keyboard that needs Option for } can use it', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }));
  await open(page, 'jump-challenge');
  await page.evaluate(() =>
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: '}', altKey: true, bubbles: true, cancelable: true })),
  );
  await expect(page.getByTestId('key-count')).toHaveText('1');
  expect(await cursor(page)).toBe('4:0');
});

test('p over a selection works at the end of the text, and with nothing copied', async ({ page }) => {
  await open(page, 'register-zero');
  await pressKeys(page, parseKeys('vp'));
  await expect(page.getByTestId('mode')).toHaveText('-- NORMAL --');
  // The fixture fails the test on any error the editor throws.
  await pressKeys(page, parseKeys('G$vbyvbp'));
  await expect(page.getByTestId('mode')).toHaveText('-- NORMAL --');
});

// What real Vim (9.1, autoindent, shiftwidth=2) does with the same text and keys.
const REAL_VIM: { name: string; cases: [text: string[], start: [number, number], keys: string, text: string[], cursor?: [number, number]][] }[] = [
  {
    name: 'a motion that goes nowhere cancels the operator',
    cases: [
      [['foo bar'], [0, 0], 'dfz', ['foo bar']],
      [['foo bar'], [0, 1], 'cfzx', ['fo bar']],
      [['foo bar'], [0, 0], 'gU;', ['foo bar']],
      [['foo bar'], [0, 0], 'd%', ['foo bar']],
      [['a', 'b'], [1, 0], 'dj', ['a', 'b']],
      [['a', 'b'], [0, 0], 'dk', ['a', 'b']],
    ],
  },
  {
    name: 'T and F do not find the letter in column 0 from column 0',
    cases: [
      [['foo'], [0, 0], 'Tf', ['foo'], [0, 0]],
      [['a b a b'], [0, 4], '3Fa', ['a b a b'], [0, 4]],
      [['a b a b'], [0, 4], 'Fa', ['a b a b'], [0, 0]],
    ],
  },
  {
    name: 'a bracket object outside brackets goes to the next pair, or does nothing',
    cases: ['()', '[]', '{}', '<>'].flatMap(([a, b]): [string[], [number, number], string, string[]][] => [
      [[`x a${a}b${b} c`], [0, 0], `di${a}`, [`x a${a}${b} c`]],
      [[`x a${a}b${b} c`], [0, 0], `da${b}`, ['x a c']],
      [['x', `a${a}b${b}`], [0, 0], `di${a}`, ['x', `a${a}${b}`]],
      [[`a${a}b${b} x`], [0, 5], `di${a}`, [`a${a}b${b} x`]],
    ]),
  },
  { name: 'd+ and d- take whole lines', cases: [[['one', 'two', 'three'], [0, 1], 'd+', ['three']], [['one', 'two', 'three'], [2, 1], 'd-', ['one']]] },
  {
    name: 'c and S on selected lines leave one line, with its indent',
    cases: [
      [['one', '  two', 'three'], [1, 3], 'Vcx<Esc>', ['one', '  x', 'three'], [1, 2]],
      [['one', 'two', 'three'], [0, 1], 'Vjcx<Esc>', ['x', 'three'], [0, 0]],
      [['one', 'two', 'three'], [0, 1], 'VjSx<Esc>', ['x', 'three'], [0, 0]],
      [['one', 'two', 'three'], [0, 1], 'vSx<Esc>', ['x', 'two', 'three'], [0, 0]],
      [['one', 'two', 'three'], [0, 1], 'vlcx<Esc>', ['ox', 'two', 'three'], [0, 1]],
    ],
  },
  {
    name: 'J puts no space next to an empty line or before a )',
    cases: [
      [['', '  one'], [0, 0], 'J', ['one'], [0, 0]],
      [['one', '', 'two'], [0, 0], 'JJ', ['one two'], [0, 3]],
      [['f(a', '  )'], [0, 0], 'J', ['f(a)'], [0, 3]],
      [['one', 'two'], [1, 0], 'Jx', ['one', 'wo'], [1, 0]],
      [['a', 'b', 'c', 'd'], [0, 0], 'VjJ', ['a b', 'c', 'd'], [0, 1]],
      [['a', 'b', 'c'], [0, 0], 'VJ', ['a b', 'c'], [0, 1]],
    ],
  },
  {
    name: 'O takes the indent of the line below, P ends on the last pasted letter',
    cases: [
      [['  one', 'two'], [1, 0], 'Oxx<Esc>', ['  one', 'xx', 'two'], [1, 1]],
      [['one', '    two'], [1, 5], 'Oxx<Esc>', ['one', '    xx', '    two'], [1, 5]],
      [['one two'], [0, 4], 'yiwP', ['one twotwo'], [0, 6]],
      [['abc'], [0, 2], 'xP', ['acb'], [0, 1]],
    ],
  },
  {
    name: 'dd, >>, cw and diw on and before empty lines',
    cases: [
      [['one', 'two', ''], [1, 0], 'ddp', ['one', '', 'two'], [2, 0]],
      [['', 'two'], [0, 0], '>>', ['', 'two'], [0, 0]],
      [['', 'two'], [0, 0], 'cwx<Esc>', ['x', 'two'], [0, 0]],
      [['', 'two'], [0, 0], 'ciwx<Esc>', ['x', 'two'], [0, 0]],
      [['one', '', '  two'], [0, 0], 'Vjj>', ['  one', '', '    two'], [0, 2]],
      [['', 'two'], [0, 0], 'vd', ['two'], [0, 0]],
      [['one', 'two'], [0, 1], 'v$d', ['otwo'], [0, 1]],
    ],
  },
  {
    name: 'exclusive motions that end in column 0',
    cases: [
      [['one two', 'three'], [1, 0], 'db', ['one ', 'three'], [0, 3]],
      [['  one', 'two', '', 'x'], [0, 2], 'd}', ['', 'x'], [0, 0]],
      [['', 'one', 'two'], [2, 0], 'd{', ['two'], [0, 0]],
    ],
  },
  {
    name: 'a quote object needs a string on the line',
    cases: [
      [['no string'], [0, 1], 'ci"', ['no string'], [0, 1]],
      [['a "b" c'], [0, 0], 'di"', ['a "" c'], [0, 3]],
      [['a "b" c'], [0, 6], 'di"', ['a "b" c'], [0, 6]],
      [['a "" c'], [0, 3], 'ci"x<Esc>', ['a "x" c'], [0, 3]],
    ],
  },
  {
    name: '5rx needs five letters',
    cases: [
      [['abc'], [0, 1], '5rz', ['abc'], [0, 1]],
      [['abc'], [0, 1], '2rz', ['azz'], [0, 2]],
    ],
  },
  {
    name: 'a yank is not repeated by . and a count replaces the first one',
    cases: [
      [['a', 'b', 'c', 'd'], [0, 0], 'ddyyj.', ['b', 'd'], [1, 0]],
      [['n 1'], [0, 0], '3<C-a>2.', ['n 6'], [0, 2]],
      [['abcdefgh'], [0, 0], '3x2.', ['fgh'], [0, 0]],
    ],
  },
  {
    name: 'u after dd on the last line comes back to its first letter',
    cases: [
      [['one', '  two three'], [1, 7], 'ddu', ['one', '  two three'], [1, 2]],
      [['one two', 'three four'], [1, 6], 'dGu', ['one two', 'three four'], [1, 0]],
      [['one two', 'three four'], [0, 4], 'ddu', ['one two', 'three four'], [0, 0]],
    ],
  },
  {
    name: 'u after Ctrl-a comes back to where it was pressed',
    cases: [
      [['port 8080'], [0, 7], '<C-a>u', ['port 8080'], [0, 7]],
      [['port 8080'], [0, 0], '<C-a>u', ['port 8080'], [0, 0]],
    ],
  },
  {
    name: 'a macro stops at the first command that fails',
    cases: [
      [['1', '1', '1'], [0, 0], 'qa<C-a>jq9@a', ['2', '2', '2'], [2, 0]],
      [['a', 'b', 'c', 'd'], [0, 0], 'qaA;<Esc>jq9@a', ['a;', 'b;', 'c;', 'd;'], [3, 1]],
      [['a x', 'b', 'c x'], [0, 0], 'qafxr-j0q5@a', ['a -', 'b', 'c x'], [1, 0]],
      [['a', 'b', 'c', 'd'], [0, 0], 'qaqqaA;<Esc>j@aq@a', ['a;', 'b;', 'c;', 'd;'], [3, 1]],
    ],
  },
  {
    name: 'Ctrl-r in a macro pastes what the register holds by then, and . types the same text again',
    cases: [
      [['"a"', '"bb"', '"c"'], [0, 0], 'qaca"t(<C-r>")<Esc>+q2@a', ['t("a")', 't("bb")', 't("c")'], [2, 5]],
      [['x="a";', 'x="bb";'], [0, 0], 'qaca"t(<C-r>")<Esc>+q@a', ['x=t("a");', 'x=t("bb");']],
      [['aa', 'bb', 'cc'], [0, 0], 'qacw<<C-r>"><Esc>jq@a', ['<aa>', 'b<b>', 'cc'], [2, 1]],
      [['aa', 'bb', 'cc'], [0, 0], 'qacw<<C-r>"><Esc>j0q@a.', ['<aa>', '<bb>', '<bb>'], [2, 3]],
      [['aa', 'bb', 'cc'], [0, 0], 'yiwjqaciw<C-r>0!<Esc>jq@a', ['aa', 'aa!', 'aa!'], [2, 2]],
    ],
  },
  {
    name: 'D, C, X and J on a Visual block',
    cases: [
      [['abcd', 'efgh'], [0, 1], '<C-v>jD', ['a', 'e'], [0, 0]],
      [['abcd', 'efgh'], [0, 2], '<C-v>jhD', ['a', 'e'], [0, 0]],
      [['abcd', 'efgh'], [0, 1], '<C-v>jC!<Esc>', ['a!', 'e!'], [0, 1]],
      [['abcd', 'efgh'], [0, 1], '<C-v>jX', ['acd', 'egh'], [0, 1]],
      [['a', 'b', 'c'], [0, 0], '<C-v>jJ', ['a b', 'c'], [0, 1]],
      [['abcd', 'efgh'], [0, 1], '<C-v>j>', ['a  bcd', 'e  fgh'], [0, 1]],
    ],
  },
  {
    name: 'typing on a Visual block leaves out lines that are too short',
    cases: [
      [['abcd', 'e', 'ijkl'], [0, 2], '<C-v>jjI-<Esc>', ['ab-cd', 'e', 'ij-kl'], [0, 2]],
      [['abcd', 'e', 'ijkl'], [0, 2], '<C-v>jjc-<Esc>', ['ab-d', 'e', 'ij-l'], [0, 2]],
      [['abcd', 'ef', 'ijkl'], [0, 2], '<C-v>jjI-<Esc>', ['ab-cd', 'ef-', 'ij-kl'], [0, 2]],
      [['abcd', 'efgh'], [0, 2], '<C-v>jI<Esc>', ['abcd', 'efgh'], [0, 1]],
    ],
  },
  {
    name: 'v keeps the column that j goes back to, yy does not',
    cases: [
      [['abcd', 'e', 'ijkl'], [0, 3], 'jvjd', ['abcd', ''], [1, 0]],
      [['abcd', 'e', 'ijkl'], [0, 3], 'jyyjx', ['abcd', 'e', 'jkl'], [2, 0]],
    ],
  },
  {
    name: 'changing the case of selected lines ends at their start',
    cases: [
      [['one', 'two'], [1, 2], 'VU', ['one', 'TWO'], [1, 0]],
      [['one', 'two'], [1, 2], 'VkU', ['ONE', 'TWO'], [0, 2]],
    ],
  },
  {
    name: 'a multi-line delete with nothing before or after it takes whole lines',
    cases: [
      [['foo {', '  a', '}', 'end'], [0, 0], 'd%p', ['end', 'foo {', '  a', '}'], [1, 0]],
      [['if (x) {', '  a', '}', 'end'], [0, 7], 'da{', ['if (x) ', 'end'], [0, 6]],
      [['{', '  a', '}', 'end'], [1, 2], 'da{p', ['end', '{', '  a', '}'], [1, 0]],
      [['', 'is', 'a modal'], [0, 0], 'de', ['a modal'], [0, 0]],
      [['foo', 'a', 'b'], [1, 0], 'd}', ['foo'], [0, 0]],
      [['  foo', 'a', '', 'end'], [1, 0], 'd}', ['  foo', '', 'end'], [1, 0]],
    ],
  },
  {
    name: 'e that ends on the first letter of a line takes that letter',
    cases: [
      [['foo', 'a b', 'c'], [0, 0], 'd2e', [' b', 'c'], [0, 0]],
      [['foo', 'a b', 'c'], [0, 0], 'c2ex<Esc>', ['x b', 'c'], [0, 0]],
      [['foo', 'a b', 'c'], [0, 0], 'g~2e', ['FOO', 'A b', 'c'], [0, 0]],
      [['foo', 'a b', 'c'], [0, 1], 'dE.', [' b', 'c'], [0, 0]],
    ],
  },
  {
    name: 'i{ on a block of lines takes the lines between the brackets',
    cases: [
      [['  if (x) {', '    a();', '    b();', '  }', 'end'], [1, 4], 'di{p', ['  if (x) {', '  }', '    a();', '    b();', 'end'], [2, 4]],
      [['  if (x) {', '    a();', '  }'], [1, 4], 'di{.', ['  if (x) {', '  }'], [1, 0]],
      [['f {', '  a', '}'], [1, 2], 'ci{x<Esc>', ['f {', '  x', '}'], [1, 2]],
      [['f {', '  a', '}'], [1, 2], 'yi{P', ['f {', '  a', '  a', '}'], [1, 2]],
      [['f(', '  a', '  b', ')'], [2, 2], '>i(', ['f(', '    a', '    b', ')'], [1, 4]],
      [['  f {', '  a', '  }'], [1, 2], 'vi{d', ['  f {', '  }'], [1, 0]],
      [['f { a }'], [0, 4], 'di{', ['f {}'], [0, 3]],
      [['f {', '  a }'], [1, 2], 'di{', ['f {', '}'], [1, 0]],
    ],
  },
  {
    name: '{ and } between line starts take whole lines',
    cases: [
      [['a', '', 'b'], [0, 0], 'y}P', ['a', 'a', '', 'b'], [0, 0]],
      [['  a', 'b', '', 'c'], [0, 0], 'y}P', ['  a', 'b', '  a', 'b', '', 'c'], [0, 2]],
      [['a', 'b', 'c'], [2, 0], 'd{', ['c'], [0, 0]],
      [['a', 'b', 'c'], [2, 0], 'y{P', ['a', 'b', 'a', 'b', 'c'], [0, 0]],
      [['a', 'b', 'c'], [1, 0], 'c{x<Esc>', ['x', 'b', 'c'], [0, 0]],
      [['a', '', 'b', '', 'c'], [0, 0], 'd}.', ['', 'c'], [0, 0]],
    ],
  },
  {
    name: 'the cursor goes to the start of what was yanked',
    cases: [
      [['foo bar'], [0, 5], 'yiwP', ['foo barbar'], [0, 6]],
      [['foo bar'], [0, 4], 'yb', ['foo bar'], [0, 0]],
      [['f(a, b)'], [0, 5], 'yi(P', ['f(a, ba, b)'], [0, 5]],
      [['a', 'b', 'c'], [2, 0], 'yipP', ['a', 'b', 'c', 'a', 'b', 'c'], [0, 0]],
      [['one', 'two'], [1, 2], 'yk', ['one', 'two'], [0, 2]],
      [['one', 'two'], [1, 2], 'yy', ['one', 'two'], [1, 2]],
      [['one', 'two'], [1, 2], 'ygg', ['one', 'two'], [0, 0]],
      [['one two'], [0, 4], 'yw', ['one two'], [0, 4]],
    ],
  },
  {
    name: 'P over a selection keeps what was yanked, p swaps it',
    cases: [
      [['ab cd ef'], [0, 0], 'yiwwviwPwviwP', ['ab ab ab'], [0, 7]],
      [['ab cd ef'], [0, 0], 'yiwwviwpwviwp', ['ab ab cd'], [0, 7]],
    ],
  },
  {
    name: 'd and c with a search change the text up to the match',
    cases: [
      [['one two three', 'x', 'end three'], [0, 1], 'd/th<CR>', ['othree', 'x', 'end three'], [0, 1]],
      [['one two three', 'x', 'end three'], [0, 1], 'd/th<CR>.', ['othree'], [0, 1]],
      [['one two three', 'x', 'end three'], [1, 0], 'd/th<CR>', ['one two three', 'three'], [1, 0]],
      [['one two three'], [0, 1], 'c/th<CR>Z<Esc>', ['oZthree'], [0, 1]],
      [['one two three'], [0, 1], 'c/th<CR>Z<Esc>u', ['one two three'], [0, 1]],
      [['one two three'], [0, 8], 'd?wo<CR>', ['one tthree'], [0, 5]],
      [['one two three'], [0, 4], 'd/zz<CR>x', ['one wo three'], [0, 4]],
      [['one two three'], [0, 1], 'd/th<Esc>x', ['oe two three'], [0, 1]],
    ],
  },
  {
    name: 'the cursor after gU, gu and g~',
    cases: [
      [['  ab cd', 'ef', '  gh'], [2, 3], 'gUgg', ['  AB CD', 'EF', '  GH'], [0, 2]],
      [['  ab cd', 'ef', '  gh'], [0, 4], 'gUj', ['  AB CD', 'EF', '  gh'], [0, 4]],
      [['  ab cd', 'ef'], [0, 5], 'gUU', ['  AB CD', 'ef'], [0, 2]],
      [['  ab cd', 'ef'], [0, 0], 'gUU', ['  AB CD', 'ef'], [0, 0]],
      [['ab cd ef'], [0, 6], 'gUb', ['ab CD ef'], [0, 3]],
      [['', 'ab', 'cd'], [2, 1], 'gUip', ['', 'AB', 'CD'], [1, 0]],
      [['ab cd ef'], [0, 0], 'g~ww.', ['AB CD ef'], [0, 3]],
    ],
  },
  {
    name: ': replacements take & and \\1',
    cases: [
      [['foo = 1'], [0, 0], ':s/o/&&/<CR>', ['fooo = 1'], [0, 0]],
      [['foo = 1'], [0, 0], ':s/\\(o\\)\\(o\\)/\\2-\\1/<CR>', ['fo-o = 1'], [0, 0]],
      [['foo = 1'], [0, 0], ':s/o/$1\\&/g<CR>', ['f$1&$1& = 1'], [0, 0]],
      [['foo', 'bar'], [0, 0], ':%s/[a-z]*/<&>/<CR>', ['<foo>', '<bar>'], [1, 0]],
    ],
  },
  {
    name: 'a count that asks for more lines than there are fails on the last line',
    cases: [
      [['a', 'b', 'c'], [2, 0], '2dd', ['a', 'b', 'c'], [2, 0]],
      [['a', 'b', 'c'], [2, 0], '3>>', ['a', 'b', 'c'], [2, 0]],
      [['a', 'bcd'], [1, 0], '2D', ['a', 'bcd'], [1, 0]],
      [['a', 'b', 'c'], [1, 0], '5dd', ['a'], [0, 0]],
      [['a', 'bcd'], [1, 1], '2gUU', ['a', 'bcd'], [1, 1]],
    ],
  },
  {
    name: 'Esc right after o takes the indent away again',
    cases: [
      [['  ab', 'c'], [0, 2], 'o<Esc>', ['  ab', '', 'c'], [1, 0]],
      [['  ab', 'c'], [0, 2], 'O<Esc>', ['', '  ab', 'c'], [0, 0]],
      [['  ab', 'c'], [0, 2], 'o<Esc>.', ['  ab', '', '', 'c'], [2, 0]],
      [['  ab', 'c'], [0, 2], 'ox<Esc>', ['  ab', '  x', 'c'], [1, 2]],
      [['  ab', '', 'c'], [0, 3], 'o<Esc>u', ['  ab', '', 'c'], [0, 3]],
    ],
  },
  {
    name: 'ap on the last paragraph takes the empty line before it',
    cases: [
      [['a', '', 'b', 'c'], [2, 0], 'dap', ['a'], [0, 0]],
      [['a', '', 'b', 'c'], [0, 0], 'dap', ['b', 'c'], [0, 0]],
      [['a', '', 'b', '', 'c'], [0, 0], '2dap', ['c'], [0, 0]],
      [['a', '', 'b'], [0, 0], '3dap', ['a', '', 'b'], [0, 0]],
      [['a', '', 'b'], [1, 0], 'dap', ['a'], [0, 0]],
      [['a', '', 'b', '', 'c'], [0, 0], '2dip', ['b', '', 'c'], [0, 0]],
      [['a', '', 'b'], [2, 0], 'capX<Esc>', ['a', 'X'], [1, 0]],
    ],
  },
  {
    name: 'cb and dge at the start of a line or of the text',
    cases: [
      [['ab', 'cd'], [1, 0], 'cbZ<Esc>', ['Z', 'cd'], [0, 0]],
      [['ab cd'], [0, 0], 'cb<Esc>x', ['b cd'], [0, 0]],
      [['ab cd'], [0, 0], 'dge', ['ab cd'], [0, 0]],
    ],
  },
  {
    name: 'a d that finds nothing is not repeated and leaves the register alone',
    cases: [
      [['ab cd', 'xb'], [0, 0], 'xdfqj.', ['b cd', 'b'], [1, 0]],
      [['ab cd'], [0, 3], 'ylmad`ap', ['ab ccd'], [0, 4]],
    ],
  },
  {
    name: 'a count before $ in a Visual block stops at the last line',
    cases: [[['aaa', 'bb', 'cccc', 'ddd'], [2, 0], '<C-v>3$d', ['aaa', 'bb', '', ''], [2, 0]]],
  },
  {
    name: 'the cursor after :g',
    cases: [
      [['  a1', 'b', '  a2', '  c'], [3, 2], ':g/a/d<CR>', ['b', '  c'], [1, 2]],
      [['  a1', 'b', '  a2', 'c'], [0, 0], ':g/a/s/a/ZZ/<CR>', ['  ZZ1', 'b', '  ZZ2', 'c'], [2, 2]],
    ],
  },
  {
    name: '@: leaves the cursor where the command itself does',
    cases: [
      [['a,b', '  c,d,e', 'f,g'], [0, 0], ':s/,/;/g<CR>j$@:', ['a;b', '  c;d;e', 'f,g'], [1, 2]],
      [['a,b', '  c,d,e', 'f,g'], [0, 0], ':s/,/;/g<CR>j$@:j$@@', ['a;b', '  c;d;e', 'f;g'], [2, 0]],
    ],
  },
  {
    name: 'an operator up to a match on the first word of a line takes its indent',
    cases: [
      [['a {', '    say', '    bye'], [0, 0], 'd/say<CR>', ['say', '    bye'], [0, 0]],
      [['a {', '    say', '    bye'], [0, 0], '</say<CR>', ['a {', '  say', '    bye'], [0, 0]],
      [['a {', '    say', '    bye'], [0, 0], '>/say<CR>', ['  a {', '      say', '    bye'], [0, 2]],
      [['a {', '    say', '    bye', '    say'], [0, 0], '/say<CR>ggdn', ['say', '    bye', '    say'], [0, 0]],
      [['a', '  say', 'b', '', 'c'], [4, 0], 'd?say<CR>', ['a', 'c'], [1, 0]],
    ],
  },
  {
    name: 'a text object turns V into v',
    cases: [
      [['North,12', 'South,7', 'East,31'], [0, 0], 'Viwd', [',12', 'South,7', 'East,31'], [0, 0]],
      [['North,12', 'South,7', 'East,31'], [0, 0], 'Vjiwd', [',7', 'East,31'], [0, 0]],
      [['a "big one" b', 'c'], [0, 5], 'Vi"d', ['a "" b', 'c'], [0, 3]],
      [['a', 'b', '', 'c'], [0, 0], 'Vipd', ['', 'c'], [0, 0]],
    ],
  },
  {
    name: 'the cursor after undoing a change of whole lines',
    cases: [
      [['one two', 'three four', 'five'], [0, 4], 'cjx<Esc>u', ['one two', 'three four', 'five'], [1, 4]],
      [['one two', 'three four', 'five'], [1, 6], 'ckx<Esc>u', ['one two', 'three four', 'five'], [1, 6]],
      [['one two', 'three four', '', 'five'], [0, 4], 'cipx<Esc>u', ['one two', 'three four', '', 'five'], [1, 0]],
      [['one two', 'three four', 'five'], [0, 4], 'ccx<Esc>u', ['one two', 'three four', 'five'], [0, 0]],
    ],
  },
  {
    name: 'gn looks forward also after ? and #',
    cases: [
      [['ab a', 'cd a', 'x a b'], [1, 3], '?a<CR>cgnQ<Esc>', ['ab Q', 'cd a', 'x a b'], [0, 3]],
      [['ab a', 'cd a', 'x a b'], [1, 3], '?a<CR>cgnQ<Esc>.', ['ab Q', 'cd Q', 'x a b'], [1, 3]],
      [['one two one', 'x one'], [1, 2], '#cgnZ<Esc>.', ['one two Z', 'x Z'], [1, 2]],
      [['one two', 'x'], [1, 0], '?tw<CR>gnd', ['one o', 'x'], [0, 4]],
    ],
  },
  {
    name: '? and N find the match the cursor stands in',
    cases: [
      [['one two', 'line x'], [1, 2], '?ine<CR>x', ['one two', 'lne x'], [1, 1]],
      [['line a', 'line b'], [1, 3], '/line<CR>llNx', ['ine a', 'line b'], [0, 0]],
      [['a foo', 'foo'], [1, 1], 'd?foo<CR>', ['a foo', 'oo'], [1, 0]],
    ],
  },
  {
    name: 'a count on i( or 3aw that asks for more than there is does nothing',
    cases: [
      [['f(g(1, 2))'], [0, 5], 'd2i(', ['f()'], [0, 2]],
      [['f(g(1, 2))'], [0, 5], 'd2a(', ['f'], [0, 0]],
      [['f(g(1, 2))'], [0, 5], 'd3i(', ['f(g(1, 2))'], [0, 5]],
      [['a {', '  b {', '    c', '  }', '}'], [2, 4], 'd2i{', ['a {', '}'], [1, 0]],
      [['f([1], 2)'], [0, 3], 'd2i[', ['f([1], 2)'], [0, 3]],
      [['x[a[1], 2]'], [0, 4], 'v2i[d', ['x[]'], [0, 2]],
    ],
  },
  {
    name: '{ and } with a count larger than the paragraphs left do not move',
    cases: [
      [['a', '', 'b', '', 'c'], [2, 0], '2}', ['a', '', 'b', '', 'c'], [4, 0]],
      [['a', '', 'b', '', 'c'], [2, 0], '3}', ['a', '', 'b', '', 'c'], [2, 0]],
      [['a', '', 'b', '', 'c'], [4, 0], '3{', ['a', '', 'b', '', 'c'], [0, 0]],
      [['a', '', 'b', '', 'c'], [4, 0], '4{', ['a', '', 'b', '', 'c'], [4, 0]],
      [['a', '', 'b', '', 'c'], [2, 0], 'd3}', ['a', '', 'b', '', 'c'], [2, 0]],
    ],
  },
  {
    name: 'Vc keeps the indent of the lines in the register',
    cases: [
      [['  one', 'two', 'x'], [0, 3], 'Vcz<Esc>p', ['  z', '  one', 'two', 'x'], [1, 2]],
      [['  one', '    two', 'x'], [0, 3], 'VjSz<Esc>p', ['  z', '  one', '    two', 'x'], [1, 2]],
    ],
  },
  {
    name: '3O ends on the last line it opened',
    cases: [
      [['x', 'y'], [1, 0], '3Oab<Esc>', ['x', 'ab', 'ab', 'ab', 'y'], [3, 1]],
      [['x', '  y'], [1, 2], '2Oab<Esc>', ['x', '  ab', '  ab', '  y'], [2, 3]],
    ],
  },
  {
    name: 'Esc after vi or v" gives up that key and keeps the selection',
    cases: [
      [['one two'], [0, 0], 'vi<Esc>ed', [' two'], [0, 0]],
      [['one two'], [0, 0], 'v"<Esc>ld', ['e two'], [0, 0]],
      [['one two'], [0, 0], 'v2<Esc>lx', ['oe two'], [0, 1]],
    ],
  },
  {
    name: 'the cursor after undoing :s and :d',
    cases: [
      [['a', '  b1', '  b2', 'c'], [3, 0], ':2,3d<CR>u', ['a', '  b1', '  b2', 'c'], [1, 2]],
      [['a', '  b1', '  b2', 'c'], [3, 0], ':%s/b/X/<CR>u', ['a', '  b1', '  b2', 'c'], [1, 0]],
      [['a', '  b1', '  b2', 'c'], [0, 0], ':3,4d<CR>u', ['a', '  b1', '  b2', 'c'], [2, 2]],
      [['a b', 'c'], [0, 2], ':s/a/X/<CR>u', ['a b', 'c'], [0, 0]],
    ],
  },
];

for (const { name, cases } of REAL_VIM) {
  test(`like Vim: ${name}`, async ({ page }) => {
    await page.goto('/harness.html');
    await expect(page).toHaveTitle('harness ready');
    for (const [text, [line, ch], keys, want, at] of cases) {
      const last = await page.evaluate(
        ([setup, k]) => (window as any).record(setup, k).at(-1),
        [{ text, start: { line, ch }, editable: true }, parseKeys(keys)] as const,
      );
      expect.soft(last.text, keys).toEqual(want);
      if (at) expect.soft([last.cursor.line, last.cursor.ch], keys).toEqual(at);
    }
  });
}
