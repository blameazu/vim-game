import type { DailyTier, Level, Localized, Pos } from '../core/types';
import { JUMP, LINE, OPS, L, at, end, keys, known, proven } from './helpers';

/**
 * Daily challenge pool. Beginner puzzles only use chapters 0-2 (open after
 * chapter 2), advanced ones up to chapter 6 (open after chapter 6).
 * Everyone gets the same puzzle on the same UTC day.
 */

const OPEN: Record<DailyTier, { after: string; chapter: number }> = {
  beginner: { after: 'move-mix', chapter: 2 },
  advanced: { after: 'op-challenge', chapter: 6 },
};
const B_EDIT = [...LINE, 'i', 'x', 'u'];

interface Common {
  id: string;
  tier: DailyTier;
  title: string;
  text: string[];
  start: Pos;
  allowed: string[];
  rec: string;
  reason: string;
  hints: [string, string];
  /** Defaults to the recommended path. */
  best?: string;
  whyLonger?: string;
}

function base(c: Common) {
  return {
    id: c.id,
    version: 1,
    chapter: OPEN[c.tier].chapter,
    title: L(c.title),
    newCommands: [],
    text: c.text,
    start: c.start,
    allowed: c.allowed,
    recommended: { keys: keys(c.rec), reason: L(c.reason), ...(c.whyLonger ? { whyLonger: L(c.whyLonger) } : {}) },
    hints: [L(c.hints[0]), L(c.hints[1])] as [Localized, Localized],
    unlockAfter: OPEN[c.tier].after,
  };
}

/** A movement puzzle. `proven` marks a best path the solver proved shortest. */
const move = (c: Common & { goals: Pos[]; proven: boolean }): Level => ({
  ...base(c),
  kind: 'move',
  intro: [L('Daily puzzle: reach every target in order with as few keys as you can.')],
  goals: c.goals,
  best: c.proven ? proven(c.best ?? c.rec) : known(c.best ?? c.rec),
});

const edit = (c: Common & { target: string[] }): Level => ({
  ...base(c),
  kind: 'edit',
  intro: [L('Daily puzzle: make the text match the target with as few keys as you can.')],
  target: c.target,
  best: known(c.best ?? c.rec),
});

// ---------- Beginner: h j k l w b e 0 ^ $, then i x u ----------

const b1 = ['The early bird gets the worm.', 'But the second mouse gets the cheese.'];
const b2 = ['    total = price * count', '    return total'];
const b3 = ['one two three four five', 'six seven eight nine ten'];
const b4 = ['A short line.', 'This line is much, much longer than the others.', 'Tiny.'];
const b5 = ['Keep your hands on the home row.', 'Your wrists will thank you.'];
const b6 = ['def area(width, height):', '    result = width * height', '    return result'];
const b7 = ['red, green, blue', 'cyan, magenta, yellow', 'black, white'];
const b8 = ['Every word is a stepping stone.'];
const b9 = ['if ready:', '    start()', 'else:', '    wait()'];
const b10 = ['Small steps add up.', 'Big jumps save time.', 'Pick the right one.'];
const b11 = ['Vim is a fun editor!!'];
const b12 = ['The the cat sat.'];
const b13 = ['print("helo")'];
const b14 = ['Fix this lline.', 'And this onne.'];
const b15 = ['I love Vim', 'You love Vim'];

const B = { tier: 'beginner' as const, start: { line: 0, ch: 0 } };

