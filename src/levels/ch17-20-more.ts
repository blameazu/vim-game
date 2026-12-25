import type { EditLevel } from '../core/types';
import { FIND, HJKL, JUMP, LINE, L, at, cmd, keys, known } from './helpers';

// ---------- Chapter 17: Quick fixes ----------

const qx1 = ['retrun value;', 'if (x => 0) {'];
const qd1 = ['1. Open the file', '3. Save the file', '2. Edit the file'];
const qy1 = ['const user = get("user");'];
const qc1 = ['def load(path):', '    raise NotImplementedError("later")'];
const qch = ['def area(w, h):', '    return totla', '    total = w * h', '', 'print(area(2, 5))'];

export const CH17: EditLevel[] = [
  {
    kind: 'edit',
    id: 'quick-xp',
    version: 1,
    chapter: 17,
    title: L('Swap two letters'),
    intro: [
      L('Typed two letters in the wrong order? `xp` swaps them: `x` cuts the letter under the cursor, and `p` puts it back after the next one.'),
      L('Put the cursor on the first of the two letters.'),
    ],
    newCommands: [],
    text: qx1,
    start: { line: 0, ch: 0 },
    target: ['return value;', 'if (x >= 0) {'],
    allowed: [...FIND, 'i', 'x', 'u', 'a', 'p', 'P'],
    recommended: {
      keys: keys('frxpjf=xp'),
      reason: L('A swapped pair is the most common typo. xp fixes it in two keys, without typing either letter again.'),
    },
    best: known('frxpjf=xp'),
    hints: [L('Go to the first letter of each swapped pair.'), L('`fr` and `xp`. Then `j`, `f=` and `xp`.')],
  },
  {
    kind: 'edit',
    id: 'quick-ddp',
    version: 1,
    chapter: 17,
    title: L('Swap two lines'),
    intro: [L('Two lines in the wrong order? `ddp` swaps a line with the one below it: `dd` cuts the line, and `p` puts it back under the next one.')],
    newCommands: [],
    text: qd1,
    start: { line: 0, ch: 0 },
    target: ['1. Open the file', '2. Edit the file', '3. Save the file'],
    allowed: [...LINE, 'gg', 'G', 'i', 'x', 'u', 'd', 'dd', 'y', 'yy', 'p', 'P'],
    recommended: {
      keys: keys('jddp'),
      reason: L('Moving a line is cutting it and putting it back one line lower. No retyping.'),
    },
    best: known('jddp'),
    hints: [L('Go to step 3 and move that line one down: cut it, then paste it below.'), L('`j`, then `ddp`.')],
  },
  {
    kind: 'edit',
    id: 'quick-yyp',
    version: 1,
    chapter: 17,
    title: L('Copy a line, then change it'),
    intro: [
      L('When the new line looks like an old one, copy it with `yyp` and change only what differs.'),
      L('`.` repeats the change on the second word.'),
    ],
    newCommands: [],
    text: qy1,
    start: { line: 0, ch: 0 },
    target: ['const user = get("user");', 'const team = get("team");'],
    allowed: [...FIND, 'i', 'x', 'u', 'a', 'c', 'd', 'y', 'yy', 'p', 'P', 'iw', '.'],
    recommended: {
      keys: keys('yypwcwteam<Esc>fu.'),
      reason: L('The copy keeps const, get, the quotes and the semicolon. You only type team once; . types it again.'),
    },
    best: known('yypwcwteam<Esc>fu.'),
    hints: [L('Copy the line, then change both user words.'), L('`yyp`, `w`, `cwteam` and Esc. Then `fu` and `.`.')],
  },
  {
    kind: 'edit',
    id: 'quick-cc',
    version: 1,
    chapter: 17,
    title: L('Replace a whole line'),
    intro: [L('When a whole line has to be written again, press `S` or `cc`. The text goes, the indent stays, and you type.')],
    newCommands: [cmd('S', 'replace the whole line'), cmd('cc', 'replace the whole line (same as S)')],
    text: qc1,
    start: at(qc1, 1, 'later'),
    target: ['def load(path):', '    return None'],
    allowed: [...FIND, 'i', 'a', 'A', 'I', 'x', 'u', 'd', 'c', 'C', 'D', 'dd', 'o', 'O', 'cc', 'S'],
    recommended: {
      keys: keys('Sreturn<Space>None<Esc>'),
      reason: L('0 and C would delete the indent too.'),
    },
    best: known('Sreturn<Space>None<Esc>'),
    hints: [L('Nothing on line 2 stays, only its indent. One key empties the line and lets you type.'), L('`S`, type return None, then Esc.')],
  },
  {
    kind: 'edit',
    id: 'quick-challenge',
    version: 2,
    chapter: 17,
    title: L('Three quick fixes'),
    intro: [L('Challenge: two lines are in the wrong order, one word has a typo, and the last line is needed twice, the second time with 4.')],
    newCommands: [],
    text: qch,
    start: { line: 0, ch: 0 },
    target: ['def area(w, h):', '    total = w * h', '    return total', '', 'print(area(2, 5))', 'print(area(4, 5))'],
    allowed: [...FIND, 'gg', 'G', 'i', 'a', 'x', 'u', 'r', 'c', 'd', 'p', 'P', 'iw', 'cc', 'S', 'dd', 'yy'],
    recommended: {
      keys: keys('jddpflxpGyypf2r4'),
      reason: L('ddp swaps the lines, xp swaps the letters, and yyp saves typing the last line again. Each fix is three keys or fewer.'),
    },
    best: known('jddpflxpGyypf2r4'),
    hints: [L('Swap two lines, swap two letters, copy a line.'), L('`jddp`, then `flxp`. Then `Gyyp`, `f2` and `r4`.')],
  },
];

