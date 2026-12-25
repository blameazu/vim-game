import type { EditLevel, MoveLevel } from '../core/types';
import { FIND, JUMP, LINE, L, at, cmd, keys, known, proven } from './helpers';

// ---------- Chapter 21: Finer moves ----------

const ge1 = ['// sum the price of everything in the cart', '// add shipping_and_handling to the total'];
const pm1 = ['def area(w, h):', '    if w < 0:', '        return 0', '    return w * h'];
const col1 = [
  'src/cart.ts:2:21 and 3:4 unknown names',
  'const shippingFeeTotal = 0;',
  'const discountedSubtotal = price;',
];
const fch = [
  'class Cart:',
  '    def total(self):',
  '        return sum(item.price for item in self.items)',
  '    def count(self):',
  '        return len(self.items)',
];

export const CH21: MoveLevel[] = [
  {
    kind: 'move',
    id: 'move-ge',
    version: 1,
    chapter: 21,
    title: L('Back to the end of a word'),
    intro: [
      L('Gone one word too far? `e` goes forward to the end of a word, and `ge` goes back to the end of the previous one.'),
      L('From the middle of a word, `ge` gets there in one move. With `b` and `e` it takes three. `gE` does the same for big words.'),
    ],
    newCommands: [cmd('ge', 'end of the previous word'), cmd('gE', 'end of the previous big word')],
    text: ge1,
    start: at(ge1, 0, 'everything', 0, 8),
    goals: [at(ge1, 0, 'of', 0, 1), at(ge1, 0, 'price', 0, 4), at(ge1, 1, 'add', 0, 2)],
    allowed: [...LINE, 'ge', 'gE'],
    recommended: { keys: keys('gegejge'), reason: L('Each target is the last letter of the word before the cursor: one ge each.') },
    best: proven('gegejge'),
    hints: [L('Every target is the last letter of the word just before the cursor.'), L('`ge` twice. Then `j` and `ge`.')],
  },
  {
    kind: 'move',
    id: 'move-plus-minus',
    version: 1,
    chapter: 21,
    title: L('Next line, first letter'),
    intro: [
      L('To start at the first letter of the next line, press `+`. `-` does the same going up.'),
      L('With `j` and `^` it takes two keys. `_` is the first letter of this line. `^` does the same: use the one you like.'),
    ],
    newCommands: [cmd('+', 'first letter of the next line'), cmd('-', 'first letter of the line above'), cmd('_', 'first letter of this line')],
    text: pm1,
    start: at(pm1, 0, 'h'),
    goals: [at(pm1, 1, 'if'), at(pm1, 2, 'return'), at(pm1, 1, 'if'), at(pm1, 0, 'def')],
    allowed: [...LINE, '+', '-', '_'],
    recommended: { keys: keys('++--'), reason: L('Every target is the first letter of a line. + and - land there directly, whatever the indent.') },
    best: proven('++--'),
    hints: [L('Every target is the first letter of a line. Go down two lines, then up two, always landing on that letter.'), L('`+` twice, then `-` twice.')],
  },
  {
    kind: 'move',
    id: 'move-column',
    version: 1,
    chapter: 21,
    title: L('Go to a column'),
    intro: [
      L('An error message gives a line and a column? `cart.ts:2:21` is line 2, column 21.'),
      L('Type the column first, then `|`: `21|` goes to column 21 of this line. You do not count letters.'),
    ],
    newCommands: [cmd('|', 'go to the column of the number before it')],
    text: col1,
    start: { line: 0, ch: 0 },
    goals: [{ line: 1, ch: 20 }, { line: 2, ch: 3 }],
    allowed: [...LINE, 'count', 'gg', 'G', '|'],
    recommended: { keys: keys('j21|j4|'), reason: L('The column is in the message. A number and | goes there, even in the middle of a long name.') },
    best: proven('j20lj4|'),
    hints: [L('The first target is line 2, column 21. The second is column 4 of the next line.'), L('`j` and `21|`. Then `j` and `4|`.')],
  },
  {
    kind: 'move',
    id: 'move-fine-challenge',
    version: 1,
    chapter: 21,
    title: L('Challenge: around the class'),
    intro: [L('No new commands. For each target, choose the one that gets you there in the fewest keys.')],
    newCommands: [],
    text: fch,
    start: { line: 0, ch: 0 },
    goals: [at(fch, 1, 'def'), at(fch, 2, 'sum', 0, 2), at(fch, 4, 'return'), at(fch, 3, 'def')],
    allowed: [...JUMP, 'ge', 'gE', '+', '-', '_', '|'],
    recommended: {
      keys: keys('+jeeG-'),
      reason: L('+ and - go straight to the first letter of indented lines, and e reaches the end of a word.'),
      whyLonger: L('7e is one key shorter, but counting seven words ahead is hard; j and ee are easy to see.'),
    },
    best: known('+7eG-'),
    hints: [L('Targets 1, 3 and 4 are the first letters of their lines.'), L('`+`, `j` and `ee`. Then `G` and `-`.')],
  },
];

