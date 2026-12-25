import type { Level } from '../core/types';
import { parseKeys } from '../core/keys';
import { L, proven } from './helpers';

const BASIC = ['h', 'j', 'k', 'l'];
const WORDS = [...BASIC, 'w', 'b', 'e'];
const ALL = [...WORDS, '0', '$'];

/** The five prototype levels. Ids and versions stay fixed so old progress still counts. */
export const STAGE1_LEVELS: Level[] = [
  {
    kind: 'move',
    id: 'move-hjkl',
    version: 1,
    chapter: 1,
    title: { en: 'Four directions' },
    intro: [
      { en: 'To move the cursor, use `h` `j` `k` `l`. They do what the arrow keys do, but your fingers stay on the middle row of the keyboard.' },
      { en: 'They move the cursor one step: left, down, up, right.' },
      { en: 'Land on each target in order: 1, 2, 3.' },
    ],
    newCommands: [
      { keys: 'h', description: { en: 'left' } },
      { keys: 'j', description: { en: 'down' } },
      { keys: 'k', description: { en: 'up' } },
      { keys: 'l', description: { en: 'right' } },
    ],
    text: ['Vim moves with four keys.', 'h goes left, l goes right.', 'j goes down, k goes up.'],
    start: { line: 0, ch: 0 },
    goals: [
      { line: 0, ch: 4 },
      { line: 2, ch: 4 },
      { line: 1, ch: 2 },
    ],
    allowed: BASIC,
    recommended: {
      keys: parseKeys('lllljjkhh'),
      reason: { en: 'Go straight to each target. Never step past it and come back.' },
    },
    best: proven('lllljjhhk'),
    hints: [L('Go right first, until you are on target 1. Target 2 is straight below it, on the last line.'), L('Press `l` until you are on target 1, then `jj`.')],
  },
  {
    kind: 'move',
    id: 'move-w-b',
    version: 1,
    chapter: 2,
    title: { en: 'Jump by words' },
    intro: [
      { en: 'The place is a few words away? Moving one letter at a time is slow.' },
      { en: '`w` jumps forward to the start of the next word.' },
      { en: '`b` jumps back to the start of a word.' },
    ],
    newCommands: [
      { keys: 'w', description: { en: 'next word' } },
      { keys: 'b', description: { en: 'back one word' } },
    ],
    text: ['Press w to jump to the next word.', 'Press b to jump back one word.'],
    start: { line: 0, ch: 0 },
    goals: [
      { line: 0, ch: 11 },
      { line: 1, ch: 21 },
      { line: 1, ch: 11 },
    ],
    allowed: [...BASIC, 'w', 'b'],
    recommended: {
      keys: parseKeys('wwwjwwbb'),
      reason: { en: 'Each word is one key with w or b, no matter how long the word is.' },
    },
    best: proven('wwwjwwbb'),
    hints: [L('Every target is the start of a word, so go word by word, not letter by letter.'), L('Press `w` three times.')],
  },
  {
    kind: 'move',
    id: 'move-e',
    version: 1,
    chapter: 2,
    title: { en: 'Word ends' },
    intro: [
      { en: 'Sometimes you need the last letter of a word, and `w` goes past it.' },
      { en: '`e` jumps to the end of the word.' },
      { en: 'Press it again to reach the end of the next word.' },
    ],
    newCommands: [{ keys: 'e', description: { en: 'end of word' } }],
    text: ['Jump to the end of every word.', 'It helps when fixing typos.'],
    start: { line: 0, ch: 0 },
    goals: [
      { line: 0, ch: 10 },
      { line: 0, ch: 23 },
      { line: 1, ch: 25 },
    ],
    allowed: WORDS,
    recommended: {
      keys: parseKeys('eeeeeeje'),
      reason: { en: 'Every target is the end of a word, so e reaches each one in a single jump.' },
    },
    best: proven('wleeeeje'),
    hints: [L('Every target is the last letter of a word. Which key stops there?'), L('Press `e` until you land on it.')],
  },
  {
    kind: 'move',
    id: 'move-0-dollar',
    version: 1,
    chapter: 2,
    title: { en: 'Line edges' },
    intro: [
      { en: 'A long line, and you do not want to walk to its end? `$` jumps there in one key. `0` (zero) jumps to the start.' },
      { en: 'After `$`, `j` and `k` keep you at the end of each line.' },
    ],
    newCommands: [
      { keys: '0', description: { en: 'start of line' } },
      { keys: '$', description: { en: 'end of line' } },
    ],
    text: ['Short line.', 'This line is a lot longer than that one.', 'Go back to the start with zero.'],
    start: { line: 0, ch: 0 },
    goals: [
      { line: 0, ch: 10 },
      { line: 1, ch: 39 },
      { line: 1, ch: 0 },
      { line: 2, ch: 30 },
    ],
    allowed: ALL,
    recommended: {
      keys: parseKeys('$j0j$'),
      reason: { en: 'Line ends are one key away with $ and 0, however long the line is.' },
    },
    best: proven('$j0j$'),
    hints: [L('Every target is at one end of a line. You do not have to walk there.'), L('Press `$`.')],
  },
  {
    kind: 'move',
    id: 'move-mix',
    version: 1,
    chapter: 2,
    title: { en: 'Put it together' },
    intro: [
      { en: 'Use everything you learned.' },
      { en: 'Tip: sometimes it is faster to jump to the end of a line and come back.' },
    ],
    newCommands: [],
    text: [
      'Good Vim users plan each move.',
      'They jump by words, not letters.',
      'They go to the end with $ and back with 0.',
      'Now you can do it too!',
    ],
    start: { line: 0, ch: 0 },
    goals: [
      { line: 1, ch: 20 },
      { line: 2, ch: 41 },
      { line: 3, ch: 0 },
      { line: 3, ch: 18 },
    ],
    allowed: ALL,
    recommended: {
      keys: parseKeys('j$bbj$w$b'),
      reason: {
        en: 'Targets near the end of a line are closer from $. And w at the end of a line goes on to the next line.',
      },
    },
    best: proven('j$bbj$w$b'),
    hints: [L('Target 1 is near the end of line 2: go to the end of that line first, then come back.'), L('`j`, then `$`, then `bb`.')],
  },
];
