import type { EditLevel } from '../core/types';
import { FIND, L, at, cmd, keys, known } from './helpers';

// ---------- Chapter 30: the clipboard, in and out of Vim ----------
// Levels here set `clipboard`: the game has its own and never touches the real one.

const MOVES = [...FIND, 'count', 'gg', 'G', '{', '}', '%', '/', 'n'];
const EDITS = ['i', 'a', 'A', 'x', 'u', 'd', 'c', 'dd', 'iw', 'ip', 'p', 'P', '"+'];

const config = ["name = 'My cat page';", "photo = '';", 'size = 300;'];
const notes = ['# To do', '', '- fix the login page', '- write the help text', '', 'Done: 4'];
const area = ['// Areas', '', 'function area(w, h) {', 'const size = w * h;', '      return size;', '  }', '', 'print(area(2, 3));'];
const alarm = ['// Alarm clock', '', 'let hour = 7;', '', 'start(hour);'];

export const CH30: EditLevel[] = [
  {
    kind: 'edit',
    id: 'clip-paste',
    version: 1,
    chapter: 30,
    title: L('From the browser'),
    intro: [
      L('`p` does not paste text you copied in another program. That is in the clipboard, and Vim calls that register `+`.'),
      L('`"+p` pastes it. In this chapter the game shows its own clipboard here and leaves your real one alone.'),
    ],
    newCommands: [cmd('"+', 'the clipboard: "+p pastes what another program copied')],
    text: config,
    start: { line: 0, ch: 0 },
    clipboard: 'https://cats.example/tom.jpg',
    target: ["name = 'My cat page';", "photo = 'https://cats.example/tom.jpg';", 'size = 300;'],
    allowed: [...MOVES, ...EDITS],
    recommended: { keys: keys('jf\'"+p'), reason: L('" names a register, + is the clipboard, and p pastes it after the cursor.') },
    best: known('jf\'"+p'),
    hints: [L('Go to the first of the two quotes. The address is in the clipboard, so paste from that register.'), L("`j`, `f'`, then `\"+p`.")],
  },
  {
    kind: 'edit',
    id: 'clip-typing',
    version: 1,
    chapter: 30,
    title: L('In the middle of a sentence'),
    intro: [L('While you type, `<C-r>` pastes a register, and the clipboard is one: `<C-r>+`.')],
    newCommands: [cmd('<C-r>+', 'while typing: paste the clipboard')],
    text: notes,
    start: at(notes, 2, 'fix'),
    clipboard: 'issue #4127',
    target: ['# To do', '', '- fix the login page (see issue #4127)', '- write the help text', '', 'Done: 4'],
    allowed: [...MOVES, ...EDITS, '<C-r>+'],
    recommended: { keys: keys('A<Space>(see<Space><C-r>+)<Esc>'), reason: L('You type what is yours, paste the number, and go on typing. Vim never leaves Insert mode.') },
    best: known('A<Space>(see<Space><C-r>+)<Esc>'),
    hints: [L('The new text goes at the end of this line, with the copied number inside the brackets.'), L('`A`, type ` (see `, then `<C-r>+`, `)` and Esc.')],
  },
  {
    kind: 'edit',
    id: 'clip-copy',
    version: 1,
    chapter: 30,
    title: L('Out of Vim'),
    intro: [
      L('`"+` works with `y` too: `"+y` copies for other programs, so you can paste it in a chat.'),
      L('A friend wants this function. Straighten it, then copy the whole function to the clipboard.'),
    ],
    newCommands: [],
    text: area,
    start: { line: 3, ch: 0 },
    clipboard: 'lunch at 12?',
    target: ['// Areas', '', 'function area(w, h) {', '  const size = w * h;', '  return size;', '}', '', 'print(area(2, 3));'],
    copyTarget: 'function area(w, h) {\n  const size = w * h;\n  return size;\n}',
    // Without }: "+y} is one key shorter here, and would skip the point.
    allowed: [...MOVES.filter((m) => m !== '}'), ...EDITS, 'y', 'yy', '=', '=='],
    recommended: { keys: keys('=ip"+yip'), reason: L('Both commands use the same text object, so you never look for the start or the end of the function.') },
    best: known('=ip"+yip'),
    hints: [L('Two verbs on the same paragraph: first `=`, then `y` with the clipboard in front.'), L('`=ip`, then `"+yip`.')],
  },
  {
    kind: 'edit',
    id: 'clip-challenge',
    version: 1,
    chapter: 30,
    title: L('Challenge: an answer from the web'),
    intro: [L('No new commands. You copied a function from a web page. Paste it between the two lines, straighten it, and let the alarm start at 6.')],
    newCommands: [],
    text: alarm,
    start: { line: 0, ch: 0 },
    clipboard: '\nfunction start(hour) {\n      if (now() === hour) {\n ring();\n}\n    }\n',
    target: ['// Alarm clock', '', 'let hour = 6;', '', 'function start(hour) {', '  if (now() === hour) {', '    ring();', '  }', '}', '', 'start(hour);'],
    allowed: [...MOVES, ...EDITS, 'r', 'y', 'yy', '=', '=='],
    recommended: { keys: keys('jjf7r6"+p=G'), reason: L('Code from a web page often arrives crooked. Paste it, straighten it, done.') },
    best: known('jjf7r6"+p=G'),
    hints: [L('Fix the hour first. The copied text begins with an empty line, so it goes right below.'), L('`jj`, `f7`, `r6`, then `"+p` and `=G`.')],
  },
];