export const DAILY_BEGINNER: Level[] = [
  move({ ...B, id: 'daily-b01', title: 'Early bird', text: b1, allowed: LINE, proven: true,
    goals: [at(b1, 0, 'gets'), at(b1, 1, 'mouse'), end(b1, 1)],
    rec: 'wwwj$', reason: 'w jumps a whole word. "mouse" sits right below "gets", so j is enough.',
    hints: ['Target 1 is the fourth word.', 'Press `w` three times, then look straight down.'] }),
  move({ ...B, id: 'daily-b02', title: 'Indented', text: b2, allowed: LINE, proven: true,
    goals: [at(b2, 0, 'total'), end(b2, 0), at(b2, 1, 'return')],
    rec: 'w$w', best: 'w$w', reason: 'w skips the spaces. At the end of a line, w goes on to the first word of the next line.',
    hints: ['Target 1 is the first letter after the spaces.', 'Press `^`.'] }),
  move({ ...B, id: 'daily-b03', title: 'Count the words', text: b3, allowed: LINE, proven: true,
    goals: [at(b3, 0, 'four'), at(b3, 1, 'seven'), at(b3, 1, 'ten')],
    rec: 'wwwwww$b', best: 'jbbjbb$b', reason: 'w goes on to the next line by itself. The last word is $ then b.',
    hints: ['w keeps going onto the next line.', '`www` for "four". For "ten", try `$` then `b`.'] }),
  move({ ...B, id: 'daily-b04', title: 'Line ends', text: b4, allowed: LINE, proven: true,
    goals: [end(b4, 0), end(b4, 1), end(b4, 2), at(b4, 2, 'Tiny')],
    rec: '$jj0', best: '$jjb', reason: 'After $, j stays at the end of every line, long or short.',
    hints: ['Most targets are line ends.', 'Press `$`, then `j`.'] }),
  move({ ...B, id: 'daily-b05', title: 'Home row', text: b5, allowed: LINE, proven: true,
    goals: [at(b5, 0, 'home'), at(b5, 1, 'wrists'), at(b5, 1, 'thank')],
    rec: '$bbj0www', best: '$bbj0www', reason: '"home" is near the end, so start from $ and go back with b. 0 starts the next line over.',
    hints: ['"home" is the second word from the end.', 'Press `$`, then `b` twice.'] }),
  move({ ...B, id: 'daily-b06', title: 'Width and height', text: b6, allowed: LINE, proven: true,
    goals: [at(b6, 0, 'width'), at(b6, 1, 'width'), at(b6, 2, 'result')],
    rec: 'wwwjwwjb', best: 'jekejjb', reason: 'w counts ( as a word too. j keeps the column, then b finds the word start.',
    whyLonger: 'On line 2, `e` stops at the end of "result", which is right under "width", so `k` lands on it. It only works because the words happen to line up.',
    hints: ['"width" is three words in: "area", "(" and "width".', '`www`.'] }),
  move({ ...B, id: 'daily-b07', title: 'Colors', text: b7, allowed: LINE, proven: true,
    goals: [at(b7, 0, 'blue'), at(b7, 1, 'yellow'), at(b7, 2, 'white')],
    rec: '$bj$bj$b', best: 'jbejjb', whyLonger: '`b` can jump back to the line above, and the end of "blue" happens to sit right above "yellow", so `e` then `j` gets there. That is luck in this text; `$` then `b` works on any line.', reason: 'The last word of a line is $ then b.',
    hints: ['Every target is the last word of its line.', 'Press `$` then `b`.'] }),
  move({ ...B, id: 'daily-b08', title: 'Stepping stones', text: b8, allowed: LINE, proven: true,
    goals: [at(b8, 0, 'Every', 0, 4), at(b8, 0, 'stepping', 0, 7), at(b8, 0, 'is')],
    rec: 'eeeeebbb', best: 'ewwwebbb', reason: 'e lands on word ends, b goes back to word starts.',
    hints: ['Target 1 is the end of "Every".', 'Press `e`.'] }),
  move({ ...B, id: 'daily-b09', title: 'If and else', text: b9, allowed: LINE, proven: true,
    goals: [at(b9, 1, 'start'), at(b9, 3, 'wait'), end(b9, 3)],
    rec: 'j^jj$', best: 'jwjj$', reason: '^ skips the indent, and the column stays as you go down.',
    hints: ['Target 1 is the first letter of line 2.', '`j` then `^`.'] }),
  move({ ...B, id: 'daily-b10', title: 'Steps and jumps', text: b10, allowed: LINE, proven: true,
    goals: [end(b10, 0), at(b10, 1, 'time'), at(b10, 2, 'Pick')],
    rec: '$jbj0', reason: 'Line ends are one $ away, line starts one 0 away.',
    hints: ['Target 1 is the end of line 1.', 'Press `$`.'] }),
  edit({ ...B, id: 'daily-b11', title: 'Too excited', text: b11, allowed: B_EDIT,
    target: ['Vim is a fun editor!'],
    rec: '$x', reason: '$ gets to the extra mark, one x removes it.',
    hints: ['Only the last letter is extra.', '`$` then `x`.'] }),
  edit({ ...B, id: 'daily-b12', title: 'Double word', text: b12, allowed: B_EDIT,
    target: ['The cat sat.'],
    rec: 'wxxxx', reason: 'w gets to the second "the", four x remove it and its space.',
    hints: ['The second "the" and its space go away.', '`w`, then `x` four times.'] }),
  edit({ ...B, id: 'daily-b13', title: 'Hello', text: b13, allowed: B_EDIT,
    target: ['print("hello")'],
    rec: 'wweil<Esc>', reason: 'w and e get to the word; i types right before the cursor.',
    hints: ['One l is missing.', 'Go to the o of "helo", then `i`, type `l`, Esc.'] }),
  edit({ ...B, id: 'daily-b14', title: 'Two typos', text: b14, allowed: B_EDIT,
    target: ['Fix this line.', 'And this one.'],
    rec: 'wwxjlx', reason: 'Go to each extra letter, then x. Either copy of the letter will do.',
    hints: ['Remove one extra letter on each line.', '`ww` then `x`.'] }),
  edit({ ...B, id: 'daily-b15', title: 'Love', text: b15, allowed: B_EDIT,
    target: ['I really love Vim', 'You really love Vim'],
    rec: 'wireally<Space><Esc>jbireally<Space><Esc>', reason: 'w gets you to "love"; i types before it.',
    hints: ['Add "really " before each "love".', '`w`, then `i` and type.'] }),
];

