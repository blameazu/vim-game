import type { EditLevel, MoveLevel } from '../core/types';
import { ALL, BASIC_EDIT, FIND, LINE, L, at, cmd, keys, known, proven } from './helpers';

// ---------- Chapter 9: WORDs (W B E) ----------

const WORD = ['W', 'B', 'E'];
const w1 = ['cd ~/projects/vim-game && npm run dev', 'git commit -m "fix: typo in README.md"', 'open http://localhost:5173/index.html'];
const w2 = ['email: ada@lovelace.dev (work)', 'files: a.txt,b.txt,c.txt and more', 'version: v1.2.3-beta.rc1 ok'];
const w3 = ['total = price.amount * order.items.length;', 'log(user.profile.name, user.id);'];
const w4 = [
  '[server]',
  'host = api.example.com  # public',
  'port = 8080',
  '',
  '[paths]',
  'logs = /var/log/app/out.log  # rotated daily',
  'cache = ~/.cache/app-data  # safe to delete',
  '',
  'docs: https://example.com/docs#config (v2)',
];

export const CH9: MoveLevel[] = [
  {
    kind: 'move',
    id: 'word-W-B',
    version: 1,
    chapter: 9,
    title: L('Big words'),
    intro: [
      L('A path or a link is in the way? `w` stops at every dot, slash and dash. `W` only stops at spaces.'),
      L('So `W` jumps over all of it in one key. `B` does the same backward.'),
    ],
    newCommands: [cmd('W', 'next big word (only spaces count)'), cmd('B', 'back one big word')],
    text: w1,
    start: { line: 0, ch: 0 },
    goals: [at(w1, 0, '&&'), at(w1, 1, 'typo'), at(w1, 2, 'http'), at(w1, 1, '-m')],
    allowed: [...LINE, 'W', 'B'],
    recommended: { keys: keys('WWjBjBkW'), reason: L('W skips the whole ~/projects/vim-game path, and B jumps back to the start of a link however long it is.') },
    best: proven('wWjbjBkw'),
    hints: [L('Target 1 is two big words to the right.'), L('Press `W` twice.')],
  },
  {
    kind: 'move',
    id: 'word-E',
    version: 1,
    chapter: 9,
    title: L('End of a big word'),
    intro: [L('You want the end of an email address or a version number? `e` stops at every dot in it. `E` gets there in one key.'), L('Both are one big word: it ends at the last letter or sign before a space.')],
    newCommands: [cmd('E', 'end of a big word')],
    text: w2,
    start: { line: 0, ch: 0 },
    goals: [at(w2, 0, 'dev', 0, 2), at(w2, 1, 'c.txt', 0, 4), at(w2, 2, 'v1')],
    allowed: [...LINE, ...WORD],
    recommended: { keys: keys('WEjEjB'), reason: L('E lands on the last letter of the email in one key; e would stop at every dot and @.') },
    best: proven('wEjljB'),
    hints: [L('Target 1 is the last letter of the email address.'), L('`W` to the email, then `E`.')],
  },
  {
    kind: 'move',
    id: 'word-choice',
    version: 1,
    chapter: 9,
    title: L('Small or big'),
    intro: [L('Both kinds of word are useful.'), L('Use `W`, `B` and `E` to cross a long name, and `w`, `b` and `e` to step inside it.')],
    newCommands: [],
    text: w3,
    start: { line: 0, ch: 0 },
    goals: [at(w3, 0, 'amount'), at(w3, 0, 'length'), at(w3, 1, 'name'), at(w3, 1, 'id')],
    allowed: [...LINE, ...WORD],
    recommended: {
      keys: keys('wEb$bj0EbWww'),
      reason: L('E crosses price.amount at once, then b steps back into it. The same trick finds name.'),
      whyLonger: L('The shortest path mixes w and E in a way that is hard to plan. This one uses the same idea each time.'),
    },
    best: proven('wEb$bwEbWwl'),
    hints: [L('"amount" is inside the big word price.amount.'), L('`w`, then `E` to the end of price.amount, then `b`.')],
  },
  {
    kind: 'move',
    id: 'word-challenge',
    version: 1,
    chapter: 9,
    title: L('Config file'),
    intro: [L('Challenge: paths, links and comments. Pick the right size of word for each jump.')],
    newCommands: [],
    text: w4,
    start: { line: 0, ch: 0 },
    goals: [at(w4, 1, 'com', 0, 2), at(w4, 5, 'log ', 0, 2), at(w4, 6, '#'), at(w4, 8, 'config', 0, 5), at(w4, 8, '(')],
    // No f/t here: with them the solver needs minutes to prove the shortest path.
    allowed: [...LINE, 'count', 'gg', 'G', '{', '}', '%', ...WORD],
    recommended: {
      keys: keys('jWWE4jEjWGWEW'),
      reason: L('E reaches the end of a path or link in one key, and W hops from word to comment.'),
      whyLonger: L('Counts like 9e and 7W are shorter, but counting big words by eye is hard.'),
    },
    best: proven('9e9E7W5Ew'),
    hints: [L('Target 1 is the end of api.example.com.'), L('`j`, then `WW`, then `E`.')],
  },
];

