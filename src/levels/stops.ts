import type { MoveLevel } from '../core/types';
import { HJKL, L, LINE, at, end, keys, known, proven } from './helpers';

// ---------- Short stops ----------
// From chapter 25 on almost every level changes text. Between them, a stop is only moving:
// commands from much earlier, and the text does not name them, so the player has to remember.

const page = [
  '<ul class="menu">',
  '  <li class="soldout">Tomato soup</li>',
  '  <li>Fried rice</li>',
  '  <li>Green curry</li>',
  '  <li class="soldout">Dumplings</li>',
  '  <li>Noodles</li>',
  '  <li class="soldout">Mango ice</li>',
  '</ul>',
];

const letter = [
  'Hi Ana, Ben, Cleo, and Dan, hello!',
  'The bus leaves at nine.',
  '',
  'Bring water, a hat,',
  'and good shoes.',
  '',
  'See you there!',
];

const trains = [
  'IC-204 09:15-11:40 platform-3 on-time',
  '    RE-17 09:32-10:05 platform-11 late(+8)',
];

const nested = [
  'function price(cart) {',
  '  if (isEmpty(cart)) {',
  '    return 0;',
  '  }',
  '  return total(cart);',
  '}',
];

const error = [
  'colors.ts:9:22 g is not a hex digit',
  '',
  'export const colors = {',
  '  paper: 0xfdf6e3a0ff,',
  '  ink: 0x073642b1ff,',
  '',
  '  // for the map',
  '  sand: 0xeee8d5c4ff,',
  '  water: 0x268bd2c4aag4ff00,',
  '  grass: 0x859900d3ff,',
  '',
  '  // for the buttons',
  '  save: 0x2aa198e2ff,',
  '};',
];

const log = [
  '08:00 start',
  '08:01 read settings',
  '08:02 connect',
  '08:03 error: no answer',
  '08:04 wait 5 seconds',
  '08:05 connect',
  '08:06 load orders',
  '08:07 error: order 17 is empty',
  '08:08 skip order 17',
  '08:09 send mail',
  '08:10 error: mailbox full',
  '08:11 stop',
];

