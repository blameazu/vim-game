import { BY_NUMBER } from '../core/commands';
import type { EditLevel, Pos } from '../core/types';
import { ALL, OBJECTS, OPS, L, keys, known } from './helpers';
import { CH11, CH12 } from './ch9-12-more';
import { CH15 } from './ch15-16-new';
import { CH18, CH20 } from './ch17-20-more';
import { CH28 } from './ch28-replace';
import { LONG_TASKS } from './long-tasks';

/** Real tasks: everyday edits, unlocked as the needed chapters are done. */

export interface Task {
  /** Never changes, so that stars stay; some ids name what the task was about in its first version. */
  id: string;
  /** One more whenever the text, the target or the paths change. 1 when missing. */
  version?: number;
  title: string;
  story: string;
  after: keyof typeof SETS;
  /** Instead of what its chapter's challenge allows. */
  allowed?: readonly string[];
  text: string[];
  target: string[];
  rec: string;
  reason: string;
  hints: [string, string];
  /** The first letter when missing. */
  start?: Pos;
  clipboard?: string;
  /** The finished text has to be copied to the clipboard as well. */
  copies?: boolean;
  /** A known shorter way, and why the recommended one is still the one to learn. */
  best?: string;
  whyLonger?: string;
  /** Other sensible ways. As many keys as the longest of them still earn 3 stars. */
  ways?: readonly { name: string; keys: string; when: string }[];
  /** Longer than the window: see LevelBase.scroll. */
  scroll?: boolean;
}

/** What a chapter's challenge allows: tasks opened by it allow the same. */
const challenge = (chapter: readonly EditLevel[] | readonly { chapter: number; allowed: readonly string[] }[]) => {
  const last = chapter.at(-1)!;
  return { chapter: last.chapter, allowed: last.allowed };
};

/**
 * Where choosing the right command is the task, it opens everything taught so far: always from chapter 24 on,
 * and in the tasks of stage 77. Each list adds what its chapters teach.
 */
const LINES = [...ALL, 'W', 'B', 'E', 'I', 'D', 'C', 'J', '~'];
const CASES = [...LINES, ':s', ':%s', 'q', '@', '@@', '*', '#', 'i{', 'i[', '>', '<', '>>', '<<', 'gu', 'gU', 'guu', 'gUU'];
const STORED = [...CASES, 'm', "'", '"', ':g', ':v'];
const AROUND = [...STORED, 'S', 'cc', '?', 'N', 'gn', 'a"', "i'", 'ap', 'i<'];
const EVERY = [...AROUND, ':norm', ':sort'];
const SMALL = [...EVERY, 'ge', 'gE', '+', '-', '_', '|', 'X', 's', 'Y', 'g~', 'g~~'];
const TOOLS = [...SMALL, '@:', 'v', 'V', '<C-r>', '<C-d>', '<C-u>', '<C-a>', '<C-x>', '<C-v>'];
const BACK = [...TOOLS, '<C-o>', '<C-i>', 'gd'];
const TAGS = [...BACK, 'it', 'at'];
const PASTE = [...TAGS, '<C-r>0', '<C-r>"'];
const STRAIGHT = [...PASTE, ":'<,'>s", ":'<,'>sort", '=', '=='];
const CLIPBOARD = [...STRAIGHT, '"+', '<C-r>+'];
const AGAIN = [...CLIPBOARD, 'gv', 'i`', 'a(', 'a[', 'a{', 'gi', 'g;', 'i<C-u>'];

const SETS = {
  'op-challenge': { chapter: 6, allowed: OPS },
  'obj-challenge': { chapter: 7, allowed: OBJECTS },
  'dot-challenge': { chapter: 8, allowed: ALL },
  'line-challenge': { chapter: 10, allowed: LINES },
  'sub-challenge': challenge(CH11),
  'macro-challenge': challenge(CH12),
  'indent-case-challenge': challenge(CH15),
  'log-challenge': { chapter: 16, allowed: STORED },
  'search-challenge': challenge(CH18),
  'obj-more-challenge': { chapter: 19, allowed: AROUND },
  'ex-challenge': challenge(CH20),
  'tool-challenge': { chapter: 22, allowed: SMALL },
  'ctrl-challenge': { chapter: 24, allowed: TOOLS },
  'back-challenge': { chapter: 25, allowed: BACK },
  'tag-challenge': { chapter: 26, allowed: TAGS },
  'insert-challenge': { chapter: 27, allowed: PASTE },
  // The c flag rules out a and y (see afterConfirm in core/commands.ts), and :v would skip the questions.
  'replace-challenge': challenge(CH28),
  'indent-challenge': { chapter: 29, allowed: STRAIGHT },
  'clip-challenge': { chapter: 30, allowed: CLIPBOARD },
  'select-challenge': { chapter: 31, allowed: AGAIN },
};

