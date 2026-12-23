import type { EditLevel } from '../core/types';
import { ALL, OBJECTS, OPS, L, keys, known } from './helpers';
import { CH11, CH12 } from './ch9-12-more';
import { CH15 } from './ch15-16-new';
import { CH18, CH20 } from './ch17-20-more';
import { CH24 } from './ch24-ctrl';

/** Real tasks: everyday edits, unlocked as the needed chapters are done. */

interface Task {
  id: string;
  title: string;
  story: string;
  after: keyof typeof SETS;
  text: string[];
  target: string[];
  rec: string;
  reason: string;
  hints: [string, string];
}

/** What a chapter's challenge allows: tasks opened by it allow the same. */
const challenge = (chapter: readonly EditLevel[] | readonly { chapter: number; allowed: readonly string[] }[]) => {
  const last = chapter.at(-1)!;
  return { chapter: last.chapter, allowed: last.allowed };
};

const SETS = {
  'op-challenge': { chapter: 6, allowed: OPS },
  'obj-challenge': { chapter: 7, allowed: OBJECTS },
  'dot-challenge': { chapter: 8, allowed: ALL },
  'sub-challenge': challenge(CH11),
  'macro-challenge': challenge(CH12),
  'indent-case-challenge': challenge(CH15),
  'search-challenge': challenge(CH18),
  'ex-challenge': challenge(CH20),
  // Counting up needs a macro too, which only one level of the chapter opens.
  'ctrl-challenge': { chapter: 24, allowed: [...new Set([...challenge(CH24).allowed, ...CH24.find((l) => l.id === 'ctrl-number-list')!.allowed])] },
};