/** By the id of the level they come after. */
export const STOPS: Readonly<Record<string, MoveLevel>> = {
  'tag-copy': {
    kind: 'move',
    id: 'stop-menu',
    version: 1,
    chapter: 26,
    stop: true,
    title: L('Only looking: sold out'),
    intro: [
      L('A short stop: nothing to change, only moving, with commands you know from before.'),
      L('Which dishes are sold out? Go to every other place with this word, and then back by one.'),
    ],
    newCommands: [],
    text: page,
    start: at(page, 1, 'soldout'),
    goals: [at(page, 4, 'soldout'), at(page, 6, 'soldout'), at(page, 4, 'soldout')],
    allowed: [...LINE, '*', '#', 'n'],
    recommended: { keys: keys('**#'), reason: L('* and # look for the word under the cursor, down and up. Nothing to type, however long the page is.') },
    best: proven('*n#'),
    hints: [L('The cursor is already on the word you are looking for.'), L('`*` finds this word further down. `#` goes up.')],
  },
  'insert-repeat': {
    kind: 'move',
    id: 'stop-letter',
    version: 1,
    chapter: 27,
    stop: true,
    title: L('Only looking: check the commas'),
    intro: [
      L('A short stop: only moving. Before the letter goes out, look at every comma in the first line.'),
      L('Then on to the empty lines between the parts.'),
    ],
    newCommands: [],
    text: letter,
    start: { line: 0, ch: 0 },
    goals: [at(letter, 0, ',', 0), at(letter, 0, ',', 1), at(letter, 0, ',', 2), at(letter, 0, ',', 3), { line: 2, ch: 0 }, { line: 5, ch: 0 }],
    allowed: [...LINE, 'f', 'F', 't', 'T', ';', ',', '{', '}'],
    recommended: { keys: keys('f,;;;}}'), reason: L('Look for a comma once, and ; finds the next one each time. } goes from one empty line to the next.') },
    best: proven('f,;;;}}'),
    hints: [L('You look for the same character four times. You only have to name it once.'), L('`f,` and then `;`. For the empty lines, `}`.')],
  },
  'replace-rest': {
    kind: 'move',
    id: 'stop-trains',
    version: 1,
    chapter: 28,
    stop: true,
    title: L('Only looking: the next train'),
    intro: [
      L('A short stop: only moving. Read the board: the time of the first train, where it leaves, and then the same for the next one.'),
      L('The times are full of signs. Take each one as a single big word.'),
    ],
    newCommands: [],
    text: trains,
    start: { line: 0, ch: 0 },
    goals: [at(trains, 0, '09'), at(trains, 0, 'platform'), at(trains, 1, 'RE'), at(trains, 1, '09'), at(trains, 1, 'platform')],
    allowed: [...LINE, 'W', 'B', 'E', '+', '-'],
    recommended: { keys: keys('WW+WW'), reason: L('W only stops after a space, so a whole time is one step. + goes to the first letter of the next line.') },
    best: proven('WW+WW'),
    hints: [L('With `w` you stop at every sign. Which move only stops after a space?'), L('`W` twice, then `+`, then `W` twice.')],
  },
  'indent-block': {
    kind: 'move',
    id: 'stop-brackets',
    version: 1,
    chapter: 29,
    stop: true,
    title: L('Only looking: which one closes it?'),
    intro: [
      L('A short stop: only moving. Follow the brackets: from the one that opens the function to the one that closes it, and back.'),
      L('Then the same for the if inside it.'),
    ],
    newCommands: [],
    text: nested,
    start: end(nested, 0),
    goals: [at(nested, 5, '}'), end(nested, 0), end(nested, 1), at(nested, 3, '}')],
    allowed: [...HJKL, 'w', 'b', 'e', '0', '^', '$', '%'],
    recommended: { keys: keys('%%j%'), reason: L('% jumps to the other bracket of the pair, so you see what belongs together without counting.') },
    best: proven('%%j%'),
    hints: [L('The cursor is on a bracket. One key goes to its partner.'), L('`%` twice, then `j` and `%`.')],
  },
  'clip-typing': {
    kind: 'move',
    id: 'stop-error',
    version: 1,
    chapter: 30,
    stop: true,
    title: L('Only looking: the error says where'),
    intro: [
      L('A short stop: only moving. The message in the first line gives a line and a column: go there.'),
      L('Then return to the message, to read it once more.'),
    ],
    newCommands: [],
    text: error,
    start: { line: 0, ch: 0 },
    goals: [at(error, 8, 'g'), { line: 0, ch: 0 }],
    allowed: [...LINE, 'count', 'gg', 'G', '|', '<C-o>'],
    recommended: { keys: keys('9G22|<C-o>'), reason: L('The message has both numbers: line 9, column 22. Going to a line is a jump, so one key brings you back.') },
    best: known('9G22|<C-o>'),
    hints: [L('Line 9, column 22. First the line, then the column.'), L('`9G`, then `22|`. `<C-o>` takes you back.')],
  },
  'select-again': {
    kind: 'move',
    id: 'stop-log',
    version: 1,
    chapter: 31,
    stop: true,
    title: L('Only looking: what went wrong?'),
    intro: [
      L('A short stop: only moving. Something went wrong last night. Go from one error in the log to the next.'),
      L('After the last one, return to the first: that is where the trouble started.'),
    ],
    newCommands: [],
    text: log,
    start: { line: 0, ch: 0 },
    goals: [at(log, 3, 'error'), at(log, 7, 'error'), at(log, 10, 'error'), at(log, 3, 'error')],
    allowed: [...HJKL, 'w', 'b', 'e', '0', '^', '$', 'gg', 'G', '/', 'n'],
    recommended: { keys: keys('/err<CR>nnn'), reason: L('Search once. After that, every n is the next error, and after the last one it starts again at the top.') },
    best: known('/err<CR>nnn'),
    hints: [L('Every target is the same word. Look for it once.'), L('`/err` and Enter. Then `n` three times: after the last match it starts again at the top.')],
  },
};