// ---------- Chapter 10: line shortcuts (I D C J ~) ----------

export const LINE_KEYS = ['I', 'D', 'C', 'J', '~'];
const SHORT = [...ALL, ...LINE_KEYS];
const i1 = ['print("start")', 'print("middle")', 'print("end")'];
const dc1 = ['const total = 0; // TODO remove this comment', 'let name = "old value";'];
const j1 = ['Vim is', 'a modal', 'editor.', '', 'It is', 'fast.'];
const t1 = ['the vim editor', 'MAKE THIS QUIET'];
const x10 = ['function greet(name) {', '  console.log("hi " +', '    name);', '  return; // nothing to return', '}'];

export const CH10: EditLevel[] = [
  {
    kind: 'edit',
    id: 'line-I',
    version: 1,
    chapter: 10,
    title: L('Start of the line'),
    intro: [L('Something is missing at the start of the line? `I` starts typing at its first letter. With `^` and `i` it takes two keys.'), L('It is the partner of `A`, which types at the end.')],
    newCommands: [cmd('I', 'insert at the start of the line')],
    text: i1,
    start: { line: 0, ch: 6 },
    target: ['# print("start")', '# print("middle")', '# print("end")'],
    allowed: [...ALL, 'I'],
    recommended: { keys: keys('I#<Space><Esc>j.j.'), reason: L('I gets to the line start and into Insert mode in one key, and . repeats it on the next lines.') },
    best: known('I#<Space><Esc>j.j.'),
    hints: [L('All three lines get "# " at the start. Type it once and repeat it on the others.'), L('`I`, type `# `, Esc. Then `j.`.')],
  },
  {
    kind: 'edit',
    id: 'line-D-C',
    version: 1,
    chapter: 10,
    title: L('To the end of the line'),
    intro: [L('The rest of the line has to go? `D` deletes from the cursor to the end.'), L('`C` does the same, then starts typing. They are short for `d$` and `c$`.')],
    newCommands: [cmd('D', 'delete to the end of the line'), cmd('C', 'change to the end of the line')],
    text: dc1,
    start: { line: 0, ch: 0 },
    target: ['const total = 0;', 'let name = getName();'],
    allowed: [...ALL, 'I', 'D', 'C'],
    recommended: { keys: keys('f;lDjF"CgetName();<Esc>'), reason: L('D and C clear the rest of the line in one key, however long it is.') },
    best: known('f;lDjF"CgetName();<Esc>'),
    hints: [L('Remove the comment on line 1. On line 2, replace everything from the quote on.'), L('`f;` `l` `D`. Then `j` `F"` `C`.')],
  },
  {
    kind: 'edit',
    id: 'line-J',
    version: 1,
    chapter: 10,
    title: L('Join lines'),
    intro: [L('A sentence is spread over several lines? `J` joins the next line onto this one, with one space between.'), L('Spaces at the start of the joined line go away. You do not delete them yourself.')],
    newCommands: [cmd('J', 'join the next line')],
    text: j1,
    start: { line: 0, ch: 0 },
    target: ['Vim is a modal editor.', '', 'It is fast.'],
    allowed: [...ALL, 'I', 'D', 'C', 'J'],
    recommended: { keys: keys('JJjjJ'), reason: L('Each J removes a line break and adds the space for you.') },
    best: known('JJjjJ'),
    hints: [L('Bring the lines below up to this one until the sentence is whole. Then do it again for the second one.'), L('Press `J` twice, then go to "It is".')],
  },
  {
    kind: 'edit',
    id: 'line-tilde',
    version: 1,
    chapter: 10,
    title: L('Big and small letters'),
    intro: [L('Only the case is wrong? You do not have to type the letter again: `~` switches it between upper and lower case, then moves right.'), L('With a number, `15~` switches 15 letters at once. Spaces count too.')],
    newCommands: [cmd('~', 'switch upper and lower case')],
    text: t1,
    start: { line: 0, ch: 0 },
    target: ['The Vim editor', 'make this quiet'],
    allowed: SHORT,
    recommended: { keys: keys('~w~j015~'), reason: L('~ fixes a letter without Insert mode, and a count does a whole line.') },
    best: known('~w~j015~'),
    hints: [L('Two letters need to be capitals; the whole second line should be small letters.'), L('`~` on "the", `w`, `~`. Then `j0` and `15~`.')],
  },
  {
    kind: 'edit',
    id: 'line-challenge',
    version: 1,
    chapter: 10,
    title: L('Tidy a function'),
    intro: [L('Challenge: export the function, join the broken line and fix the return.')],
    newCommands: [],
    text: x10,
    start: { line: 0, ch: 9 },
    target: ['export function greet(name) {', '  console.log("hi " + name);', '  return name;', '}'],
    allowed: SHORT,
    recommended: {
      keys: keys('Iexport<Space><Esc>jJjF;C<Space>name;<Esc>'),
      reason: L('I adds at the line start, J joins the broken line, and C replaces the rest of the return line.'),
    },
    best: known('Iexport<Space><Esc>jJjF;C<Space>name;<Esc>'),
    hints: [L('Three changes: "export " in front, line 2 and 3 joined, and "return name;".'), L('`I` first. Then `jJ`.')],
  },
];