// ---------- Advanced: up to d c y p ----------

const a1 = ['const items = [', '  "apple",', '  "banana",', '  "cherry",', '  "date",', '];'];
const a2 = ['function sum(list) {', '  let total = 0;', '  for (const n of list) total += n;', '  return total;', '}'];
const a3 = ['x = compute(a, (b + c) * d)'];
const a4 = ['# setup', 'import json', '', '# load', 'data = json.load(f)', '', '# save', 'json.dump(data, g)'];
const a5 = ['let a = 1, b = 2, c = 3, d = 4;'];
const a6 = ['const greeting = "Hello";', 'console.log(greeting);'];
const a7 = ['name = "Ada Lovelace"'];
const a8 = ['def run(fast, safe, quiet):', '    pass'];
const a9 = ['TODO: remove this line', 'keep = True', 'TODO: and this one', 'done = True'];
const a10 = ['total = price * qty + tax'];
const a11 = ['colors = ["red", "green", "blue"]'];
const a12 = ['return value  # temporary hack'];
const a13 = ['if (a > b) {', '  max = a;', '} else {', '  max = b;', '}'];
const a14 = ['x = 1', 'y = 2'];
const a15 = ['print("one")', 'print("two")', 'print("three")'];

const A = { tier: 'advanced' as const, start: { line: 0, ch: 0 } };

