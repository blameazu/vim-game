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
      { en: 'To move the cursor, use `h` `j` `k` `l`: left, down, up, right.' },
      { en: 'They do what the arrow keys do, but your hand stays on the middle row.' },
      { en: 'Land on 1, 2 and 3, in that order.' },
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
      reason: { en: 'Go straight to each one. Walking past it and back costs keys.' },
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
      { en: 'One letter at a time is slow when the place is a few words away. `w` jumps to the start of the next word.' },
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
      reason: { en: 'A long word costs one key too, with w or b.' },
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
      { en: 'When you need the last letter of a word, `w` goes past it.' },
      { en: '`e` stops right there. Press it again for the end of the next word.' },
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
      reason: { en: 'Every target is the end of a word: one e each.' },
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
      { en: 'When a line is long, do not walk along it. `$` goes to its end and `0` (zero) to its start.' },
      { en: 'After `$`, `j` and `k` stay at the line ends.' },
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
      reason: { en: 'Holding down l gets you to the end too, only slowly.' },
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