// ---------- Chapter 11: substitute (:s, the g flag, :%s) ----------

const SUB_BASIC = [...LINE, ...BASIC_EDIT, ':s'];
const s1 = ['# server', 'host = "localhost"; port = 3000; debug = true; workers = 4'];
const s2 = ['let area = w * h; let half = w / 2; log(w, h, w * h);'];
const s3 = ['function sum(arr) {', '  let tot = 0;', '  for (const n of arr) tot = tot + n;', '  return tot;', '}'];
const s4 = ['const usr = load(id);', 'if (!usr) return null;', 'console.log(usr.name, usr.age);', 'return usr;'];

export const CH11: EditLevel[] = [
  {
    kind: 'edit',
    id: 'sub-s',
    version: 1,
    chapter: 11,
    title: L('Substitute'),
    intro: [
      L('A word far along this line has to change? `:s/old/new/` then Enter replaces the first "old" on the line with "new".'),
      L('The cursor can be anywhere on the line. You do not have to walk to the word.'),
    ],
    newCommands: [cmd(':s', 'replace text on this line: :s/old/new/ then Enter')],
    text: s1,
    start: { line: 1, ch: 0 },
    target: ['# server', 'host = "localhost"; port = 3000; debug = off; workers = 4'],
    allowed: SUB_BASIC,
    recommended: {
      keys: keys(':s/true/off/<CR>'),
      reason: L('The word is far along the line. :s changes it from where you are, without moving.'),
      whyLonger: L('The last / is optional, but with it you can see where "off" ends, and you need it before a flag like g.'),
    },
    best: known(':s/true/off<CR>'),
    hints: [L('Stay where you are. Give Vim the old text and the new text: "true" and "off".'), L('Type `:s/true/off/` and press Enter.')],
  },
  {
    kind: 'edit',
    id: 'sub-g',
    version: 1,
    chapter: 11,
    title: L('Every one on the line'),
    intro: [L('`:s` only changes the first match. Add `g` at the end, `:s/old/new/g`, to change every match on the line.')],
    newCommands: [],
    text: s2,
    start: { line: 0, ch: 0 },
    target: ['let area = width * h; let half = width / 2; log(width, h, width * h);'],
    allowed: SUB_BASIC,
    recommended: { keys: keys(':s/w/width/g<CR>'), reason: L('Four w on one line: with g, one :s renames them all.') },
    best: known(':s/w/width/g<CR>'),
    hints: [L('One `:s` is enough, if it does not stop after the first w.'), L('`:s/w/width/g` and Enter.')],
  },
  {
    kind: 'edit',
    id: 'sub-all',
    version: 1,
    chapter: 11,
    title: L('The whole file'),
    intro: [L('The same text has to change on many lines? You do not have to go to each one. Put `%` before `s` to work on every line: `:%s/old/new/g` replaces every match in the file.')],
    newCommands: [cmd(':%s', 'replace on every line: :%s/old/new/g then Enter')],
    text: s3,
    start: { line: 0, ch: 0 },
    target: ['function sum(arr) {', '  let total = 0;', '  for (const n of arr) total = total + n;', '  return total;', '}'],
    allowed: [...SUB_BASIC, ':%s'],
    recommended: { keys: keys(':%s/tot/total/g<CR>'), reason: L('tot is on three lines, twice on one of them. :%s with g renames all four at once.') },
    best: known(':%s/tot/total/g<CR>'),
    hints: [L('"tot" is on several lines. One command can go through all of them.'), L('`:%s/tot/total/g` and Enter.')],
  },
  {
    kind: 'edit',
    id: 'sub-challenge',
    version: 2,
    chapter: 11,
    title: L('Rename and tidy'),
    intro: [L('Challenge: rename usr to user everywhere, and return nothing on line 2.')],
    newCommands: [],
    text: s4,
    start: { line: 0, ch: 0 },
    target: ['const user = load(id);', 'if (!user) return;', 'console.log(user.name, user.age);', 'return user;'],
    allowed: [...SHORT, ':s', ':%s'],
    recommended: {
      keys: keys('j$F<Space>dt;:%s/usr/user/g<CR>'),
      reason: L('One :%s renames all five, with g for the line that has two. dt; removes " null" and keeps the ;.'),
      whyLonger: L('us appears only in usr here, so :%s/us/use/g is shorter. The whole name is easier to read and check.'),
    },
    best: known('j$F<Space>dt;:%s/us/use/g<CR>'),
    hints: [L('One command for the names, one small edit on line 2.'), L('`:%s/usr/user/g` renames them all. On line 2, `dt;` from the space before null.')],
  },
];