// ---------- Chapter 22: Small tools ----------

const xs1 = ['print(valuee)', 'let n = 0;'];
const y1 = ['+------+-----+', '| Name | Age |', '| Ann  | 31  |', '| Bo   | 28  |'];
const gt1 = ['hELLO wORLD', 'tHE cAPS lOCK was on'];
const tch = ['def greet(namee):', '    print("hi " + x)', '', 'GREET("bob")'];

export const CH22: EditLevel[] = [
  {
    kind: 'edit',
    id: 'tool-x-s',
    version: 1,
    chapter: 22,
    title: L('X and s'),
    intro: [
      L('Did `f` land on the letter after a typo? `X` deletes the letter before the cursor. You do not go back with `h` first.'),
      L('To turn one letter into a whole word, use `s`: it deletes the letter and starts typing.'),
    ],
    newCommands: [cmd('X', 'delete the letter before the cursor'), cmd('s', 'replace the letter and type')],
    text: xs1,
    start: { line: 0, ch: 0 },
    target: ['print(value)', 'let total = 0;'],
    allowed: [...FIND, 'i', 'x', 'X', 'u', 'a', 's', 'r'],
    recommended: {
      keys: keys('f)XjFnstotal<Esc>'),
      reason: L('f) lands on the bracket, so X deletes the extra e before it. s turns the one-letter name into a word.'),
    },
    best: known('f)XjFnstotal<Esc>'),
    hints: [L('Delete the second e, then turn n into total.'), L('`f)` and `X`. Then `j`, `Fn`, `s`, total and Esc.')],
  },
  {
    kind: 'edit',
    id: 'tool-y',
    version: 2,
    chapter: 22,
    title: L('Y copies the line'),
    intro: [L('You need the same line in more places? `Y` copies the whole line in one key, `yy` takes two.'), L('One copy is enough for many places: `p` pastes it as often as you like.')],
    newCommands: [cmd('Y', 'copy the whole line')],
    text: y1,
    start: { line: 0, ch: 0 },
    target: ['+------+-----+', '| Name | Age |', '+------+-----+', '| Ann  | 31  |', '| Bo   | 28  |', '+------+-----+'],
    allowed: [...LINE, 'gg', 'G', 'i', 'x', 'u', 'Y', 'p', 'P', 'dd'],
    recommended: { keys: keys('YjpGp'), reason: L('Y is yy in one key. You copy the border once, and paste it under the names of the columns and at the end.') },
    best: known('YjpGp'),
    hints: [L('The same line is missing in two places. How often do you have to copy it?'), L('Start with `Y`. `p` pastes below the line of the cursor.')],
  },
  {
    kind: 'edit',
    id: 'tool-g-tilde',
    version: 1,
    chapter: 22,
    title: L('Caps Lock was on'),
    intro: [
      L('You typed with Caps Lock on? `g~` switches the case of all the text a motion covers. `g~~` does the whole line.'),
      L('With `~` you would have to count the letters.'),
    ],
    newCommands: [cmd('g~', 'switch case over a motion'), cmd('g~~', 'switch case of the line')],
    text: gt1,
    start: { line: 0, ch: 0 },
    target: ['Hello World', 'The Caps Lock was on'],
    allowed: [...LINE, 'count', 'i', 'x', 'u', '~', 'g~', 'g~~'],
    recommended: { keys: keys('g~~jg~3w'), reason: L('Every letter of line 1 has the wrong case: g~~. On line 2 only the first three words: g~3w.') },
    best: known('g~~jg~3w'),
    hints: [L('Line 1 is all wrong. On line 2, was on is already right.'), L('`g~~`. Then `j` and `g~3w`.')],
  },
  {
    kind: 'edit',
    id: 'tool-challenge',
    version: 2,
    chapter: 22,
    title: L('Challenge: fix the greeting'),
    intro: [L('No new commands. Fix the typo, the short name and the shouting call, then greet bob twice.')],
    newCommands: [],
    text: tch,
    start: { line: 0, ch: 0 },
    target: ['def greet(name):', '    print("hi " + name)', '', 'greet("bob")', 'greet("bob")'],
    allowed: [...JUMP, 'i', 'x', 'X', 'u', 'a', 's', 'r', 'c', 'd', 'y', 'yy', 'Y', 'p', 'P', '~', 'g~', 'g~~', 'gu', 'guu', 'iw', 'dd'],
    recommended: {
      keys: keys('f)Xjfxsname<Esc>Gg~eYp'),
      reason: L('Each fix uses the smallest tool: X for the extra letter, s for the name, g~e for the word, Y and p for the copy.'),
    },
    best: known('f)Xjfxsname<Esc>Gg~eYp'),
    hints: [L('Go from top to bottom. Each fix has its own small command.'), L('Start with `f)` and `X`. For the shouting there is `g~e`.')],
  },
];

