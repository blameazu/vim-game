import type { EditLevel, Pos } from '../core/types';
import { ALL, OBJECTS, OPS, L, keys, known } from './helpers';
import { CH11, CH12 } from './ch9-12-more';
import { CH15 } from './ch15-16-new';
import { CH18, CH20 } from './ch17-20-more';
import { CH28 } from './ch28-replace';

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
  /** The first letter when missing. */
  start?: Pos;
  clipboard?: string;
  /** The finished text has to be copied to the clipboard as well. */
  copies?: boolean;
  /** A known shorter way, and why the recommended one is still the one to learn. */
  best?: string;
  whyLonger?: string;
}

/** What a chapter's challenge allows: tasks opened by it allow the same. */
const challenge = (chapter: readonly EditLevel[] | readonly { chapter: number; allowed: readonly string[] }[]) => {
  const last = chapter.at(-1)!;
  return { chapter: last.chapter, allowed: last.allowed };
};

/**
 * From chapter 24 on a task opens everything taught so far: choosing the right command is the task.
 * Each list adds what its chapter teaches.
 */
const TOOLS = [
  ...ALL, 'I', 'D', 'C', 's', 'S', 'cc', 'J', 'X', '~', 'Y', 'W', 'B', 'E', '?', 'N', '*', '#', 'gn', '>', '<', '>>', '<<', 'gu', 'gU',
  'i{', 'i[', "i'", 'a"', 'ap', 'v', 'V', '"', 'q', '@', '@@', ':s', ':%s', ':g', ':v', ':norm', ':sort', '<C-r>', '<C-a>', '<C-x>', '<C-v>',
];
const BACK = [...TOOLS, '<C-o>', '<C-i>', 'gd'];
const TAGS = [...BACK, 'it', 'at'];
const PASTE = [...TAGS, '<C-r>0', '<C-r>"'];
const STRAIGHT = [...PASTE, ":'<,'>s", ":'<,'>sort", '=', '=='];
const CLIPBOARD = [...STRAIGHT, '"+', '<C-r>+'];
const AGAIN = [...CLIPBOARD, 'gv'];

const SETS = {
  'op-challenge': { chapter: 6, allowed: OPS },
  'obj-challenge': { chapter: 7, allowed: OBJECTS },
  'dot-challenge': { chapter: 8, allowed: ALL },
  'sub-challenge': challenge(CH11),
  'macro-challenge': challenge(CH12),
  'indent-case-challenge': challenge(CH15),
  'search-challenge': challenge(CH18),
  'ex-challenge': challenge(CH20),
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
  version: 1,
  chapter: SETS[t.after].chapter,
  title: L(t.title),
  intro: [L(t.story)],
  newCommands: [],
  text: t.text,
  start: t.start ?? { line: 0, ch: 0 },
  target: t.target,
  allowed: [...SETS[t.after].allowed],
  recommended: { keys: keys(t.rec), reason: L(t.reason), ...(t.whyLonger ? { whyLonger: L(t.whyLonger) } : {}) },
  best: known(t.best ?? t.rec),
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
    rec: ':%s/http/https/gc<CR>yynyny', reason: 'c shows you each address, so you decide with your eyes and not with a clever pattern.',
    best: ':%s/tp/&s/c<CR>yynyny', whyLonger: 'The letters tp are in the same places, and & in the new text stands for what was found. With one match on each line, g is not needed.',
    hints: ['One replacement, and a question at each address.', '`:%s/http/https/gc`, then `y` or `n`.'],
  }),
  task({
    id: 'task-unwrap', title: 'Remove an if', after: 'indent-challenge',
    story: 'The check for ready is not needed any more. Remove that if and its closing brace, keep what is inside, and leave the code straight.',
    text: ['function save(file) {', '  if (ready) {', '      if (file.changed) {', '    file.write();', '        file.close();', '      }', '    done(file);', '  }', '}'],
    target: ['function save(file) {', '  if (file.changed) {', '    file.write();', '    file.close();', '  }', '  done(file);', '}'],
    rec: 'jdd5jdd=ip', reason: 'Delete the two lines and let = work out every indent. No line has to be moved by hand.',
    hints: ['The second line goes, and so does the brace that closes it, the last but one.', '`jdd`, `5jdd`, then `=ip`.'],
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
    rec: 'YpVr=jjV4j:sort<CR><C-v>4jI-<Space><Esc>', reason: 'Three selections, three tools: a line for r, five lines for :sort, and a block for I.',
    hints: ['The title first, then the order, then the dashes.', '`YpVr=`, `jjV4j:sort`, then `<C-v>4j` and `I`.'],
  }),
  task({
    id: 'task-to-array', title: 'Paste a list into code', after: 'select-challenge',
    story: 'These cities came out of an e-mail. Sort them, and turn each one into a string with an indent, quotes and a comma.',
    text: ['const CITIES = [', 'oslo', 'lima', 'rome', 'cairo', 'tokyo', 'quito', '];'],
    target: ['const CITIES = [', "  'cairo',", "  'lima',", "  'oslo',", "  'quito',", "  'rome',", "  'tokyo',", '];'],
    rec: "jV5j:sort<CR><C-v>5jI<Space><Space>'<Esc>gv$A',<Esc>", reason: 'gv brings the block back, and $ lets it follow every line end, so both ends are typed only once.',
    hints: ['Six lines: sort them, type the front of all of them, then the end of all of them.', '`V5j:sort`, then `<C-v>5j` and `I`. After that `gv$` and `A`.'],
  }),
  task({
    id: 'task-rename-local', title: 'Rename in one function', after: 'select-challenge',
    story: 'In this function el should be called item, everywhere. The el outside the function is a different one and stays.',
    text: ['const el = first(menu);', '', 'function paint(el) {', '  el.show();', '  el.move(el.left, el.top);', '  if (el.small) {', '    el.grow(el.size * 2);', '    el.color = el.border;', '  }', '  el.done = true;', '  return el;', '}', '', 'paint(el);'],
    target: ['const el = first(menu);', '', 'function paint(item) {', '  item.show();', '  item.move(item.left, item.top);', '  if (item.small) {', '    item.grow(item.size * 2);', '    item.color = item.border;', '  }', '  item.done = true;', '  return item;', '}', '', 'paint(el);'],
    rec: 'jjV}:s/el/item/g<CR>', reason: 'Twelve changes in one command, and the selection keeps it away from the other el.',
    hints: ['Select the function, then replace only there.', '`jj`, `V}`, `:`, then `s/el/item/g`.'],
  }),
];