export const DAILY_ADVANCED: Level[] = [
  move({ ...A, id: 'daily-a01', title: 'Fruit list', text: a1, allowed: JUMP, proven: false,
    goals: [at(a1, 4, 'date'), at(a1, 1, 'apple'), at(a1, 5, ']')],
    rec: '4jfd3kG', best: '14w3kG', whyLonger: 'Counting that many words by eye is not practical. A search or a find works the same in any text.', reason: 'A count moves many lines in two keys; G goes to the last line.',
    hints: ['Target 1 is four lines down.', '`4j`, then `fd`.'] }),
  move({ ...A, id: 'daily-a02', title: 'Loop', text: a2, allowed: JUMP, proven: false,
    goals: [at(a2, 2, '+'), at(a2, 0, '{'), at(a2, 4, '}')],
    rec: 'jjf+gg$%', best: '19w2kG', whyLonger: 'Counting that many words by eye is not practical. A search or a find works the same in any text.', reason: 'f finds the sign, and % jumps from one brace to its partner.',
    hints: ['Target 1 is the + on the loop line.', '`jj` then `f+`.'] }),
  move({ ...A, id: 'daily-a03', title: 'Brackets', text: a3, allowed: JUMP, proven: false,
    goals: [at(a3, 0, '('), at(a3, 0, ')', 1), at(a3, 0, '(', 1), at(a3, 0, ')', 0)],
    rec: 'f($,%', reason: '$ reaches the last bracket, , repeats f( backward, and % jumps to the partner.',
    hints: ['Target 1 is the first (. Target 2 ends the line.', '`f(` then `$`.'] }),
  move({ ...A, id: 'daily-a04', title: 'Sections', text: a4, allowed: JUMP, proven: false,
    goals: [{ line: 5, ch: 0 }, { line: 2, ch: 0 }, at(a4, 7, 'g)')],
    rec: '}}{G$h', reason: '} and { skip whole sections. G and $ reach the far corner.',
    hints: ['The first two targets are empty lines.', 'Press `}` twice.'] }),
  move({ ...A, id: 'daily-a05', title: 'Commas', text: a5, allowed: JUMP, proven: false,
    goals: [at(a5, 0, ',', 0), at(a5, 0, ',', 2), at(a5, 0, ',', 1)],
    rec: 'f,;;,', reason: '; finds the same letter again to the right, , to the left.',
    hints: ['All targets are commas.', '`f,` then `;`.'] }),
  move({ ...A, id: 'daily-a06', title: 'Two lines', text: a6, allowed: JUMP, proven: false,
    goals: [at(a6, 1, 'greeting'), at(a6, 0, 'Hello')],
    rec: 'jf(lkfH', best: '10w6b', whyLonger: 'Counting that many words by eye is not practical. A search or a find works the same in any text.', reason: 'f( lands next to the word, and fH finds the capital letter.',
    hints: ['Target 1 is just after the ( on line 2.', '`j`, `f(`, `l`.'] }),
  edit({ ...A, id: 'daily-a07', title: 'Rename', text: a7, allowed: OPS,
    target: ['name = "Grace Hopper"'],
    rec: 'fAct"Grace<Space>Hopper<Esc>', reason: 'ct" changes everything up to the closing quote.',
    hints: ['Replace the name inside the quotes.', '`fA`, then `ct"`.'] }),
  edit({ ...A, id: 'daily-a08', title: 'Fewer arguments', text: a8, allowed: OPS,
    target: ['def run(fast, quiet):', '    pass'],
    rec: 'f,wdtq', reason: 'dtq deletes "safe, " and stops right before "quiet".',
    hints: ['Remove "safe, ".', 'Go to "safe", then `dt` and the letter after it.'] }),
  edit({ ...A, id: 'daily-a09', title: 'Remove TODOs', text: a9, allowed: OPS,
    target: ['keep = True', 'done = True'],
    rec: 'ddjdd', reason: 'dd removes a whole line from anywhere on it.',
    hints: ['Delete both TODO lines.', '`dd`, then `j` and `dd`.'] }),
  edit({ ...A, id: 'daily-a10', title: 'Add a discount', text: a10, allowed: OPS,
    target: ['total = price * qty - discount + tax'],
    rec: 'f+i-<Space>discount<Space><Esc>', reason: 'f gets to the spot, i types before it.',
    hints: ['Type "- discount " before the +.', '`f+` then `i`.'] }),
  edit({ ...A, id: 'daily-a11', title: 'New color', text: a11, allowed: OPS,
    target: ['colors = ["red", "green", "blue", "pink"]'],
    rec: 'f]i,<Space>"pink"<Esc>', reason: 'f] puts you on the closing bracket; i types before it.',
    hints: ['Add a fourth color at the end of the list.', '`f]` then `i`.'] }),
  edit({ ...A, id: 'daily-a12', title: 'Clean comment', text: a12, allowed: OPS,
    target: ['return value'],
    rec: 'eeld$', reason: 'd$ removes the rest of the line in two keys.',
    hints: ['Remove the comment and the spaces before it.', 'Go to the space after "value", then `d$`.'] }),
  edit({ ...A, id: 'daily-a13', title: 'No else', text: a13, allowed: OPS,
    target: ['if (a > b) {', '  max = a;', '}'],
    rec: 'jjld$jdj', reason: 'd$ trims the end of a line, and dj deletes this line and the next.',
    hints: ['Keep only the first branch: "} else {" becomes "}".', 'On "} else {", press `l` then `d$`.'] }),
  edit({ ...A, id: 'daily-a14', title: 'Copy a line', text: a14, allowed: OPS,
    target: ['x = 1', 'y = 2', 'x = 1'],
    rec: 'yyjp', reason: 'yy copies the line, p puts it below the cursor.',
    hints: ['The first line appears again at the end.', '`yy`, then `j` and `p`.'] }),
  edit({ ...A, id: 'daily-a15', title: 'Reorder', text: a15, allowed: OPS,
    target: ['print("two")', 'print("three")', 'print("one")'],
    rec: 'ddjp', reason: 'dd cuts the line; p puts it back where you want.',
    hints: ['The first line moves to the end.', '`dd`, `j`, `p`.'] }),
];

export const DAILY_POOL: readonly Level[] = [...DAILY_BEGINNER, ...DAILY_ADVANCED];
