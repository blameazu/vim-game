import { parOf } from '../core/scoring';
import type { Level } from '../core/types';
import { keys } from './helpers';

/**
 * The recommended way with other, just as sensible keys in places: dwdw for d2w, ciw for cw, a whole word to search
 * for. They take a few keys more, and nobody should have to pick a worse habit for a star (stage 153): each text here
 * has every such place in its longer form, and its length is how many keys still earn 3 stars.
 *
 * Not here: what the level teaches done without it, and habits that the coach advises against (vee for e, $a for A,
 * xi for s). Before adding one, search for a way around the taught command within the new number (docs/stages/153.md).
 */
export const ALIKE: Readonly<Record<string, string>> = {
  search: '/find<CR>/write<CR>',
  'op-delete': 'fvdwdwjF:ld$',
  'op-till': 'f"lct,Hi<Esc>',
  'op-challenge': 'jwcf=return<Esc>f*;hdt;jdddd',
  'dot-change': 'ciwtotal<Esc>/count<CR>.n.n.',
  'word-challenge': 'jWWEjjjjEjWGWEW',
  'sub-s': ':s/true/off/g<CR>',
  'visual-v': 'vjF,ld',
  'case-line': 'guujgUiwww.j0.',
  'indent-case-challenge': 'wgUiwjjfp.>>j.',
  'register-zero': 'yiwj0vepj0ve"0pj0ve"0p',
  'quick-yyp': 'yypwciwteam<Esc>fu.',
  'quick-cc': 'ccreturn<Space>None<Esc>',
  'cgn-dot': '*Ncgnentry<Esc>..',
  'tool-challenge': 'f)Xjfxsname<Esc>Gg~eyyp',
  'again-challenge': ':s/True/False/g<CR>jj@:j@@jdd',
  'ctrl-block': '<C-v>jjjjld',
  'ctrl-block-insert': '<C-v>jjjI//<Space><Esc>',
  'ctrl-block-append': '<C-v>jjjj$A,<Esc>',
  'ctrl-challenge': '<C-a>}j<C-v>jjjld}j5<C-x>oRETRY<Space>=<Space>3<Esc>',
  'jump-fetch': 'ggyiw<C-o>p',
  'select-sort': 'Vjjjj:sort<CR>',
  'replace-challenge': 'Vjjjj:sort<CR>:%s/fish/rice/gc<CR>yyny',
  'indent-line': '==jjj.',
  'indent-challenge': '=Gjjjddjccwelcome();<Esc>',
  'select-inside': 'vi{:s/pet/cat/g<CR>',
  'select-again': 'Vjjjj:s/,/<Space>-<Space>/g<CR>gv:s/hot/warm/g<CR>',
  'stop-log': '/error<CR>nnn',
  'select-fill': 'yypVr=jjjjjyypVr=',
  'select-challenge': 'yypVr=jjVjjjj:sort<CR>gv:s/:/<Space>-/g<CR>=G',
  'task-commit': 'cwFix<Esc>wlxp$xjjjdd',
  'task-list': 'jjxxxxjdd',
  'task-function': 'jjjdipdd',
  'task-version': 'jjf1ci"2.0.0<Esc>j$ciwfalse<Esc>',
  'task-mail': 'jwwwdawfMciwThursday<Esc>jci(final<Space>version<Esc>',
  'task-compose': 'jjj10<C-a>j^<C-v>2jI#<Space><Esc>',
  'task-inline': 'gdf"yt;<C-o>viwpkkkkdj',
  'task-export': 'wyiwjOlog("<C-r>0",<Space>price);<Esc>Goexport<Space>{<Space><C-r>0<Space>};<Esc>',
  'task-unwrap': 'jddjjjjjdd=ip',
  'task-key': 'jj$"+Pjjjj."+ygg',
  'task-to-array': 'jVjjjjj:sort<CR><C-v>jjjjjI<Space><Space>\'<Esc>gv$A\',<Esc>',
  'task-conflict': '/<<<<CR>ddjdd..ndd..jjddnddjdd..',
  'daily-a01': 'jjjjfdkkkG',
  'case-word~2': 'wgUiwjguiw',
  'quick-cc~2': 'jccn<Space>=<Space>w*h<Esc>jccshow(n)<Esc>',
  'insert-wrap~2': 'wciw[<C-r>"](<C-r>")<Esc>',
  'select-sort~2': 'jVjjjj:sort<CR>',
  'select-again~2': 'Vjj:s/,/./g<CR>gv:s/EUR/USD/g<CR>',
};

/** The level with its longer form and the keys that form allows for 3 stars. */
export function withAlike<T extends Level>(level: T): T {
  const text = ALIKE[level.id];
  if (!text) return level;
  const alike = keys(text);
  return { ...level, alike, par: Math.max(parOf(level), alike.length) };
}
