import { expect, openHarness, openLevel, pressKeys, problemWith, test, unlockLevels } from './fixtures';
import { parseKeys } from '../src/core/keys';
import { insteadOf, type InsteadId } from '../src/core/instead';
import { ALL_LEVELS, LEVELS } from '../src/levels';

// Real levels finished the other way: a player who mixes up two commands (stage 126).
const MIXED_UP: readonly [level: string, keys: string, id: InsteadId, better: string, mine: string][] = [
  ['append-a', 'eeal<Esc>$a;<Esc>j$a;<Esc>', 'appendEnd', 'A', '$ a'],
  ['line-I', '^i#<Space><Esc>j^i#<Space><Esc>j^i#<Space><Esc>', 'insertStart', 'I', '^ i'],
  ['open-o', 'Oeggs<Esc>GA<CR>apples<Esc>', 'openLine', 'o', 'A <CR>'],
  ['delete-dd', 'jj0DJj0DJ', 'lineGone', 'dd', '0 D'],
  ['op-till', 'fGcf,Hi,<Esc>', 'stopBefore', 't', 'cf,'],
  ['obj-word', 'wbcwdog<Esc>fbdaw', 'wordInside', 'iw', 'b cw'],
  ['obj-quote', 'F"lct"Good<Space>night<Esc>jF"lct"Alice<Esc>', 'inside', 'i"', 'ct"'],
  ['replace-r', 'fvsw<Esc>fqsp<Esc>', 'oneLetter', 'r', 's'],
  ['repeat-find', 'f,f,f,F,', 'sameLetter', ';', 'f, f,'],
  ['word-W-B', 'wwwwwwwjBjBkw', 'bigWord', 'W', 'w'],
  ['line-D-C', 'f;ld$jF"cf;getName();<Esc>', 'restOfLine', 'D', 'd$'],
  ['line-D-C', 'f;lDjF"DagetName();<Esc>', 'changeRest', 'C', 'D a'],
  ['quick-cc', '^Creturn<Space>None<Esc>', 'wholeLine', 'S', '^ C'],
  ['star', '/total<CR>nnnn', 'wordHere', '*', '/'],
  ['macro-q', 'I"<Esc>A",<Esc>jI"<Esc>A",<Esc>jI"<Esc>A",<Esc>', 'sameKeys', 'q', 'I'],
  ['global-delete', 'jddjddjddjdd', 'linesWith', ':g', 'dd'],
  ['ex-norm', 'A;<Esc>j.j.j.j.j.j.', 'onEachLine', ':norm', '.'],
  ['move-ge', 'bbebbejbbe', 'wordEnd', 'ge', 'b e'],
  ['dot-repeat', 'ddjddjdd', 'sameChange', '.', 'dd'],
  ['dot-repeat', 'qaddqj@aj@a', 'justRepeat', '.', 'qa'],
  ['cgn-dot', '*Nciwentry<Esc>n.n.', 'nextMatch', 'gn', 'n .'],
  ['sub-all', 'j:s/tot/total/<CR>j:s/tot/total/g<CR>j:s/tot/total/<CR>', 'everyLine', ':%s', ':s/tot/total/<CR>'],
];

test('each way finishes its level, and the coach finds the pair', async ({ page }) => {
  await openHarness(page);
  for (const [id, typed, pair, better, mine] of MIXED_UP) {
    const level = ALL_LEVELS.find((l) => l.id === id)!;
    const keys = parseKeys(typed);
    expect.soft(await problemWith(page, level, keys), `${id} ${typed}`).toBeNull();
    expect.soft(keys.length, id).toBeGreaterThan(level.recommended.keys.length);
    const found = insteadOf(level, keys, level.newCommands.map((c) => c.keys));
    expect.soft([found?.id, found?.better, found?.mine.join(' ')], id).toEqual([pair, better, mine]);
  }
});

for (const [locale, why, next] of [
  ['en-US', 'You looked for the same letter again: f, f,. ; repeats the last one, whatever the letter was.', 'Use ;'],
  ['zh-TW', '你把同一個字母又找了一次：f, f,。; 會重複上一次找的，不用再打那個字母。', '就用 ;'],
] as const)
  test.describe(locale, () => {
    test.use({ locale });
    test('the result compares what was pressed with the better command', async ({ page }) => {
      await unlockLevels(page, LEVELS.length);
      await openLevel(page, 'repeat-find');
      await pressKeys(page, parseKeys('f,f,f,F,'));
      await expect(page.getByTestId('coach-why')).toHaveText(why);
      await expect(page.getByTestId('coach-next')).toContainText(next);
      if (process.env['SHOT']) await page.screenshot({ path: `/tmp/instead-${locale}.png`, fullPage: true });
    });
  });
