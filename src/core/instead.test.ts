import { describe, expect, it } from 'vitest';
import { enPages } from '../i18n/en-pages';
import { zhTW } from '../i18n/zh-TW';
import { LEVELS } from '../levels';
import { insteadText } from '../ui/coachText';
import { insteadOf, type InsteadId } from './instead';
import { parseKeys } from './keys';
import type { Level } from './types';

/** A level whose best way is `best`; only the keys and the text matter here. e2e/instead.spec.ts plays real ones. */
const level = (best: string, text: string[] = ['one two']): Level => ({ ...LEVELS[0]!, text, newCommands: [], recommended: { keys: parseKeys(best), reason: { en: '' } } });
const pair = (best: string, played: string, text?: string[]) => {
  const found = insteadOf(level(best, text), parseKeys(played));
  return found && [found.id, found.better, found.mine.join(' ')];
};

describe('insteadOf', () => {
  it.each([
    ['Olet<Esc>', 'kolet<Esc>', ['openLine', 'O', 'k o']],
    ['Slet<Esc>', 'ddOlet<Esc>', ['wholeLine', 'S', 'dd O']],
    ['fxD', 'ddOlet<Esc>', ['lineStays', 'D', 'dd O']],
    ['Clet<Esc>', 'c$let<Esc>', ['changeRest', 'C', 'c$']],
    ['dap', '{d}', ['paragraphInside', 'ap', '{ d}']],
    ['yip', '{V}y', ['paragraphInside', 'ip', '{ V }']],
    ['alet<Esc>', 'lilet<Esc>', ['append', 'a', 'l i']],
    ['rx', 'xix<Esc>', ['oneLetter', 'r', 'x i']],
    ['ci(x<Esc>', 'ct)x<Esc>', ['inside', 'i(', 'ct)']],
    ['/ab<CR>n', '/ab<CR>/ab<CR>', ['sameSearch', 'n', '/']],
  ])('%s, not %s', (best, played, expected) => expect(pair(best, played)).toEqual(expected));

  it('says nothing when it can not be sure from the keys', () => {
    // Another motion, another search, another change in between, and typed text that looks like commands.
    expect(pair('Ax<Esc>', '$ix<Esc>')).toBeNull();
    expect(pair('/ab<CR>n', '/ab<CR>/cd<CR>')).toBeNull();
    expect(pair('ddj.', 'ddxdd')).toBeNull();
    expect(pair('ct,Hi<Esc>', 'cf,Hi<Esc>')).toBeNull();
    expect(pair('Ax<Esc>', 'i$a<Esc>')).toBeNull();
  });

  it('0 i is I only where no line is indented', () => {
    expect(pair('Ix<Esc>', '0ix<Esc>')).toEqual(['insertStart', 'I', '0 i']);
    expect(pair('Ix<Esc>', '0ix<Esc>', ['  one'])).toBeNull();
  });

  it('says nothing when the player used the command', () => expect(pair('Ax<Esc>', '$ax<Esc>Ay<Esc>')).toBeNull());

  it('leaves out what the player took back', () => {
    // The same change again only because the first one was undone; then a real repetition.
    expect(pair('dwj.', 'dwudw')).toBeNull();
    expect(pair('dwj.', 'dwu<C-r>jdw')).toEqual(['sameChange', '.', 'dw']);
    expect(pair('qadwjq@a', 'cwlet<Esc>ucwlet<Esc>ucwlet<Esc>')).toBeNull();
    expect(pair('dwj.', 'xx2udwjdw')).toEqual(['sameChange', '.', 'dw']);
    expect(pair('dwj.', 'xudwjdw')).toEqual(['sameChange', '.', 'dw']);
  });

  it('looks at the taught command first', () => {
    const l = level('Ix<Esc>A;<Esc>');
    expect(insteadOf(l, parseKeys('^ix<Esc>$a;<Esc>'))?.better).toBe('I');
    expect(insteadOf(l, parseKeys('^ix<Esc>$a;<Esc>'), ['A'])?.better).toBe('A');
  });

  it('shows every command once between backticks', () => {
    for (const id of Object.keys(enPages.coach.instead) as InsteadId[]) expect(insteadText({ id, better: 'iw', mine: ['b', 'cw'] }), id).not.toContain('``');
  });

  it('both languages have a text for every pair, and name both commands', () => {
    expect(Object.keys(zhTW.coach.instead).sort()).toEqual(Object.keys(enPages.coach.instead).sort());
    for (const texts of [enPages.coach.instead, zhTW.coach.instead])
      for (const text of Object.values(texts)) expect(text('`MINE`', 'BETTER')).toMatch(/`MINE`.*`(BETTER|[^`]+)`|`[^`]+`.*`MINE`/);
  });
});