const task = (t: Task): EditLevel => ({
  kind: 'edit',
  id: t.id,
  version: t.version ?? 1,
  chapter: SETS[t.after].chapter,
  title: L(t.title),
  intro: [L(t.story)],
  newCommands: [],
  text: t.text,
  start: t.start ?? { line: 0, ch: 0 },
  target: t.target,
  allowed: [...(t.allowed ?? SETS[t.after].allowed)],
  recommended: { keys: keys(t.rec), reason: L(t.reason), ...(t.whyLonger ? { whyLonger: L(t.whyLonger) } : {}) },
  best: known(t.best ?? t.rec),
  ...(t.ways ? { ways: t.ways.map((w) => ({ name: L(w.name), keys: keys(w.keys), when: L(w.when) })), par: Math.max(...[t.rec, ...t.ways.map((w) => w.keys)].map((k) => keys(k).length)) } : {}),
  ...(t.scroll ? { scroll: true } : {}),
  hints: [L(t.hints[0]), L(t.hints[1])],
  unlockAfter: t.after,
  ...(t.clipboard !== undefined ? { clipboard: t.clipboard } : {}),
  ...(t.copies ? { copyTarget: t.target.join('\n') } : {}),
});

export const TASKS: readonly EditLevel[] = [
  task({
    id: 'task-json', title: 'Fix the JSON', after: 'op-challenge',
    story: 'This config file will not load. One line is missing a comma, and the last item has one too many.',
    text: ['{', '  "name": "demo"', '  "port": 8080,', '  "debug": true,', '}'],
    target: ['{', '  "name": "demo",', '  "port": 8080,', '  "debug": true', '}'],
    rec: 'jA,<Esc>jj$x', reason: 'A adds at the end of the line wherever you are; $ then x drops the last character.',
    hints: ['Add a comma after "demo". Remove the comma after true.', '`j`, `A`, type `,`, Esc.'],
  }),
  task({
    id: 'task-commit', title: 'Fix a commit message', after: 'op-challenge',
    story: 'Git opened Vim for your commit message, and you typed it in a hurry. The first line should start with "Fix" and say "the", without a period at the end. The TODO is only for you, so it goes away.',
    text: ['fixed teh login page.', '', 'The button did nothing on phones.', 'TODO: ask Bo about tablets', '', '# Lines that start with # are not part', '# of the message. Changes in this commit:', '#   modified: login.js'],
    target: ['Fix the login page', '', 'The button did nothing on phones.', '', '# Lines that start with # are not part', '# of the message. Changes in this commit:', '#   modified: login.js'],
    rec: 'cwFix<Esc>wlxp$x3jdd', reason: 'cw for a whole word, xp for two letters in the wrong order, $x for the last one and dd for a line: each mistake has its own small command.',
    hints: ['Three small mistakes in the first line, from left to right. Then the TODO line goes.', '`cw`, type `Fix`, Esc. Then `wl` and `xp`, `$x`, and `3jdd`.'],
  }),
  task({
    id: 'task-list', title: 'Tidy a list', after: 'op-challenge',
    story: 'A list has one item indented too far and one item twice. Make every item line up, and keep one "cherry".',
    text: ['fruits = [', '    "apple",', '        "banana",', '  "cherry",', '    "cherry",', ']'],
    target: ['fruits = [', '    "apple",', '    "banana",', '    "cherry",', ']'],
    rec: 'jj4xjdd', reason: 'A count in front of x removes four spaces at once. Delete the badly indented copy with dd.',
    hints: ['"banana" has four spaces too many. One "cherry" line goes away.', '`jj`, then `4x`.'],
  }),
  task({
    id: 'task-imports', title: 'Sort imports', after: 'op-challenge',
    story: 'Put the imports in alphabetical order: json, os, sys.',
    text: ['import sys', 'import os', 'import json'],
    target: ['import json', 'import os', 'import sys'],
    rec: 'ddGpggddp', reason: 'dd cuts a line and p puts it below the cursor. Two moves sort three lines.',
    hints: ['"sys" goes to the bottom: cut that line and paste it below the last one. Then look at the two that are left.', '`dd`, `G`, `p`.'],
  }),
  task({
    id: 'task-typo', title: 'Fix a typo', after: 'op-challenge',
    story: 'Someone wrote "recieve" three times. It should be "receive".',
    text: ['recieve(data)', 'if recieved:', '    log("recieve ok")'],
    target: ['receive(data)', 'if received:', '    log("receive ok")'],
    rec: 'fixpjfixpjfixp', reason: 'xp swaps two letters: x cuts the letter, p puts it after the next one.',
    hints: ['The i and the e are in the wrong order.', 'On the i, press `x` then `p`.'],
  }),
  task({
    id: 'task-no-checks', version: 2, title: 'Out for everyone', after: 'op-challenge',
    story: 'So far only some users saw the new cart and the new search. Now everyone gets them. Take away each if with its whole condition, and keep the call.',
    text: ['if (isOn("cart", user)) showCart(user);', 'if (isOn("search", user.id) || isTester(user)) showSearch(user);'],
    target: ['showCart(user);', 'showSearch(user);'],
    rec: 'd%xjd%x', reason: '% finds the bracket that closes the condition, however many brackets are inside. So d% takes the if and the condition in one go.',
    hints: ['Each condition ends at the ) that belongs to its first (.', '`d%` on the i of if, then `x` for the space.'],
  }),
  task({
    id: 'task-param', title: 'Add a parameter', after: 'op-challenge',
    story: 'greet() needs a second parameter, punct. Add it to the definition, use it in the body, and pass "!" in the call.',
    text: ['def greet(name):', '    print("Hello, " + name)', '', 'greet("Ada")'],
    target: ['def greet(name, punct):', '    print("Hello, " + name + punct)', '', 'greet("Ada", "!")'],
    rec: 'f)i,<Space>punct<Esc>j$i<Space>+<Space>punct<Esc>G$i,<Space>"!"<Esc>',
    reason: 'f) and $ put you right on the closing bracket, and i types before it.',
    hints: ['Each line gets new text just before its last ). Go to that bracket and type in front of it.', '`f)` then `i`.'],
  }),
  task({
    id: 'task-config', title: 'Change the config', after: 'obj-challenge',
    story: 'Point the app at the real server: host "example.com", port 443.',
    text: ['config = {', '    "host": "localhost",', '    "port": 8000,', '}'],
    target: ['config = {', '    "host": "example.com",', '    "port": 443,', '}'],
    rec: 'jflci"example.com<Esc>jbciw443<Esc>', reason: 'ci" replaces a whole string, and ciw a whole number, from anywhere inside.',
    hints: ['The host is text inside quotes, the port is a word. You can change each one without going to its start.', 'On "localhost", press `ci"`.'],
  }),
  task({
    id: 'task-function', title: 'Remove a function', after: 'obj-challenge',
    story: 'old() is not used any more. Delete it and the empty line after it.',
    text: ['def keep():', '    return 1', '', 'def old():', '    return 0', '', 'def also_keep():', '    return 2'],
    target: ['def keep():', '    return 1', '', 'def also_keep():', '    return 2'],
    rec: '3jdipdd', reason: 'dip deletes the whole paragraph, however many lines it has.',
    hints: ['The function "def old" and one empty line go away.', '`3j`, then `dip`.'],
  }),
  task({
    id: 'task-version', title: 'Bump the version', after: 'obj-challenge',
    story: 'Release time: set the version to "2.0.0" and make the package public (private: false).',
    text: ['{', '  "name": "app",', '  "version": "1.2.3",', '  "private": true', '}'],
    target: ['{', '  "name": "app",', '  "version": "2.0.0",', '  "private": false', '}'],
    rec: '/1<CR>ci"2.0.0<Esc>j$ciwfalse<Esc>', reason: 'Search jumps into the string, and ci" replaces it from inside.',
    hints: ['"1.2.3" is text in quotes, true is a word. Get anywhere inside each one and change it.', 'Search for `1`, then `ci"`.'],
  }),
  task({
    id: 'task-mail', title: 'Before you send it', after: 'obj-challenge',
    story: 'Read this message once more. One word is there twice, the meeting should be on Thursday, and what you bring is the final version.',
    text: ['Hi Sam,', 'can we move the the meeting to Monday?', 'I will bring the slides (first draft).', 'See you!'],
    target: ['Hi Sam,', 'can we move the meeting to Thursday?', 'I will bring the slides (final version).', 'See you!'],
    rec: 'j3wdawfMciwThursday<Esc>jci(final<Space>version<Esc>', reason: 'aw takes a word and its space, iw only the word, and i( everything in the brackets. They work in a message as well as in code.',
    hints: ['From top to bottom: a word goes away, a word changes, and so does the text in the brackets.', '`j3w` and `daw`. `fM` and `ciw`. Then `j` and `ci(`.'],
  }),
  task({
    id: 'task-rename', version: 2, title: 'Rename a variable', after: 'dot-challenge',
    story: 'The name s does not say what it is. Call it price everywhere in the function.',
    text: ['def total(items):', '    s = 0', '    for x in items:', '        s += x', '    return s'],
    target: ['def total(items):', '    price = 0', '    for x in items:', '        price += x', '    return price'],
    rec: 'jwciwprice<Esc>jj.j$.', reason: 'Change the name once with ciw, then . repeats the same change on each other s.',
    hints: ['Change the first s to price. The other two need the same change, so go there and repeat it.', '`ciw` once, then `.` on the others.'],
  }),
  task({
    id: 'task-calls', title: 'Swap a function', after: 'dot-challenge',
    story: 'Replace every log( call with print(.',
    text: ['log("start")', 'run()', 'log("middle")', 'run()', 'log("end")'],
    target: ['print("start")', 'run()', 'print("middle")', 'run()', 'print("end")'],
    rec: 'ciwprint<Esc>jj0.jj0.', reason: 'ciw changes the name; 0 goes back to the line start so . can do it again.',
    hints: ['Change the first "log". The other two need the same change, so go there and repeat it.', '`ciw`, type `print`, Esc. Then `jj0.`.'],
    ways: [
      { name: 'Search instead of walking', keys: '/log<CR>cwprint<Esc>n.n.', when: 'Good when the lines to change are far apart.' },
    ],
  }),
  task({
    id: 'task-route', title: 'One more page', after: 'dot-challenge',
    story: 'The app gets a page for items. It needs a line like the two above it, with "/items" and listItems.',
    text: ['app.get("/users", listUsers);', 'app.get("/orders", listOrders);', '', 'app.listen(3000);'],
    target: ['app.get("/users", listUsers);', 'app.get("/orders", listOrders);', 'app.get("/items", listItems);', '', 'app.listen(3000);'],
    rec: 'jyypci"/items<Esc>wwciwlistItems<Esc>', reason: 'Copy a line that is nearly right and change what is different. That is less to type, and the rest of the line stays free of typos.',
    hints: ['The line above is nearly the new one. Copy it, then change two things in the copy.', '`j`, `yyp`, `ci"`, type `/items`, Esc. Then `ww` and `ciw`.'],
  }),
  task({
    id: 'task-release-notes', version: 2, title: 'Clean up the notes', after: 'line-challenge',
    story: 'These notes go out today. The title needs a capital letter, one sentence was broken in two, and what comes from // or a comma on was only for the team. Leave no space at the end of a line.',
    text: ['release notes', '- fix login', '  page', '- faster start // TODO: measure', '- icons drawn by hand, thanks Bo'],
    target: ['Release notes', '- fix login page', '- faster start', '- icons drawn by hand'],
    rec: '~jJjt/Djf,D', reason: 'Four small commands, one for each kind of mistake: the case of a letter, a broken line, and twice the rest of a line. t/ stops on the space before the //, so the space goes too.',
    hints: ['From top to bottom: one letter, one line break, two line ends.', '`~`, then `jJ`, then `jt/D`.'],
  }),
  task({
    id: 'task-log-level', version: 2, title: 'A different room', after: 'sub-challenge',
    story: 'This invitation goes out tonight, and the book club just got another room: 117 and not 204.',
    text: ['Welcome to the book club!', 'We meet on Friday at seven in room 204.', 'Coming by bike? The door next to 204 is open.', 'Coming late? Knock at the window of 204.', 'Please leave room 204 as you found it.', 'See you there!'],
    target: ['Welcome to the book club!', 'We meet on Friday at seven in room 117.', 'Coming by bike? The door next to 117 is open.', 'Coming late? Knock at the window of 117.', 'Please leave room 117 as you found it.', 'See you there!'],
    rec: ':%s/204/117<CR>', reason: ':%s changes it on every line at once, wherever it is on the line. No old number is forgotten.',
    hints: ['Four lines, one 204 each, all in different places. Do not go there: one replacement can cover the whole file.', 'One `:%s` command does all four.'],
    ways: [
      { name: 'Search and repeat', keys: '/204<CR>cw117<Esc>n.n.n.', when: 'Good when some places should stay as they are: you see each one before you change it.' },
    ],
  }),
  task({
    id: 'task-html-list', title: 'Make a web list', after: 'macro-challenge',
    story: 'Someone sent a plain list. The web page needs <li> before every name and </li> after it.',
    text: ['Apples', 'Pears', 'Plums', 'Figs', 'Grapes', 'Limes'],
    target: ['<li>Apples</li>', '<li>Pears</li>', '<li>Plums</li>', '<li>Figs</li>', '<li>Grapes</li>', '<li>Limes</li>'],
    rec: 'qaI<li><Esc>A</li><Esc>jq5@a', reason: 'Record one line with the j to the next one, and 5@a does the rest.',
    hints: ['The same two edits on six lines: record them once.', '`qa`, `I`, `A`, `j`, `q`. Then `5@a`.'],
  }),
  task({
    id: 'task-indent-body', title: 'Indent a function', after: 'indent-case-challenge',
    story: 'The body of this function lost its indent. Indent its three lines, but not the call below.',
    text: ['def greet(name):', 'msg = "hi " + name', 'print(msg)', 'return msg', '', 'greet("Ann")'],
    target: ['def greet(name):', '  msg = "hi " + name', '  print(msg)', '  return msg', '', 'greet("Ann")'],
    rec: 'j>2j', reason: '> works with a motion like d does: >2j indents this line and the two below.',
    hints: ['Lines 2, 3 and 4 move right.', '`j`, then `>` and a motion that covers three lines.'],
    ways: [
      { name: 'One line at a time', keys: 'j>>j.j.', when: 'Good when you do not want to count the lines.' },
      { name: 'Select, then indent', keys: 'jVjj>', when: 'Good when you want to see which lines it will be.' },
    ],
  }),
  task({
    id: 'task-constants', title: 'Name the constants', after: 'indent-case-challenge', allowed: CASES,
    story: 'Constants are written in capitals in this project. Also, the second one is indented too far.',
    text: ['const max_size = 10;', '    const max_wait = 5;', 'run(max_size, max_wait);'],
    target: ['const MAX_SIZE = 10;', 'const MAX_WAIT = 5;', 'run(MAX_SIZE, MAX_WAIT);'],
    rec: 'wgUiwjw.<<.jf(gU$', reason: 'gU works with any motion: iw for one name, $ for everything up to the end. It leaves brackets and commas alone.',
    hints: ['Four names in capitals, and one line four spaces to the left.', '`w`, `gUiw`, then `jw.` and `<<`.'],
  }),
  task({
    id: 'task-settings', title: 'One server for all', after: 'log-challenge',
    story: 'The backup and the mirror should use the same address as main. And no debug line may stay.',
    text: ['main = "eu-1.example.com"', 'debug = on', 'backup = "localhost"', 'debug_file = out.txt', 'mirror = "localhost"', 'debug_level = 3', 'port = 80', 'debug_color = off', 'retry = 3', 'debug_time = on', 'wait = 5'],
    target: ['main = "eu-1.example.com"', 'backup = "eu-1.example.com"', 'mirror = "eu-1.example.com"', 'port = 80', 'retry = 3', 'wait = 5'],
    rec: 'yi":g/debug/d<CR>kkkvi""0pkvi""0p', best: 'yi":g/g/d<CR>kkkvi""0pkvi""0p', whyLonger: 'Only the debug lines have a g, so one letter is enough here. In a real file, write the whole word.',
    reason: 'Every delete fills the normal register, but not register 0. So the address you copied first is still there after :g and after each paste.',
    hints: ['Copy the address first. Then the debug lines, then the two old addresses.', '`yi"`, `:g/debug/d`, then `vi"` and `"0p` on each address.'],
    ways: [
      { name: 'One debug line at a time', keys: 'yi"/debug<CR>ddn.n.n.n.kkkvi""0pkvi""0p', when: 'Good when you want to look at each line before it goes.' },
    ],
  }),
  task({
    id: 'task-rename-all', version: 2, title: 'Rename everywhere', after: 'search-challenge', allowed: [...challenge(CH18).allowed, ':%s'],
    story: 'The name tmp does not say what is in it. Rename every tmp to users. The cursor is on the first one.',
    text: ['tmp = load()', 'tmp = clean(tmp)', 'save(tmp)'],
    target: ['users = load()', 'users = clean(users)', 'save(users)'],
    rec: '*cgnusers<Esc>...', reason: '* searches for the word, cgn changes the next match, and each . changes the next one after that.',
    hints: ['Four tmp, two on the same line. Search for the word first, then change one match and repeat.', '`*`, then `cgn`, then `.`.'],
    ways: [
      { name: 'Replace in the whole file', keys: ':%s/tmp/users/g<CR>', when: 'Good when every place has to change. With `*` and `.` you look at each one first.' },
    ],
  }),
  task({
    id: 'task-functions', version: 2, title: 'Ready for review', after: 'obj-more-challenge',
    story: 'Three things before you ask for a review: the message says "Done!", load() comes before save() as in the other files, and load() promises a User, not any.',
    text: ['function save(user: User) {', "  show('It worked');", '}', '', 'function load(): Promise<any> {', "  return get('/user');", '}', '', 'load().then(save);'],
    target: ['function load(): Promise<User> {', "  return get('/user');", '}', '', 'function save(user: User) {', "  show('Done!');", '}', '', 'load().then(save);'],
    start: { line: 1, ch: 9 },
    rec: "ci'Done!<Esc>dap}pggf<ci<User<Esc>", reason: 'Each change is one piece of text with a name: i\' the text in quotes, ap a paragraph with its empty line, i< the text in < >.',
    hints: ['Change the text in the quotes first: the cursor is in it. Then the paragraph, then the < >.', "`ci'`, type Done!, Esc. Then `dap}p`, and `ci<` at the < >."],
  }),
  task({
    id: 'task-sort-deps', title: 'Sort the dependencies', after: 'ex-challenge',
    story: 'Keep this dependency list in alphabetical order, so a reviewer can find a name.',
    text: ['react', 'vite', 'codemirror', 'zod', 'axios', 'lodash'],
    target: ['axios', 'codemirror', 'lodash', 'react', 'vite', 'zod'],
    rec: ':sort<CR>', reason: ':sort orders every line of the file at once.',
    hints: ['Do not move the names one by one. Vim can put all the lines in order.', 'One `:` command does it.'],
  }),
  task({
    id: 'task-messages', version: 2, title: 'A class list', after: 'ex-challenge', allowed: EVERY,
    story: 'You copied this class list from a web page, and the numbers came along. For the grades you need only the names, from a to z, with a colon after each.',
    text: ['3 Noor Bakker', '7 Emil Lund', '12 Ana Costa', '15 Yuki Mori', '104 Ben Okoro', '118 Lea Roth', '121 Carl Weiss'],
    target: ['Ana Costa:', 'Ben Okoro:', 'Carl Weiss:', 'Emil Lund:', 'Lea Roth:', 'Noor Bakker:', 'Yuki Mori:'],
    rec: ':%norm<Space>dWA:<CR>:sort<CR>', reason: 'You know how to do it on one line: dW, then A and the colon. :%norm presses the same keys on every line, however long the number is.',
    hints: ['What would you press on one line? Do that on every line at once.', '`:%norm dWA:`, Enter, then `:sort`.'],
    ways: [
      { name: 'Record the first line', keys: 'qa0dWA:<Esc>jq6@a:sort<CR>', when: 'Good when you want to try the keys on one line first and see that they are right.' },
    ],
  }),
  task({
    id: 'task-caps', title: 'Fix the invitation', after: 'tool-challenge',
    story: 'Someone wrote this in a hurry: Caps Lock was on, one letter is there twice, and the meeting is in room 12, not 4.',
    text: ['tHE TEAM MEETS ON mONDAY.', 'Bring yourr laptop.', 'We are in room 4 upstairs.'],
    target: ['The team meets on Monday.', 'Bring your laptop.', 'We are in room 12 upstairs.'],
    rec: 'g~~jfr;xjf4s12<Esc>', reason: 'g~~ switches the case of every letter in the line, ; goes on to the next r, and s puts two characters in the place of one.',
    hints: ['The first line is right, only every letter has the wrong case.', '`g~~`. Then `jfr;x`. On the last line, `f4` and `s`.'],
  }),
  task({
    id: 'task-servers', title: 'More servers', after: 'ctrl-challenge',
    story: 'The shop needs four web servers instead of one. Each gets the next name and the next port.',
    text: ['web1: 8081'],
    target: ['web1: 8081', 'web2: 8082', 'web3: 8083', 'web4: 8084'],
    best: 'qaYp<C-a>$<C-a>q2@a', whyLonger: '`Y` copies the line in one key. It is in chapter 22, which you can leave out.', rec: 'qayyp<C-a>$<C-a>q2@a', reason: 'Copy the line and raise both numbers once, in a macro. Every replay starts from the newest line.',
    hints: ['Copy the line, then raise each number by 1.', '`qa`, `yyp`, `<C-a>$<C-a>`, `q`. Then `2@a`.'],
    ways: [
      { name: 'Without recording', keys: 'yyp<C-a>$<C-a>yyp<C-a>$<C-a>yyp<C-a>$<C-a>', when: 'Good for one or two copies. From three on, a macro is less work.' },
    ],
  }),
  task({
    id: 'task-compose', title: 'Tune the services', after: 'ctrl-challenge',
    story: 'More visitors are coming: web needs ten more replicas. And nobody uses the debug service, so comment out its three lines.',
    text: ['services:', '  web:', '    port: 8080', '    replicas: 2', '  debug:', '    port: 9229', '    shell: bash', '  db:', '    port: 5432'],
    target: ['services:', '  web:', '    port: 8080', '    replicas: 12', '  # debug:', '  #   port: 9229', '  #   shell: bash', '  db:', '    port: 5432'],
    rec: '3j10<C-a>j^<C-v>2jI#<Space><Esc>', reason: '10<C-a> does the sum for you, and a block puts the # in the same column on all three lines.',
    hints: ['A number goes up by ten, then three lines get "# " in front, all in one column.', '`3j`, `10<C-a>`, then `j^`, `<C-v>2j` and `I`.'],
  }),
  task({
    id: 'task-log', title: 'Read the log', after: 'ctrl-challenge',
    story: 'Something broke last night. Keep only the ERROR lines, cut the times, and sort what is left.',
    text: ['09:01 DEBUG cache warm', '09:02 ERROR disk full', '09:02 INFO user ann in', '09:04 ERROR mail down', '09:05 DEBUG cache hit', '09:07 ERROR api slow', '09:08 INFO user bob in'],
    target: ['ERROR api slow', 'ERROR disk full', 'ERROR mail down'],
    rec: ':v/ERROR/d<CR><C-v>gg5ld:sort<CR>', reason: ':v picks the lines, a block picks the columns and :sort the order. The same keys work on a log of any length.',
    best: ':v/R/d<CR><C-v>gg5ld:sort<CR>', whyLonger: 'Only these lines have a capital R, so :v/R/d is enough here. With ERROR you do not have to check that first.',
    hints: ['First the lines, then the columns, then the order.', '`:v/ERROR/d`. Then a block over the times, `d`, and `:sort`.'],
    ways: [
      { name: 'Words instead of a block', keys: ':v/ERROR/d<CR>:%norm<Space>dW<CR>:sort<CR>', when: 'Good when the first part is not equally long on every line.' },
    ],
  }),
  task({
    id: 'task-table', title: 'Move a column', after: 'ctrl-challenge',
    story: 'In this Markdown timetable the topic matters more than the room. Move the room column to the end.',
    text: ['| Day | Room | Topic   |', '| --- | ---- | ------- |', '| Mon | 204  | Grammar |', '| Tue | 117  | Reading |', '| Wed | 204  | Writing |'],
    target: ['| Day | Topic   | Room |', '| --- | ------- | ---- |', '| Mon | Grammar | 204  |', '| Tue | Reading | 117  |', '| Wed | Writing | 204  |'],
    rec: 'tR<C-v>4jf|d$p', reason: 'A block cuts the same columns out of every line, and p puts the block back as a block, one piece on each line.',
    hints: ['Select the column from the space before Room to the next |, on all five lines. Cut it and paste it at the end.', '`tR`, `<C-v>4j`, `f|`, `d`. Then `$p`.'],
    ways: [
      { name: 'The same keys on every line', keys: ':%norm<Space>f|ldf|$p<CR>', when: 'Good when the columns are not straight: each line finds its own |.' },
    ],
  }),
  task({
    id: 'task-inline', title: 'Inline a constant', after: 'back-challenge',
    story: 'USERS_URL is used only once, here at the cursor. Put the address itself in the call, then delete the constant and the empty line under it.',
    text: ['import { fetch } from "./net";', 'import { show } from "./view";', '', 'const USERS_URL = "https://api.example/v2/users";', '', 'function load() {', '  const page = 1;', '  show(fetch(USERS_URL, page));', '}'],
    target: ['import { fetch } from "./net";', 'import { show } from "./view";', '', 'function load() {', '  const page = 1;', '  show(fetch("https://api.example/v2/users", page));', '}'],
    start: { line: 7, ch: 13 },
    rec: 'gdf"yt;<C-o>vep4kdj', reason: 'gd finds the definition and Ctrl-o brings you back to the exact word, so you never look for either of them.',
    hints: ['Go to the definition, copy the address with its quotes, and come back.', '`gd`, `f"`, `yt;`, `<C-o>`, then `vep`. The constant is four lines up.'],
  }),
  task({
    id: 'task-page', title: 'Update a web page', after: 'tag-challenge',
    story: 'The spring sale starts. The heading gets the text of the title, the old div goes away, and the shop is now open every day.',
    text: ['<html>', '<title>Spring sale</title>', '<h1>Welcome</h1>', '<div>', '  <p>Old prices</p>', '  <p>Until May</p>', '</div>', '<p>Open <b>Monday only</b></p>', '</html>'],
    target: ['<html>', '<title>Spring sale</title>', '<h1>Spring sale</h1>', '<p>Open <b>every day</b></p>', '</html>'],
    rec: 'jyitjvitpjdatfMcitevery<Space>day<Esc>', reason: 'it and at know where a tag begins and ends, on one line or on four.',
    hints: ['Copy the title into the h1, delete the whole div, then change the text in the b tag.', '`yit` and `vitp`, then `dat`, then `cit`.'],
  }),
  task({
    id: 'task-translate', title: 'Ready to translate', after: 'insert-challenge',
    story: 'The page will be translated. Every text goes inside t( ). Only the language code stays as it is.',
    text: ['lang="en";', 'home="Start";', 'cart="Your cart";', 'help="Any questions?";', 'exit="Sign out";'],
    target: ['lang="en";', 'home=t("Start");', 'cart=t("Your cart");', 'help=t("Any questions?");', 'exit=t("Sign out");'],
    start: { line: 1, ch: 0 },
    best: 'qaca"t(<C-r>")<Esc>+q3@a', whyLonger: '`+` goes down to the first letter in one key. It is in chapter 21, which you can leave out.', rec: 'qaca"t(<C-r>")<Esc>j0q3@a', reason: 'ca" takes any text out, whatever it says, and Ctrl-r " puts it back while you type. Recorded once, it works on every line.',
    hints: ['The same change on four lines, and the text in the middle is different each time.', 'Record it with `qa`. `ca"` takes the text out, and `<C-r>"` puts it back between t( and ).'],
  }),
  task({
    id: 'task-export', title: 'Export a function', after: 'insert-challenge',
    story: 'Two new lines need the long name applyDiscount: a log call at the top of the function, and an export at the end of the file. Copy the name once and never type it.',
    text: ['function applyDiscount(price) {', '  return price * 0.9;', '}', '', 'print(applyDiscount(100));'],
    target: ['function applyDiscount(price) {', '  log("applyDiscount", price);', '  return price * 0.9;', '}', '', 'print(applyDiscount(100));', 'export { applyDiscount };'],
    rec: 'wyejOlog("<C-r>0",<Space>price);<Esc>Goexport<Space>{<Space><C-r>0<Space>};<Esc>', reason: 'You copy the name once and Ctrl-r 0 types it for you, without a mistake.',
    hints: ['Copy the name first. Both new lines use it while you are typing.', '`w`, `ye`, then `jO` and `<C-r>0` where the name belongs. For the last line: `Go`.'],
  }),
  task({
    id: 'task-https', title: 'Move to https', after: 'replace-challenge',
    story: 'Every address moves to https, but the two on localhost stay on http.',
    text: ['api: http://api.example/v2', 'login: http://login.example', 'test: http://localhost:3000', 'help: http://help.example/start', 'mail: http://localhost:2525', 'shop: http://shop.example'],
    target: ['api: https://api.example/v2', 'login: https://login.example', 'test: http://localhost:3000', 'help: https://help.example/start', 'mail: http://localhost:2525', 'shop: https://shop.example'],
    rec: ':%s/http/https/gc<CR>yynyny', reason: 'c shows you each address, so you decide by looking and need no clever pattern.',
    best: ':%s/tp/&s/c<CR>yynyny', whyLonger: 'The letters tp are in the same places, and & in the new text means the text that was found. With one match on each line, g is not needed.',
    hints: ['One replacement, and a question at each address.', '`:%s/http/https/gc`, then `y` or `n`.'],
  }),
  task({
    id: 'task-unwrap', title: 'Remove an if', after: 'indent-challenge',
    story: 'The check for ready is not needed any more. Remove that if and its closing brace, keep what is inside, and leave the code straight.',
    text: ['function save(file) {', '  if (ready) {', '      if (file.changed) {', '    file.write();', '        file.close();', '      }', '    done(file);', '  }', '}'],
    target: ['function save(file) {', '  if (file.changed) {', '    file.write();', '    file.close();', '  }', '  done(file);', '}'],
    rec: 'jdd5jdd=ip', reason: 'Delete the two lines and let = work out every indent. No line has to be moved by hand.',
    hints: ['The second line goes, and so does the brace that closes it, the last but one.', '`jdd`, `5jdd`, then `=ip`.'],
    ways: [
      { name: 'Indent the whole file', keys: 'jdd5jddgg=G', when: 'Good when you have changed several places: `gg=G` needs no thinking.' },
    ],
  }),
  task({
    id: 'task-key', title: 'A new API key', after: 'clip-challenge',
    story: 'The new key is in the clipboard. Both sections need it. Then copy the whole file to the clipboard, for the server.',
    text: ['[test]', 'url = "https://test.example"', 'key = ""', '', '[live]', 'url = "https://live.example"', 'key = ""'],
    target: ['[test]', 'url = "https://test.example"', 'key = "p4q-77x"', '', '[live]', 'url = "https://live.example"', 'key = "p4q-77x"'],
    clipboard: 'p4q-77x', copies: true,
    rec: 'jj$"+P4j."+ygg', reason: '. repeats the paste, and from the last line "+ygg copies everything up to the first.',
    hints: ['Paste between the empty quotes, twice. The copy at the end takes the whole file.', '`jj$`, `"+P`, then `4j` and `.`. At the end `"+ygg`.'],
  }),
  task({
    id: 'task-notes', title: 'Write the release notes', after: 'select-challenge',
    story: 'Release day. Underline the title with =, sort the five changes, and make them a list with "- " in front.',
    text: ['Release 2.4', '', 'fix: login on phones', 'add: dark mode', 'fix: slow search', 'add: export', 'fix: typo in help', '', 'Thanks to everyone!'],
    target: ['Release 2.4', '===========', '', '- add: dark mode', '- add: export', '- fix: login on phones', '- fix: slow search', '- fix: typo in help', '', 'Thanks to everyone!'],
    best: 'YpVr=jjV4j:sort<CR><C-v>4jI-<Space><Esc>', whyLonger: '`Y` copies the line in one key. It is in chapter 22, which you can leave out.', rec: 'yypVr=jjV4j:sort<CR><C-v>4jI-<Space><Esc>', reason: 'Three selections, three tools: a line for r, five lines for :sort, and a block for I.',
    hints: ['The title first, then the order, then the dashes.', '`yypVr=`, `jjV4j:sort`, then `<C-v>4j` and `I`.'],
    ways: [
      { name: 'Repeat the dash line by line', keys: 'yypVr=jjV4j:sort<CR>I-<Space><Esc>j.j.j.j.', when: 'Good for a few lines: `.` needs no selection.' },
    ],
  }),
  task({
    id: 'task-to-array', title: 'Paste a list into code', after: 'select-challenge',
    story: 'These cities were copied from an e-mail. Sort them, and turn each one into a string with an indent, quotes and a comma.',
    text: ['const CITIES = [', 'oslo', 'lima', 'rome', 'cairo', 'tokyo', 'quito', '];'],
    target: ['const CITIES = [', "  'cairo',", "  'lima',", "  'oslo',", "  'quito',", "  'rome',", "  'tokyo',", '];'],
    rec: "jV5j:sort<CR><C-v>5jI<Space><Space>'<Esc>gv$A',<Esc>", reason: 'gv brings the block back, and $ lets it follow every line end, so both ends are typed only once.',
    hints: ['Six lines: sort them, type the front of all of them, then the end of all of them.', '`V5j:sort`, then `<C-v>5j` and `I`. After that `gv$` and `A`.'],
    ways: [
      { name: 'Record one line', keys: "jV5j:sort<CR>qaI<Space><Space>'<Esc>A',<Esc>jq5@a", when: 'Good when a line needs more than a start and an end: a macro can hold any change.' },
    ],
  }),
  task({
    id: 'task-rename-local', title: 'Rename in one function', after: 'select-challenge',
    story: 'In this function el should be called item, everywhere. The el outside the function is a different one and stays.',
    text: ['const el = first(menu);', '', 'function paint(el) {', '  el.show();', '  el.move(el.left, el.top);', '  if (el.small) {', '    el.grow(el.size * 2);', '    el.color = el.border;', '  }', '  el.done = true;', '  return el;', '}', '', 'paint(el);'],
    target: ['const el = first(menu);', '', 'function paint(item) {', '  item.show();', '  item.move(item.left, item.top);', '  if (item.small) {', '    item.grow(item.size * 2);', '    item.color = item.border;', '  }', '  item.done = true;', '  return item;', '}', '', 'paint(el);'],
    rec: 'jjV}:s/el/item/g<CR>', reason: 'Twelve changes in one command, and the selection keeps it away from the other el.',
    hints: ['Select the function, then replace only there.', '`jj`, `V}`, `:`, then `s/el/item/g`.'],
  }),
  // Whoever knows Vim gives line numbers in a file this long, although no level teaches it.
  ...LONG_TASKS.map((t) => task({ ...t, allowed: [...SETS[t.after].allowed, BY_NUMBER] })),
];