// ---------- Chapter 23: Do it again ----------

const ac1 = ['f(a,b)', 'g(x,y,z)', 'h(1,2,3,4)'];
const cd1 = ['outline: red;', 'border: 1px solid black;'];
const ach = ['DEBUG = True', 'msg = "a,b"', 'VERBOSE = True', 'CACHE = True', 'trace()'];

export const CH23: EditLevel[] = [
  {
    kind: 'edit',
    id: 'again-at-colon',
    version: 1,
    chapter: 23,
    title: L('Repeat the last : command'),
    intro: [
      L('Another line needs the `:` command you just typed? `.` does not repeat those. Go to that line and press `@:`, and it runs there again.'),
      L('After `@:`, `@@` repeats it once more.'),
    ],
    newCommands: [cmd('@:', 'run the last : command again')],
    text: ac1,
    start: { line: 0, ch: 0 },
    target: ['f(a, b)', 'g(x, y, z)', 'h(1, 2, 3, 4)'],
    allowed: [...LINE, 'count', 'gg', 'G', 'i', 'a', 'x', 'u', ':s', '@:', '@@'],
    recommended: { keys: keys(':s/,/,<Space>/g<CR>j@:j@@'), reason: L('Type the :s command once. Every next line is j and two keys.') },
    best: known(':s/,/,<Space>/g<CR>j@:j@@'),
    hints: [L('Put a space after every comma, on every line.'), L('`:s/,/, /g` and Enter. Then `j@:` and `j@@`.')],
  },
  {
    kind: 'edit',
    id: 'again-count-dot',
    version: 1,
    chapter: 23,
    title: L('A number before the dot'),
    intro: [
      L('If the next place needs more of the same change, you do not have to start over: put a number before `.`, and it repeats the change with that number.'),
      L('After changing one word to `none` with `cw`, press `3.` to replace the next three words with a single `none`.'),
    ],
    newCommands: [cmd('1-9', 'a number before . replaces the old number')],
    text: cd1,
    start: at(cd1, 0, 'red'),
    target: ['outline: none;', 'border: none;'],
    allowed: [...LINE, 'f', 'F', ';', ',', '+', '-', 'count', 'c', 'x', 'u', 'i', '.'],
    recommended: { keys: keys('cwnone<Esc>jF13.'), reason: L('The word none is typed once. 3. changes the next three words to it.') },
    best: known('cwnone<Esc>jF13.'),
    hints: [L('Change one word on the first line. On the next line, the same change has to cover three words.'), L('`cw`, none and Esc. Then `jF1` and `3.`.')],
  },
  {
    kind: 'edit',
    id: 'again-challenge',
    version: 1,
    chapter: 23,
    title: L('Challenge: switch it all off'),
    intro: [L('No new commands. Turn every True into False, leave msg alone and delete the trace() line.')],
    newCommands: [],
    text: ach,
    start: { line: 0, ch: 0 },
    target: ['DEBUG = False', 'msg = "a,b"', 'VERBOSE = False', 'CACHE = False'],
    allowed: [...JUMP, '+', '-', 'i', 'a', 'x', 'u', 'c', 'd', 'dd', 'iw', ':s', '@:', '@@'],
    recommended: {
      keys: keys(':s/True/False/<CR>jj@:j@@jdd'),
      reason: L('Type the :s command once; @: and @@ repeat it on the lines that need it.'),
      whyLonger: L('Tru and Fals save three keys and still work, but whole words are easier to read and check.'),
    },
    best: known(':s/Tru/Fals<CR>jj@:j@@jdd'),
    hints: [L('Three lines need False, and trace() goes.'), L('`:s/True/False/` on line 1, then `jj@:`, `j@@` and `jdd`.')],
  },
];