// ---------- Chapter 18: Search and change ----------

const sb1 = ['// dev: npm run dev', 'const config = {', "  host: 'dev.shop.test',", '  port: 8080,', '  retries: 3,', '  timeout: 30,', "  mail: 'dev.mail.test',", '};'];
const sg1 = ['let item = get();', 'use(item);', 'save(item, items);'];
const sch = ['let hits = 0;', '// two hits per page', 'for (const p of pages) hits++;', 'log(hits);'];

export const CH18: EditLevel[] = [
  {
    kind: 'edit',
    id: 'search-back',
    version: 2,
    chapter: 18,
    title: L('Search upward'),
    intro: [
      L('If what you want is above the cursor, search with `?`. `/` would go down first.'),
      L('`n` goes on in the same direction, and `N` turns around.'),
      L('The shop goes live: change both addresses, and leave the note at the top.'),
    ],
    newCommands: [cmd('?', 'search upward: ?word then Enter'), cmd('N', 'the match in the other direction')],
    text: sb1,
    start: { line: 4, ch: 0 },
    target: ['// dev: npm run dev', 'const config = {', "  host: 'live.shop.test',", '  port: 8080,', '  retries: 3,', '  timeout: 30,', "  mail: 'live.mail.test',", '};'],
    allowed: [...HJKL, 'w', 'b', 'e', '0', '^', '$', 'gg', 'G', '/', 'n', 'N', '?', 'i', 'a', 'x', 'u', 'r', 'c', '.'],
    recommended: {
      keys: keys('?dev<CR>cwlive<Esc>N.'),
      reason: L('The other address is below, so N gets it. n would go up to the note.'),
    },
    best: known('?dev<CR>cwlive<Esc>N.'),
    hints: [L('Which address is nearer, and is it above or below you?'), L('Start with `?dev` and Enter. `N` takes you down again.')],
  },
  {
    kind: 'edit',
    id: 'cgn-dot',
    version: 1,
    chapter: 18,
    title: L('Change the next match'),
    intro: [
      L('When the same word has to change in several places, put the cursor on it and press `*` to search for it.'),
      L('Then `cgn`, the new word, Esc, and one is done. `gn` is the next match.'),
      L('From now on each `.` changes one more, and after the last one it starts again at the top. With `cw` it would be `n` and `.` every time.'),
    ],
    newCommands: [cmd('gn', 'the next match of your last search: cgn changes it, dgn deletes it')],
    text: sg1,
    start: at(sg1, 0, 'item'),
    target: ['let entry = get();', 'use(entry);', 'save(entry, items);'],
    allowed: [...FIND, 'gg', 'G', '/', 'n', 'N', '*', '#', 'i', 'a', 'x', 'u', 'c', 'd', 'iw', 'gn', '.'],
    recommended: {
      keys: keys('*cgnentry<Esc>..'),
      reason: L('* looks for whole words, so items is not changed. With :%s/item/entry/g it would be.'),
    },
    best: known('*cgnentry<Esc>..'),
    hints: [L('Search for the word under the cursor first. Then change one match and repeat.'), L('`*`, `cgnentry` and Esc. Then `..`.')],
  },
  {
    kind: 'edit',
    id: 'search-challenge',
    version: 2,
    chapter: 18,
    title: L('Rename, but not in the comment'),
    intro: [L('Challenge: rename the variable hits to score. The comment stays as it is.')],
    newCommands: [],
    text: sch,
    start: at(sch, 0, 'hits'),
    target: ['let score = 0;', '// two hits per page', 'for (const p of pages) score++;', 'log(score);'],
    allowed: [...FIND, 'gg', 'G', '/', 'n', 'N', '?', '*', '#', 'i', 'a', 'x', 'u', 'c', 'd', 'iw', 'gn', '.'],
    recommended: {
      keys: keys('*ncgnscore<Esc>..'),
      reason: L('n skips the match you want to keep. After that, cgn and . change the others, and . even wraps around to the first line.'),
    },
    best: known('*ncgnscore<Esc>..'),
    hints: [L('Search for hits, skip the comment, then change and repeat.'), L('`*` and `n`. Then `cgnscore`, Esc and `..`.')],
  },
];