// ---------- Chapter 12: macros (q, @, @@, counts) ----------

const MACRO = ['q', '@', '@@'];
const m1 = ['red', 'green', 'blue'];
const m2 = ['name=Ada', 'role=admin', 'team=core', 'city=Paris', 'lang=en', 'plan=pro'];
const m3 = ['Lovelace Ada', 'Hopper Grace', 'Turing Alan', 'Ritchie Dennis', 'Liskov Barbara'];

export const CH12: EditLevel[] = [
  {
    kind: 'edit',
    id: 'macro-q',
    version: 1,
    chapter: 12,
    title: L('Record a macro'),
    intro: [
      L('Do many lines need the same few changes? `.` repeats only one change. A macro repeats all of it.'), L('`qa` starts recording your keys into a. Do the edit once, end on the next line, then press `q` to stop.'),
      L('`@a` plays the keys again. `@@` plays the last macro once more.'),
    ],
    newCommands: [cmd('q', 'qa starts recording into a; q again stops'), cmd('@', 'play a macro: @a'), cmd('@@', 'play the last macro again')],
    text: m1,
    start: { line: 0, ch: 0 },
    target: ['"red",', '"green",', '"blue",'],
    allowed: [...SHORT, ...MACRO],
    recommended: {
      keys: keys('qaI"<Esc>A",<Esc>jq@a@@'),
      reason: L('Both ends of every line change. Record it once with the j to the next line inside, and each replay is two keys.'),
    },
    best: known('qaI"<Esc>A",<Esc>jq@a@@'),
    hints: [L('Record: `qa`, quote both ends, `j`, then `q`.'), L('`qaI"<Esc>A",<Esc>jq`, then `@a` and `@@`.')],
  },
  {
    kind: 'edit',
    id: 'macro-count',
    version: 1,
    chapter: 12,
    title: L('Play it many times'),
    intro: [L('A number before `@` plays the macro that many times: `5@a`.'), L('Start the macro with `0`, so it works wherever the last replay left the cursor.')],
    newCommands: [],
    text: m2,
    start: { line: 0, ch: 0 },
    target: ['name: "Ada",', 'role: "admin",', 'team: "core",', 'city: "Paris",', 'lang: "en",', 'plan: "pro",'],
    allowed: [...SHORT, ...MACRO],
    recommended: {
      keys: keys('qa0f=r:a<Space>"<Esc>A",<Esc>jq5@a'),
      reason: L('Record the first line, then 5@a does the other five in three keys.'),
    },
    best: known('qa0f=r:a<Space>"<Esc>A",<Esc>jq5@a'),
    hints: [L('Record line 1: `0`, `f=`, `r:`, add the quotes, `j`, `q`.'), L('`qa0f=r:a<Space>"<Esc>A",<Esc>jq`, then `5@a`.')],
  },
  {
    kind: 'edit',
    id: 'macro-challenge',
    version: 1,
    chapter: 12,
    title: L('Swap the names'),
    intro: [L('Challenge: put the first name before the last name on every line. The names differ, but the steps are the same each time.')],
    newCommands: [],
    text: m3,
    start: { line: 0, ch: 0 },
    target: ['Ada Lovelace', 'Grace Hopper', 'Alan Turing', 'Dennis Ritchie', 'Barbara Liskov'],
    allowed: [...SHORT, ':s', ':%s', ...MACRO],
    recommended: {
      keys: keys('qa0dwA<Space><Esc>pxjq4@a'),
      reason: L('dw takes the last name with its space, A<Space> and p put it at the end, and x drops the extra space. One recording, then 4@a.'),
    },
    best: known('qa0dwA<Space><Esc>pxjq4@a'),
    hints: [L('Record line 1: delete the first word, paste it at the end.'), L('`qa0dwA<Space><Esc>pxjq`, then `4@a`.')],
  },
];

