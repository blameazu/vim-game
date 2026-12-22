import { test, expect, openLevel, pressKeys, unlockLevels } from './fixtures';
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