// ---------- Chapter 19: More text objects ----------

const oa1 = ['call("some old text");', "name = 'Ada Lovelace';"];
const op1 = ['function b() {', '  return a();', '}', '', 'function a() {', '  return 1;', '}', '', 'main();'];
const ob1 = ['create table shop (', '  tags  text[10],', '  id    int(11),', '  name  text', ');'];
const ot1 = ['Start the shop with `python server.py`.', 'The settings are in `config.ini`.'];
const og1 = ['let a: Map<string, number> = new Map();', 'let b: Map<string, number> = new Map();'];
const och = ["if (user.name === 'admin') {", '  allow(`all`);', '}'];
const OBJ = ['i', 'a', 'x', 'u', 'c', 'd', 'iw', 'aw', 'i"', 'a"', "i'", 'i(', '.'];

export const CH19: EditLevel[] = [
  {
    kind: 'edit',
    id: 'obj-around',
    version: 1,
    chapter: 19,
    title: L('Quotes and all'),
    intro: [
      L('To delete a string with its quotes, press `da"`. `di"` would leave the quotes.'),
      L('Single quotes work the same way: `ci\'` changes what is inside.'),
    ],
    newCommands: [cmd('a"', 'a string with its quotes, after d, c, y or v'), cmd("i'", "inside ' ', after d, c, y or v")],
    text: oa1,
    start: at(oa1, 0, 'old'),
    target: ['call();', "name = 'Grace';"],
    // Not i(: here `di(` takes the same text away.
    allowed: [...FIND, ...OBJ.filter((c) => c !== 'i(')],
    recommended: {
      keys: keys("da\"jfAci'Grace<Esc>"),
      reason: L('You start in the middle of the string, and that is fine.'),
    },
    best: known("da\"jfAci'Grace<Esc>"),
    hints: [L('Delete the whole string, then change the name inside its quotes.'), L("`da\"`. Then `j`, `fA` and `ci'Grace`.")],
  },
  {
    kind: 'edit',
    id: 'obj-brackets',
    version: 1,
    chapter: 19,
    title: L('Brackets and all'),
    intro: [
      L('This table no longer needs the sizes, so the brackets go too: `da(` deletes ( ) and everything inside.'),
      L('`a[` and `a{` do the same for [ ] and { }.'),
    ],
    newCommands: [cmd('a(', '( ) with everything inside, after d, c, y or v'), cmd('a[', '[ ] with everything inside'), cmd('a{', '{ } with everything inside')],
    text: ob1,
    start: at(ob1, 1, '10'),
    target: ['create table shop (', '  tags  text,', '  id    int,', '  name  text', ');'],
    allowed: [...FIND, ...OBJ, 'a(', 'a[', 'a{'],
    recommended: { keys: keys('da[jda('), reason: L('If the brackets should stay, use di( instead.') },
    best: known('da[jda('),
    hints: [L('The cursor is inside the first pair already. Take the text and its brackets in one go.'), L('`da[`, then `j` and `da(`.')],
  },
  {
    kind: 'edit',
    id: 'obj-ap',
    version: 1,
    chapter: 19,
    title: L('Move a paragraph'),
    intro: [
      L('To move a whole function, take the empty line after it too.'),
      L('`dap` cuts both, and `p` pastes them somewhere else.'),
    ],
    newCommands: [cmd('ap', 'a paragraph with its empty line, after d, c, y or v')],
    text: op1,
    start: { line: 0, ch: 0 },
    target: ['function a() {', '  return 1;', '}', '', 'function b() {', '  return a();', '}', '', 'main();'],
    allowed: [...JUMP, 'i', 'x', 'u', 'd', 'dd', 'y', 'yy', 'p', 'P', 'ip', 'ap', '.'],
    recommended: {
      keys: keys('dap}p'),
      reason: L('After dip you would have to add an empty line yourself.'),
    },
    best: known('dap}p'),
    hints: [L('Cut the first function with its empty line, and put it after the second.'), L('`dap`, then `}` and `p`.')],
  },
  {
    kind: 'edit',
    id: 'obj-tick',
    version: 1,
    chapter: 19,
    title: L('Between backticks'),
    intro: [
      L('To change text between backticks, like `` `npm start` `` in a README, press `` ci` ``.'),
      L('As with `i"`, you do not have to go there first. Vim takes the next pair on the line.'),
    ],
    newCommands: [cmd('i`', 'inside backticks, after d, c, y or v')],
    text: ot1,
    start: { line: 0, ch: 0 },
    target: ['Start the shop with `npm start`.', 'The settings are in `.env`.'],
    allowed: [...FIND, ...OBJ, 'i`'],
    recommended: {
      keys: keys('ci`npm<Space>start<Esc>jci`.env<Esc>'),
      reason: L('Quotes, brackets, backticks: one command, and only the last key differs.'),
    },
    best: known('ci`npm<Space>start<Esc>jci`.env<Esc>'),
    hints: [L('Both pieces of text are between backticks. You do not have to go there first.'), L('`` ci` ``, type npm start, Esc. Then `j` and `` ci` `` again.')],
  },
  {
    kind: 'edit',
    id: 'obj-angle',
    version: 1,
    chapter: 19,
    title: L('Inside angle brackets'),
    intro: [L('To change the types in Map<string, number>, go inside the < > and press `ci<`. You change both at once.')],
    newCommands: [cmd('i<', 'inside < >, after d, c, y or v')],
    text: og1,
    start: { line: 0, ch: 0 },
    target: ['let a: Map<number, string> = new Map();', 'let b: Map<number, string> = new Map();'],
    allowed: [...FIND, ...OBJ, 'i<'],
    recommended: {
      keys: keys('f<ci<number,<Space>string<Esc>j.'),
      reason: L('No changing them one by one. The next line looks the same, so j and . do it.'),
    },
    best: known('f<ci<number,<Space>string<Esc>j.'),
    hints: [L('Change what is inside the < >, then repeat on the next line.'), L('`f<`, `ci<`, type number, string, Esc. Then `j.`.')],
  },
  {
    kind: 'edit',
    id: 'obj-more-challenge',
    version: 2,
    chapter: 19,
    title: L('Two kinds of quotes'),
    intro: [L('Challenge: the role is root, and it may only read.')],
    newCommands: [],
    text: och,
    start: { line: 0, ch: 0 },
    target: ["if (user.name === 'root') {", '  allow(`read`);', '}'],
    allowed: [...FIND, ...OBJ, 'i<', 'a(', 'a[', 'a{', 'i`'],
    recommended: {
      keys: keys("fdci'root<Esc>jFlci`read<Esc>"),
      reason: L("Get anywhere inside each string and change what is inside: ci' for single quotes, ci` for backticks."),
    },
    best: known("fdci'root<Esc>jFlci`read<Esc>"),
    hints: [L('Change inside the single quotes, then inside the backticks.'), L("`fd` and `ci'root`, Esc. Then `j`, `Fl` and `` ci`read ``.")],
  },
];