// ---------- Chapter 13: Visual mode (v, V) ----------

// No counts, search, { }, dd or yy: here selecting really is the shortest way.
const VIS_BASE = [...FIND, 'gg', 'G', 'i', 'a', 'A', 'x', 'u', 'v', 'V', 'd', 'c', 'y', 'p', 'P'];
const v1 = ['Keep this part, remove from here', 'until here, and keep the rest.'];
const v2 = ['[dev]', 'host = localhost', 'port = 8080', ''];
const v3 = ['<p class="note big red">Hello</p>'];
const v4 = ['const colors = ["red", "green",', '  "blue", "teal"];', 'const sizes = ["s"];'];

export const CH13: EditLevel[] = [
  {
    kind: 'edit',
    id: 'visual-v',
    version: 1,
    chapter: 13,
    title: L('Select, then act'),
    intro: [
      L('Hard to say in one motion what to delete? Select it first, so you see it. `v` starts selecting at the cursor, and the selection grows as you move.'),
      L('Then `d` deletes what is selected. Esc stops selecting without changing anything.'),
    ],
    newCommands: [cmd('v', 'select from the cursor; move to grow it, then d, c or y')],
    text: v1,
    start: at(v1, 0, 'remove'),
    target: ['Keep this part, and keep the rest.'],
    allowed: VIS_BASE,
    recommended: {
      keys: keys('vjbhd'),
      reason: L('The part to delete starts on one line and ends on the next. With v you can see it, and fix the end with b and h before you press d.'),
    },
    best: known('vjbhd'),
    hints: [L('Select from "remove" to the space before "and", then delete.'), L('`vj`, then `bh`, then `d`.')],
  },
  {
    kind: 'edit',
    id: 'visual-line',
    version: 1,
    chapter: 13,
    title: L('Whole lines'),
    intro: [L('You want to copy a few whole lines? `V` selects them, so you see them and do not have to count. `Vjj` selects three, wherever you are on the first one.'), L('`y` copies the selection; `p` pastes lines below the cursor line.')],
    newCommands: [cmd('V', 'select whole lines, then d, c or y')],
    text: v2,
    start: { line: 0, ch: 0 },
    target: ['[dev]', 'host = localhost', 'port = 8080', '', '[test]', 'host = localhost', 'port = 8080'],
    allowed: VIS_BASE,
    recommended: {
      keys: keys('VjjyGplcetest<Esc>'),
      reason: L('V copies the three lines in one go. After p the cursor is on the copy, ready to rename it.'),
    },
    best: known('VjjyGplcetest<Esc>'),
    hints: [L('Copy the three lines, paste them at the end, then rename dev to test.'), L('`Vjjy`, `G`, `p`. Then `l` and `ce`.')],
  },
  {
    kind: 'edit',
    id: 'visual-iw',
    version: 1,
    chapter: 13,
    title: L('Start from a word'),
    intro: [L('In Visual mode a text object selects everything in one go: `viw` is the word under the cursor, from any letter in it.'), L('Then keep moving: `e` grows the selection to the end of the next word.')],
    newCommands: [],
    text: v3,
    start: at(v3, 0, 'big', 0, 1),
    target: ['<p class="note wide">Hello</p>'],
    allowed: [...VIS_BASE, 'iw'],
    recommended: {
      keys: keys('viwecwide<Esc>'),
      reason: L('viw starts at the beginning of "big" from the middle of it, e takes "red" too, and c replaces both.'),
    },
    best: known('viwecwide<Esc>'),
    hints: [L('Replace "big red" with "wide".'), L('`viw`, `e`, then `c`.')],
  },
  {
    kind: 'edit',
    id: 'visual-challenge',
    version: 1,
    chapter: 13,
    title: L('Trim the list'),
    intro: [L('Challenge: remove "green" and "blue" (the line break too), then copy the sizes line.')],
    newCommands: [],
    text: v4,
    start: { line: 0, ch: 0 },
    target: ['const colors = ["red", "teal"];', 'const sizes = ["s"];', 'const sizes = ["s"];'],
    allowed: [...VIS_BASE, 'iw'],
    recommended: {
      keys: keys('f,vjF,hdjVyp'),
      reason: L('The part to remove crosses a line break: v at the first comma, j to the next line, F, back to its comma and h off it. V then copies the whole sizes line.'),
    },
    best: known('f,vjF,hdjVyp'),
    hints: [L('Select from the comma after "red" to the end of "blue".'), L('`f,` then `vjF,hd`. Then `jVyp`.')],
  },
];

