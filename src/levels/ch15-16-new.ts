import type { EditLevel } from '../core/types';
import { BASIC_EDIT, HJKL, JUMP, LINE, L, at, cmd, keys, known } from './helpers';

// ---------- Chapter 15: Indent and case ----------

const in1 = ['if (ready) {', 'start();', "    log('go');", '}'];
const in2 = ['function hello() {', "      say('hi');", "      say('bye');", '}', '', 'hello();'];
const cs1 = ['const max_size = 10;', 'const min_size = 1;', 'const timeout = 30;'];
const cc1 = ['const api_url = getUrl();', 'function fetchAll() {', 'const list = load(api_url);', 'return list;', '}'];
const cs2 = ['-- FIND ACTIVE USERS', 'select name from users', 'where active = 1;'];

export const CH15: EditLevel[] = [
  {
    kind: 'edit',
    id: 'shift-lines',
    version: 1,
    chapter: 15,
    title: L('Indent a line'),
    intro: [
      L('The indent is too small or too big? `>>` moves the line one step to the right, `<<` one step to the left. Here one step is 2 spaces.'),
      L('The cursor can be anywhere on the line.'),
    ],
    newCommands: [cmd('>>', 'indent the line'), cmd('<<', 'unindent the line')],
    text: in1,
    start: { line: 0, ch: 0 },
    target: ['if (ready) {', '  start();', "  log('go');", '}'],
    allowed: [...LINE, ...BASIC_EDIT, 'a', '>>', '<<'],
    recommended: {
      keys: keys('j>>j<<'),
      reason: L('Typing spaces means going to the line start and leaving Insert mode. >> and << fix the indent in two keys from anywhere on the line.'),
    },
    best: known('j>>j<<'),
    hints: [L('Line 2 needs more indent, line 3 less. You do not have to go to the start of the line or type spaces.'), L('`j` then `>>`. Then `j` and `<<`.')],
  },
  {
    kind: 'edit',
    id: 'shift-motion',
    version: 1,
    chapter: 15,
    title: L('Indent several lines'),
    intro: [
      L('Are several lines indented too far, or not far enough? `<<` takes one line at a time. `>` and `<` are verbs like `d`: `<}` unindents every line down to the end of the paragraph.'),
      L('A line with no indent stays as it is, so you can include it.'),
    ],
    newCommands: [cmd('<', 'unindent over a motion: <j, <}'), cmd('>', 'indent over a motion: >j, >}')],
    text: in2,
    start: { line: 0, ch: 0 },
    target: ['function hello() {', "  say('hi');", "  say('bye');", '}', '', 'hello();'],
    allowed: [...JUMP, ...BASIC_EDIT, '>>', '<<', '>', '<', '.'],
    recommended: {
      keys: keys('<}.'),
      reason: L('<} moves the whole paragraph at once; the lines with no indent stay. The paragraph is two steps too far, so . does it once more.'),
    },
    best: known('<}.'),
    hints: [L('Shift the whole paragraph, twice.'), L('`<}` then `.`.')],
  },
  {
    kind: 'edit',
    id: 'case-word',
    version: 1,
    chapter: 15,
    title: L('Upper case'),
    intro: [
      L('A name has to be all capitals, like a constant? `gU` is a verb that makes text upper case, and `gu` makes it lower case.'),
      L('`gUiw` does it to the word under the cursor. You do not type the word again.'),
    ],
    newCommands: [cmd('gU', 'make upper case: gUiw, gUw'), cmd('gu', 'make lower case: guiw, guw')],
    text: cs1,
    start: at(cs1, 0, '_'),
    target: ['const MAX_SIZE = 10;', 'const MIN_SIZE = 1;', 'const TIMEOUT = 30;'],
    allowed: [...JUMP, ...BASIC_EDIT, 'd', 'c', 'iw', 'aw', 'gU', 'gu', '.'],
    recommended: {
      keys: keys('gUiwj.j.'),
      reason: L('gUiw changes the whole word wherever the cursor is in it. Each name starts in the same column, so j and . do the next one.'),
    },
    best: known('gUiwj.j.'),
    hints: [L('Make one name upper case, then repeat it on the next lines.'), L('`gUiw`, then `j.` twice.')],
  },
  {
    kind: 'edit',
    id: 'case-line',
    version: 1,
    chapter: 15,
    title: L('Fix the shouting'),
    intro: [
      L('A whole line in the wrong case? For `~` you would have to count the letters. `guu` makes it lower case, and `gUU` upper case.'),
      L('For one word, go to its first letter: `gUw` makes upper case up to the next word.'),
    ],
    newCommands: [cmd('guu', 'whole line lower case'), cmd('gUU', 'whole line upper case')],
    text: cs2,
    start: { line: 0, ch: 0 },
    target: ['-- find active users', 'SELECT name FROM users', 'WHERE active = 1;'],
    allowed: [...JUMP, ...BASIC_EDIT, 'iw', 'gU', 'gu', 'guu', 'gUU', '.', '~'],
    recommended: {
      keys: keys('guujgUwww.j0.'),
      reason: L('guu fixes the comment in one go. In SQL only the keywords are upper case: gUw does one, and . repeats it on the others.'),
    },
    best: known('guujgUwww.j0.'),
    hints: [L('Lower case the first line, then upper case each keyword.'), L('`guu`, `j`, `gUw`. Then `ww.` and `j0.`.')],
  },
  {
    kind: 'edit',
    id: 'indent-case-challenge',
    version: 1,
    chapter: 15,
    title: L('Constant and indent'),
    intro: [L('Challenge: api_url is a constant, so write it in upper case in both places. Then indent the function body.')],
    newCommands: [],
    text: cc1,
    start: { line: 0, ch: 0 },
    target: ['const API_URL = getUrl();', 'function fetchAll() {', '  const list = load(API_URL);', '  return list;', '}'],
    allowed: [...JUMP, ...BASIC_EDIT, 'd', 'c', 'iw', 'gU', 'gu', 'guu', 'gUU', '>>', '<<', '>', '<', '.'],
    recommended: {
      keys: keys('wgUiwjjfp.>j'),
      reason: L('Do both upper case changes first, so . still means gUiw. Then >j indents both body lines at once.'),
    },
    best: known('wgUiwjjfp.>j'),
    hints: [L('Upper case the first api_url, find the second and repeat, then indent two lines.'), L('`wgUiw`, `jj`, `fp` and `.`. Then `>j`.')],
  },
];