// ---------- Chapter 20: Ex commands ----------

const en1 = ['const a = 1', 'const b = 2', 'let c = a + b', 'c += 1', 'print(c)', 'save(c)', 'done()'];
const es1 = ["import zod from 'zod';", "import axios from 'axios';", "import react from 'react';", "import lodash from 'lodash';", "import dayjs from 'dayjs';", "import vite from 'vite';"];
const ech = ['  "zod"', '  "request" old', '  "axios"', '  "grunt" old', '  "react"', '  "lodash"', '  "bower" old', '  "dayjs"', '  "webpack" old', '  "vite"'];

export const CH20: EditLevel[] = [
  {
    kind: 'edit',
    id: 'ex-norm',
    version: 2,
    chapter: 20,
    title: L('The same keys on every line'),
    intro: [
      L('When every line needs the same small edit, you would have to press `.` on each one.'),
      L('`:%norm A;` presses `A;` on every line of the file (`%`). Any Normal mode keys can go after `norm`.'),
    ],
    newCommands: [cmd(':norm', 'run Normal-mode keys on lines: :%norm A;')],
    text: en1,
    start: { line: 0, ch: 0 },
    target: en1.map((l) => l + ';'),
    allowed: [...JUMP, 'i', 'a', 'A', 'x', 'u', 'o', 'O', 'dd', '.', ':norm'],
    recommended: {
      keys: keys(':%norm<Space>A;<CR>'),
      reason: L('One command, and all seven lines have their ;.'),
    },
    best: known(':%norm<Space>A;<CR>'),
    hints: [L('On one line you would press `A;`. Let Vim press the same keys on every line.'), L('`:%norm A;` and Enter.')],
  },
  {
    kind: 'edit',
    id: 'ex-sort',
    version: 2,
    chapter: 20,
    title: L('Sort the lines'),
    intro: [L('To put a list in order from A to Z, type `:sort`. `:sort!` goes from Z to A.')],
    newCommands: [cmd(':sort', 'sort the lines: :sort')],
    text: es1,
    start: { line: 0, ch: 0 },
    target: [...es1].sort(),
    allowed: [...JUMP, 'i', 'x', 'u', 'dd', 'p', 'P', ':sort'],
    recommended: {
      keys: keys(':sort<CR>'),
      reason: L('With dd and p, even six lines take a lot of moving.'),
    },
    best: known(':sort<CR>'),
    hints: [L('You do not have to move any line yourself. One `:` command puts them in order.'), L('`:sort` and Enter.')],
  },
  {
    kind: 'edit',
    id: 'ex-challenge',
    version: 2,
    chapter: 20,
    title: L('Tidy the list'),
    intro: [L('Challenge: the packages marked old can go. Sort the others and end every line with a comma.')],
    newCommands: [],
    text: ech,
    start: { line: 0, ch: 0 },
    target: ech.filter((l) => !l.endsWith('old')).sort().map((l) => l + ','),
    allowed: [...JUMP, 'i', 'a', 'A', 'x', 'u', 'dd', 'p', 'P', '.', ':g', ':v', ':sort', ':norm'],
    recommended: {
      keys: keys(':g/old/d<CR>:sort<CR>:%norm<Space>A,<CR>'),
      reason: L('Three `:` commands: one deletes, one sorts, one adds the commas. A longer list takes no more keys.'),
      whyLonger: L('Here only old has ld in it, so `:g/ld/d` would do. The whole word is easier to check.'),
    },
    best: known(':g/ld/d<CR>:sort<CR>:%norm<Space>A,<CR>'),
    hints: [L('The old ones first: `:g` deletes every line with a word in it. Then sort, then the commas.'), L('`:g/old/d` and Enter. Then `:sort` and Enter. Then `:%norm A,` and Enter.')],
  },
];
