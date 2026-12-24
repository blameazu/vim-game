import type { Key, Pos } from '../core/types';
import { parseKeys } from '../core/keys';

/**
 * Small demonstrations, one per level that teaches a command (stage 86): a text of one to four short lines,
 * never the level's own, and the keys that act on it. The real editor plays the keys, so a demonstration cannot
 * claim something the level does not do. Loaded with the level screen, not with the home page.
 */
export interface Demo {
  text: readonly string[];
  start: Pos;
  /** The keys as shown: one group per command, or per stretch of typing. */
  groups: readonly (readonly Key[])[];
  clipboard?: string;
  /** Longer than the window: drawn small, SCREEN_ROWS lines at a time. */
  scroll?: boolean;
}

const demo = (text: string | readonly string[], start: number | [line: number, ch: number], groups: string, clipboard?: string): Demo => ({
  text: typeof text === 'string' ? [text] : text,
  start: typeof start === 'number' ? { line: 0, ch: start } : { line: start[0], ch: start[1] },
  // Groups stand apart by a space; a space to type is written <Space>.
  groups: groups.split(' ').map(parseKeys),
  ...(clipboard === undefined ? {} : { clipboard }),
});

export const DEMOS: Readonly<Record<string, Demo>> = {
  'survive-insert': demo('Hello !', 6, 'i you <Esc>'),
  'survive-x': demo('Helllllo', 3, 'x x x'),
  'survive-undo': demo('tea', 0, 'x x u u'),
  'survive-wq': demo('All done.', 0, ':wq<CR>'),
  'move-hjkl': demo(['abcd', 'efgh'], 0, 'l l j h k'),
  'move-w-b': demo('one two three', 0, 'w w b'),
  'move-e': demo('one two three', 0, 'e e e'),
  'move-0-dollar': demo('start to end', 6, '$ 0'),
  'move-caret': demo('    return 1;', 12, '0 ^'),
  'find-f': demo('a quiet fox', 0, 'fq fx Fq'),
  'till-t': demo('tea, milk', 0, 't, $ T,'),
  'repeat-find': demo('a-b-c-d', 0, 'f- ; ; ,'),
  counts: demo('one two three four', 0, '3w 2b'),
  'file-edges': demo(['first', 'second', 'last'], [1, 0], 'G gg'),
  paragraphs: demo(['tea', 'milk', '', 'bread'], 0, '} {'),
  'match-percent': demo('add(1, (2 + 3))', 3, '% %'),
  search: demo('cat dog cat cat', 0, '/cat<CR> n'),
  'append-a': demo('big dog', 2, 'a ger<Esc> A s<Esc>'),
  'open-o': demo('two', 0, 'o three<Esc> k O one<Esc>'),
  'replace-r': demo('cot', 1, 'ra'),
  'delete-dd': demo(['keep', 'remove', 'keep'], [1, 0], 'dd'),
  'edit-redo': demo('Helllo', 2, 'x u <C-r>'),
  'op-delete': demo('a very old cat', 2, 'dw d$'),
  'op-change': demo('a red cat', 2, 'cw blue<Esc>'),
  'op-yank': demo('ha!', 0, 'yw P yy p'),
  'obj-word': demo('the old cat', 5, 'ciw big<Esc> daw'),
  'obj-quote': demo('say("old text")', 8, 'ci" new<Esc>'),
  'obj-paren': demo('add(1, 2)', 5, 'ci( 3<Esc>'),
  'obj-paragraph': demo(['one', 'two', '', 'three'], 0, 'dip'),
  'dot-repeat': demo('one two three', 0, 'dw .'),
  'word-W-B': demo('cd ~/my-app now', 0, 'W W B'),
  'word-E': demo('cd ~/my-app now', 0, 'E E'),
  'line-I': demo('cat', 2, 'I a<Space><Esc>'),
  'line-D-C': demo(['tea and junk', 'old milk'], 3, 'D j0 C water<Esc>'),
  'line-J': demo(['one', 'two'], 0, 'J'),
  'line-tilde': demo('cAT', 0, '~ ~ ~'),
  'sub-s': demo('my cat', 0, ':s/cat/dog/<CR>'),
  'sub-all': demo(['red cat', 'old cat'], 0, ':%s/cat/dog/g<CR>'),
  'macro-q': demo(['a', 'b', 'c'], 0, 'qa A!<Esc>j q @a @@'),
  'visual-v': demo('a very old cat', 2, 'v e d'),
  'visual-line': demo(['one', 'two', 'three'], 0, 'V j d'),
  star: demo('cat dog cat cat', 0, '* *'),
  hash: demo('cat dog cat cat', 12, '# #'),
  'inner-brackets': demo(['a = { b: 1 }', 'c = [1, 2]'], 6, 'di{ j ci[ 3<Esc>'),
  'shift-lines': demo('start();', 0, '>> <<'),
  'shift-motion': demo(['one', 'two'], 0, '>j <j'),
  'case-word': demo('max SIZE', 0, 'gUw w guw'),
  'case-line': demo('Hello Ana', 0, 'guu gUU'),
  'mark-delete': demo(['one', 'two', 'three'], 0, "ma G 'a"),
  'register-zero': demo('new old', 0, 'yiw $ diw "0p'),
  'global-delete': demo(['tea', 'log 1', 'milk', 'log 2'], 0, ':g/log/d<CR>'),
  'quick-cc': demo('old words', 4, 'S new<Esc> cc tea<Esc>'),
  'search-back': demo('cat dog cat cat', 12, '?cat<CR> N'),
  'cgn-dot': demo('cat dog cat cat', 0, '* cgn fox<Esc> .'),
  'obj-around': demo(`"tea" and 'old'`, 1, `da" $ ci' new<Esc>`),
  'obj-ap': demo(['one', 'two', '', 'three'], 0, 'dap'),
  'obj-brackets': demo(['add(1, 2);', 'a[10];', '{ab}c;'], 5, 'da( j da[ j da{'),
  'obj-tick': demo('Run `old tea` now', 0, 'ci` new<Esc>'),
  'obj-angle': demo('List<text>', 6, 'ci< number<Esc>'),
  'ex-norm': demo(['one', 'two'], 0, ':%norm<Space>A!<CR>'),
  'ex-sort': demo(['pear', 'fig', 'apple'], 0, ':sort<CR>'),
  'move-ge': demo('one two.a six', 10, 'ge gE'),
  'move-plus-minus': demo(['  one', '  two'], 4, '+ - $ _'),
  'move-column': demo('abcdefgh', 0, '5| 2|'),
  'tool-x-s': demo('ccat', 1, 'X s b<Esc>'),
  'tool-y': demo('tea', 0, 'Y p'),
  'tool-g-tilde': demo('hELLO aNA', 0, 'g~w g~~'),
  'again-at-colon': demo(['red cat', 'old cat'], 0, ':s/cat/dog/<CR> j @:'),
  'again-count-dot': demo('one two three four', 0, 'dw 2.'),
  'ctrl-half-screen': { ...demo(Array.from({ length: 24 }, (_, i) => `line ${i + 1}`), 0, '<C-d> <C-d> <C-u>'), scroll: true },
  'ctrl-number': demo('x = 3', 0, '<C-a> 5<C-a> <C-x>'),
  'ctrl-block': demo(['- tea', '- milk', '- eggs'], 0, '<C-v> 2j l d'),
  'jump-back': demo(['one', 'two', 'three'], [1, 0], 'G <C-o>'),
  'jump-forward': demo(['one', 'two', 'three'], [1, 0], 'G <C-o> <C-i>'),
  'go-definition': demo(['let tea = 2;', 'pour(tea);'], [1, 5], 'gd'),
  'jump-typing': demo(['tea', 'milk', 'bread'], 2, 'a s<Esc> j j gi !<Esc>'),
  'jump-changes': demo(['tea', 'milk', 'bread'], 0, 'x j x j g; g;'),
  'tag-inside': demo('<b>old</b>', 4, 'cit new<Esc>'),
  'tag-around': demo('<p><b>old</b> tea</p>', 7, 'dat'),
  'insert-paste': demo('tea and', 0, 'yiw A <Space><C-r>0<Esc>'),
  'insert-restart': demo('  old words', 10, 'A <C-u> new<Esc>'),
  'insert-wrap': demo('total', 0, 'ciw ( <C-r>" )<Esc>'),
  'replace-ask': demo('cat cat cat', 0, ':%s/cat/dog/gc<CR> y n y'),
  'select-replace': demo(['cat 1', 'cat 2', 'cat 3'], 0, 'V j :s/cat/dog/<CR>'),
  'select-sort': demo(['list', 'fig', 'apple'], [1, 0], 'V j :sort<CR>'),
  'indent-line': demo(['if (tea) {', 'pour();', '}'], [1, 0], '=='),
  'indent-block': demo(['if (tea) {', 'pour();', '}'], 0, '=ip'),
  'clip-paste': demo('photo:', 5, '"+p', ' cat.jpg'),
  'clip-typing': demo('see', 0, 'A <Space><C-r>+<Esc>', 'cat.jpg'),
  'select-again': demo('tea milk', 0, 'v e <Esc> gv d'),
};