// ---------- Chapter 14: search the word under the cursor (* #), more brackets (i{ i[) ----------

const STAR = [...FIND, 'gg', 'G', '*', '#', 'n'];
const st1 = [
  'function report(items) {',
  '  let total = 0;',
  '  for (const item of items) {',
  '    if (!item.ok) continue;',
  '    total += item.price;',
  '  }',
  '  const totals = [total];',
  '  log("sum", totals);',
  '  return total;',
  '}',
];
const st2 = [
  '# The app config is read from app.json.',
  'import json',
  'import os',
  '',
  'HOME = os.path.expanduser("~")',
  '',
  'def load(path):',
  '    with open(path) as f:',
  '        return json.load(f)',
  '',
  'def save(path, data):',
  '    with open(path, "w") as f:',
  '        json.dump(data, f)',
  '',
  'config = load(HOME + "/app.json")',
  'config["debug"] = False',
  'save(HOME + "/app.json", config)',
];
const st3 = ['const config = { debug: true, level: 3 };', 'const ports = [8080, 8081, 8082];'];
const st4 = ['let count = 0;', 'for (const x of list) {', '  if (x.ok) count += 1;', '}', 'print(count, counter);'];

export const CH14_MOVES: MoveLevel[] = [
  {
    kind: 'move',
    id: 'star',
    version: 1,
    chapter: 14,
    title: L('Find the next use'),
    intro: [
      L('Where else is this name used? `*` searches for the word under the cursor and jumps to the next place. You do not type it.'),
      L('It matches whole words only: on "total" it skips "totals". Then `n` keeps going.'),
    ],
    newCommands: [cmd('*', 'search for the word under the cursor, forward')],
    text: st1,
    start: at(st1, 1, 'total'),
    goals: [at(st1, 4, 'total'), at(st1, 6, '[total', 0, 1), at(st1, 8, 'total')],
    allowed: STAR,
    recommended: { keys: keys('*nn'), reason: L('You never type the word: * takes it from under the cursor, and n visits every use in order.') },
    best: proven('*nn'),
    hints: [L('Every target is the word "total", the one under the cursor.'), L('Press `*`, then `n`.')],
  },
  {
    kind: 'move',
    id: 'hash',
    version: 1,
    chapter: 14,
    title: L('Where was it used before?'),
    intro: [
      L('Want to see where a name was set, further up? `#` is `*` backward: it jumps to the previous use of the word under the cursor.'),
      L('After `#`, `n` keeps going backward too.'),
    ],
    newCommands: [cmd('#', 'search for the word under the cursor, backward')],
    text: st2,
    start: at(st2, 16, 'config'),
    goals: [at(st2, 14, 'config'), at(st2, 4, 'HOME')],
    allowed: STAR,
    recommended: {
      keys: keys('#nfH#'),
      reason: L('# and n walk back through the uses of config without scrolling. On HOME, # jumps straight to where it was set.'),
    },
    best: proven('*nfH#'),
    hints: [L('The first target is two uses of config back.'), L('`#` then `n`. Then `fH` and `#` again.')],
  },
];