const task = (t: Task): EditLevel => ({
  kind: 'edit',
  id: t.id,
  version: 1,
  chapter: SETS[t.after].chapter,
  title: L(t.title),
  intro: [L(t.story)],
  newCommands: [],
  text: t.text,
  start: { line: 0, ch: 0 },
  target: t.target,
  allowed: [...SETS[t.after].allowed],
  recommended: { keys: keys(t.rec), reason: L(t.reason) },
  best: known(t.rec),
  hints: [L(t.hints[0]), L(t.hints[1])],
  unlockAfter: t.after,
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
    id: 'task-list', title: 'Tidy a list', after: 'op-challenge',
    story: 'A list has one item indented too far and one item twice. Make every item line up, and keep one "cherry".',
    text: ['fruits = [', '    "apple",', '        "banana",', '  "cherry",', '    "cherry",', ']'],
    target: ['fruits = [', '    "apple",', '    "banana",', '    "cherry",', ']'],
    rec: 'jj4xjdd', reason: 'A count in front of x removes four spaces at once. Delete the badly indented copy with dd.',
    hints: ['"banana" has four spaces too many. One "cherry" line goes away.', '`jj`, then `4x`.'],
  }),
  task({
    id: 'task-param', title: 'Add a parameter', after: 'op-challenge',
    story: 'greet() needs a second parameter, punct. Add it to the definition, use it in the body, and pass "!" in the call.',
    text: ['def greet(name):', '    print("Hello, " + name)', '', 'greet("Ada")'],
    target: ['def greet(name, punct):', '    print("Hello, " + name + punct)', '', 'greet("Ada", "!")'],
    rec: 'f)i,<Space>punct<Esc>j$i<Space>+<Space>punct<Esc>G$i,<Space>"!"<Esc>',
    reason: 'f) and $ put you right on the closing parenthesis, and i types before it.',
    hints: ['Each line gets new text just before its last ).', '`f)` then `i`.'],
  }),
  task({
    id: 'task-imports', title: 'Sort imports', after: 'op-challenge',
    story: 'Put the imports in alphabetical order: json, os, sys.',
    text: ['import sys', 'import os', 'import json'],
    target: ['import json', 'import os', 'import sys'],
    rec: 'ddGpggddp', reason: 'dd cuts a line and p puts it below the cursor. Two moves sort three lines.',
    hints: ['Move "sys" to the bottom first.', '`dd`, `G`, `p`.'],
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
    id: 'task-config', title: 'Change the config', after: 'obj-challenge',
    story: 'Point the app at the real server: host "example.com", port 443.',
    text: ['config = {', '    "host": "localhost",', '    "port": 8000,', '}'],
    target: ['config = {', '    "host": "example.com",', '    "port": 443,', '}'],
    rec: 'jflci"example.com<Esc>jbciw443<Esc>', reason: 'ci" replaces a whole string, and ciw a whole number, from anywhere inside.',
    hints: ['Change the text inside the quotes, then the number.', 'On "localhost", press `ci"`.'],
  }),
  task({
    id: 'task-function', title: 'Remove a function', after: 'obj-challenge',
    story: 'old() is not used any more. Delete it and the empty line after it.',
    text: ['def keep():', '    return 1', '', 'def old():', '    return 0', '', 'def also_keep():', '    return 2'],
    target: ['def keep():', '    return 1', '', 'def also_keep():', '    return 2'],
    rec: '3jdipdd', reason: 'dip deletes the whole block, however many lines it has.',
    hints: ['The block "def old" and one empty line go away.', '`3j`, then `dip`.'],
  }),
  task({
    id: 'task-version', title: 'Bump the version', after: 'obj-challenge',
    story: 'Release time: set the version to "2.0.0" and make the package public (private: false).',
    text: ['{', '  "name": "app",', '  "version": "1.2.3",', '  "private": true', '}'],
    target: ['{', '  "name": "app",', '  "version": "2.0.0",', '  "private": false', '}'],
    rec: '/1<CR>ci"2.0.0<Esc>j$ciwfalse<Esc>', reason: 'Search jumps into the string, and ci" replaces it from inside.',
    hints: ['Change "1.2.3", then true.', 'Search for `1`, then `ci"`.'],
  }),
  task({
    id: 'task-rename', title: 'Rename a variable', after: 'dot-challenge',
    story: 's is a bad name. Rename it to sum everywhere in the function.',
    text: ['def total(items):', '    s = 0', '    for x in items:', '        s += x', '    return s'],
    target: ['def total(items):', '    sum = 0', '    for x in items:', '        sum += x', '    return sum'],
    rec: 'jwciwsum<Esc>jjw.j$.', reason: 'Change the name once with ciw, then . repeats the same change on each other s.',
    hints: ['Three s become sum.', '`ciw` once, then `.` on the others.'],
  }),
  task({
    id: 'task-calls', title: 'Swap a function', after: 'dot-challenge',
    story: 'Replace every log( call with print(.',
    text: ['log("start")', 'run()', 'log("middle")', 'run()', 'log("end")'],
    target: ['print("start")', 'run()', 'print("middle")', 'run()', 'print("end")'],
    rec: 'ciwprint<Esc>jj0.jj0.', reason: 'ciw changes the name; 0 goes back to the line start so . can do it again.',
    hints: ['Change "log" three times.', '`ciw`, type `print`, Esc. Then `jj0.`.'],
  }),
  task({
    id: 'task-log-level', title: 'Quieter logs', after: 'sub-challenge',
    story: 'Too much DEBUG output. Change every DEBUG to INFO.',
    text: ['log("DEBUG", "start")', 'if ok: log("DEBUG", "ok")', 'log("DEBUG", "done")', 'retry(log("DEBUG", "fail"))', 'log("DEBUG", "end")'],
    target: ['log("INFO", "start")', 'if ok: log("INFO", "ok")', 'log("INFO", "done")', 'retry(log("INFO", "fail"))', 'log("INFO", "end")'],
    rec: ':%s/DEBUG/INFO<CR>', reason: ':%s changes it on every line at once, wherever it is on the line.',
    hints: ['Five lines, one DEBUG each, all in different places.', 'One `:%s` command does all five.'],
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
  }),
  task({
    id: 'task-rename-all', title: 'Rename everywhere', after: 'search-challenge',
    story: 'tmp is a bad name. Rename every tmp to total. The cursor is on the first one.',
    text: ['tmp = load()', 'tmp = clean(tmp)', 'save(tmp)'],
    target: ['total = load()', 'total = clean(total)', 'save(total)'],
    rec: '*cgntotal<Esc>...', reason: '* searches for the word, cgn changes the next match, and each . changes the next one after that.',
    hints: ['Four tmp, two on the same line.', '`*`, then `cgn`, then `.`.'],
  }),
  task({
    id: 'task-sort-deps', title: 'Sort the dependencies', after: 'ex-challenge',
    story: 'Keep this dependency list in alphabetical order, so a reviewer can find a name.',
    text: ['react', 'vite', 'codemirror', 'zod', 'axios', 'lodash'],
    target: ['axios', 'codemirror', 'lodash', 'react', 'vite', 'zod'],
    rec: ':sort<CR>', reason: ':sort orders every line of the file at once.',
    hints: ['Six names, a to z.', 'One Ex command does it.'],
  }),
  task({
    id: 'task-servers', title: 'More servers', after: 'ctrl-challenge',
    story: 'The shop needs four web servers instead of one. Each gets the next name and the next port.',
    text: ['web1: 8081'],
    target: ['web1: 8081', 'web2: 8082', 'web3: 8083', 'web4: 8084'],
    rec: 'qaYp<C-a>$<C-a>q2@a', reason: 'Copy the line and raise both numbers once, in a macro. Every replay starts from the newest line.',
    hints: ['Copy the line, then raise each number by 1.', '`qa`, `Yp`, `<C-a>$<C-a>`, `q`. Then `2@a`.'],
  }),
];