// ---------- Chapter 16: Marks, registers, :g ----------

const mk1 = [
  'function main() {',
  '  setup();',
  '  // old: remove from here',
  '  legacyInit();',
  '  legacyLoad();',
  '  legacyCheck();',
  '  legacyRetry();',
  '  legacyLog();',
  '  legacyFlush();',
  '  legacyClose();',
  '  // old: to here',
  '  run();',
  '}',
];
const rg1 = ['const userRepository = connect();', 'TODO.save();', 'TODO.load();', 'TODO.close();'];
const lg1 = [
  '[info] server started',
  '[error] disk full',
  '[info] request /home',
  '[warn] slow query',
  '[info] request /about',
  '[error] timeout',
  '[info] cache hit',
  '[warn] retry',
  '[error] bad input',
  '[info] done',
];
const gl1 = [
  'function load(path) {',
  "  debug('start', path);",
  '  const text = read(path);',
  "  debug('read', text.length);",
  '  const data = parse(text);',
  "  debug('parsed', data.ok);",
  '  check(data);',
  "  debug('checked');",
  '  return data;',
  '}',
];

export const CH16: EditLevel[] = [
  {
    kind: 'edit',
    id: 'mark-delete',
    version: 1,
    chapter: 16,
    title: L('Mark the spot'),
    intro: [
      L('To delete many lines without counting them, mark one end first. `ma` puts mark a on the cursor\'s line, and `\'a` jumps back to that line from anywhere.'),
      L('Then go to the other end. `\'a` is a motion, so `d\'a` deletes every line from here to the mark.'),
    ],
    newCommands: [cmd('m', 'set a mark: ma'), cmd("'", "jump to a mark's line: 'a")],
    text: mk1,
    start: at(mk1, 2, '/'),
    target: ['function main() {', '  setup();', '  run();', '}'],
    allowed: [...HJKL, 'w', 'b', '0', '^', '$', 'gg', 'G', ...BASIC_EDIT, 'd', 'dd', 'm', "'"],
    recommended: {
      keys: keys("maGkkd'a"),
      reason: L("Mark where the old code starts, go to where it ends, and delete back to the mark. You never count the lines, and it works the same for 9 lines or 90."),
    },
    best: known("maGkkd'a"),
    hints: [L('Mark this line, then go to the last old line.'), L("`ma`, then `G` and `kk`. Then `d'a`.")],
  },
  {
    kind: 'edit',
    id: 'register-zero',
    version: 1,
    chapter: 16,
    title: L('The copy is still there'),
    intro: [
      L('Did you paste over a selection (`vep`)? The text you replaced goes into the register, the place for copied text. So the next `p` pastes that, not your copy.'),
      L('Register 0 keeps your last copy, whatever you deleted since: `"0p` pastes it.'),
    ],
    newCommands: [cmd('"', 'pick a register: "0p pastes your last copy')],
    text: rg1,
    start: at(rg1, 0, 'user'),
    target: ['const userRepository = connect();', 'userRepository.save();', 'userRepository.load();', 'userRepository.close();'],
    allowed: [...LINE, 'gg', 'G', ...BASIC_EDIT, 'v', 'y', 'iw', 'p', 'P', 'd', '"'],
    recommended: {
      keys: keys('yej0vepj0ve"0pj0ve"0p'),
      reason: L('Copy the name once. After the first paste over TODO, p would paste TODO back; "0p still pastes the name.'),
    },
    best: known('yej0vepj0ve"0pj0ve"0p'),
    hints: [L('Copy the name, then paste it over each TODO.'), L('`ye`, then `j0vep`. For the next two: `j0ve"0p`.')],
  },
  {
    kind: 'edit',
    id: 'global-delete',
    version: 1,
    chapter: 16,
    title: L('Every matching line'),
    intro: [
      L('The lines to delete are all over the file? Do not look for them one by one: `:g/debug/d` runs `d` (delete line) on every line that has debug in it.'),
      L('`:g!/debug/d` (or `:v/debug/d`) does it on the lines that do not.'),
    ],
    newCommands: [cmd(':g', 'run a command on every matching line: :g/word/d')],
    text: gl1,
    start: { line: 0, ch: 0 },
    target: ['function load(path) {', '  const text = read(path);', '  const data = parse(text);', '  check(data);', '  return data;', '}'],
    allowed: [...JUMP, ...BASIC_EDIT, 'd', 'dd', '.', ':g', ':v'],
    recommended: {
      keys: keys(':g/debug/d<CR>'),
      reason: L('Four lines to delete, spread out. One :g command finds and deletes all of them, and it costs the same for 40.'),
      whyLonger: L('b appears only in the debug lines here, so a one-letter pattern works. In real code a word you can read is safer.'),
    },
    best: known(':g/b/d<CR>'),
    hints: [L('Do not look for the lines yourself. Give Vim the word that is in all of them.'), L('`:g/debug/d` and Enter.')],
  },
  {
    kind: 'edit',
    id: 'log-challenge',
    version: 1,
    chapter: 16,
    title: L('Only the errors'),
    intro: [L('Challenge: keep only the error lines of this log.')],
    newCommands: [],
    text: lg1,
    start: { line: 0, ch: 0 },
    target: ['[error] disk full', '[error] timeout', '[error] bad input'],
    allowed: [...JUMP, ...BASIC_EDIT, 'd', 'dd', '.', 'y', 'yy', 'p', 'P', 'm', "'", '"', ':g', ':v'],
    recommended: {
      keys: keys(':v/error/d<CR>'),
      reason: L('Seven lines go and three stay. :v deletes every line without error in one command, however long the log is.'),
      whyLonger: L('rr appears only in error here, so :v/rr/d is shorter. In a real log a word you can read is safer.'),
    },
    best: known(':v/rr/d<CR>'),
    hints: [L('The lines you keep all have one word in common. Delete the lines without it.'), L('`:v/error/d` and Enter.')],
  },
];