export const CH14_EDITS: EditLevel[] = [
  {
    kind: 'edit',
    id: 'inner-brackets',
    version: 1,
    chapter: 14,
    title: L('Inside any brackets'),
    intro: [
      L('An object or a list has to be emptied or filled again? `i{` is the text inside curly braces, and `i[` the text inside square brackets.'),
      L('`di{` empties an object, `ci[` replaces a list. As with `i(`, you do not look for the start or the end.'),
    ],
    newCommands: [cmd('i{', 'inside { }, after d, c, y or v'), cmd('i[', 'inside [ ], after d, c, y or v')],
    text: st3,
    start: { line: 0, ch: 0 },
    target: ['const config = {};', 'const ports = [3000];'],
    allowed: [...FIND, 'gg', 'G', 'i', 'x', 'u', 'd', 'c', 'iw', 'i(', 'i{', 'i['],
    recommended: {
      keys: keys('fddi{jci[3000<Esc>'),
      reason: L('You do not have to find where the brackets start or end: from any place inside, i{ and i[ take everything between them.'),
    },
    best: known('fddi{jci[3000<Esc>'),
    hints: [L('Get inside the braces, empty them, then go down into the list.'), L('`fd` then `di{`. Then `j` and `ci[`.')],
  },
  {
    kind: 'edit',
    id: 'rename-challenge',
    version: 1,
    chapter: 14,
    title: L('Rename it everywhere'),
    intro: [L('Challenge: rename the variable count to done. Leave "counter" alone.')],
    newCommands: [],
    text: st4,
    start: at(st4, 0, 'count'),
    target: ['let done = 0;', 'for (const x of list) {', '  if (x.ok) done += 1;', '}', 'print(done, counter);'],
    allowed: [...STAR, 'i', 'a', 'x', 'u', 'd', 'c', 'iw', '.'],
    recommended: {
      keys: keys('*ciwdone<Esc>n.n.'),
      reason: L('* searches for count as a whole word, so counter is never a match. Change one, then n and . for each of the others: n even wraps around to the first line.'),
    },
    best: known('*ciwdone<Esc>n.n.'),
    hints: [L('Search for count first, then change it, then repeat.'), L('`*`, `ciwdone` and Esc. Then `n.` twice.')],
  },
];
