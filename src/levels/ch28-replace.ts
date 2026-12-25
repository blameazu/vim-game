import type { EditLevel } from '../core/types';
import { FIND, L, at, cmd, keys, known } from './helpers';

// ---------- Chapter 28: replacing only what you mean ----------
// No level that allows the c flag may allow `a` or `y` in Normal mode (see afterConfirm in core/commands.ts).

const ASK = ':%s///c';
const EDITS = ['i', 'x', 'u', 'c', 'd', 'iw', 'aw', ':s', ':%s'];

const trip = ['The plan: see every planet.', 'A plan needs a map, and a map needs a plan.', 'No planet is too far.', 'Write the plan down.'];
const map = ['My Old Town Guide', '', '1. Old Street', '2. Old Market', '3. Old Mill', '4. Old Harbor, by the Old Bridge'];
const shops = ['Shops', 'North,12,open,yes', 'South,7,closed,no', 'East,31,open,yes', '', 'Ask Ann, Bo, or Kim.'];
const code = ['import time', 'import json', 'import csv', 'import sys', 'import os', '', 'load()', 'check()', 'save()'];
const guests = ['Guests', 'Zoe, soup', 'Kim, fish', 'Bo, soup', 'Tom, soup', 'Ann, fish', '', 'Note: fresh fish. Buy fish.'];

export const CH28: EditLevel[] = [
  {
    kind: 'edit',
    id: 'replace-ask',
    version: 1,
    chapter: 28,
    title: L('Ask me first'),
    intro: [
      L('Only some of the matches should change? `:%s/plan/trip/g` would also turn "planet" into "tripet". Add a `c`, for confirm: `:%s/plan/trip/gc`.'),
      L('Now Vim stops at every match and asks. Press `y` for yes, replace it, or `n` for no, leave it.'),
    ],
    newCommands: [cmd(ASK, 'replace, but ask at every match: :%s/old/new/gc then y or n')],
    text: trip,
    start: at(trip, 0, 'plan'),
    target: ['The trip: see every planet.', 'A trip needs a map, and a map needs a trip.', 'No planet is too far.', 'Write the trip down.'],
    allowed: [...FIND, ...EDITS, ASK],
    recommended: {
      keys: keys(':%s/plan/trip/gc<CR>ynyyny'),
      reason: L('One command finds every match, and one key decides about each of them.'),
      whyLonger: L('`\\>` in the search means the end of a word, so it skips planet by itself. With c you do not have to think of such a rule first.'),
    },
    best: known(':%s/plan\\>/trip/g<CR>'),
    hints: [L('Replacing everything would change planet too. Let Vim ask at every match, and say no to the planets.'), L('`:%s/plan/trip/gc`, Enter, then `y` or `n` for the marked match.')],
  },
  {
    kind: 'edit',
    id: 'select-replace',
    version: 1,
    chapter: 28,
    title: L('Only in these lines'),
    intro: [
      L('Only a few lines should change? `:%s` would change them all. Select the lines with `V`, then press `:`. Vim writes `\'<,\'>` for you: from the first selected line to the last.'),
      L('Type `s/,/;/g` after it. Only the selected lines change.'),
    ],
    newCommands: [cmd(":'<,'>s", "replace in the selected lines: select, then :s/old/new/g")],
    text: shops,
    start: { line: 1, ch: 0 },
    target: ['Shops', 'North;12;open;yes', 'South;7;closed;no', 'East;31;open;yes', '', 'Ask Ann, Bo, or Kim.'],
    allowed: [...FIND, ...EDITS, 'count', 'v', 'V', ":'<,'>s"],
    recommended: { keys: keys('Vjj:s/,/;/g<CR>'), reason: L('You see which lines are meant before anything changes, and the last line keeps its commas.') },
    best: known('Vjj:s/,/;/g<CR>'),
    hints: [L('Select the three shops first: `V` selects whole lines. Then the replacement stays inside the selection.'), L('`Vjj`, `:`, then `s/,/;/g` and Enter.')],
  },
  {
    kind: 'edit',
    id: 'replace-rest',
    version: 1,
    chapter: 28,
    title: L('All the others'),
    intro: [
      L('When Vim asks about a match, there are more answers. `a` means all: replace this match and all the rest without asking again.'),
      L('`q` quits and leaves the rest alone, and `l` replaces this last one and then quits.'),
    ],
    newCommands: [],
    text: map,
    start: at(map, 0, 'Old'),
    target: ['My Old Town Guide', '', '1. New Street', '2. New Market', '3. New Mill', '4. New Harbor, by the New Bridge'],
    allowed: [...FIND, ...EDITS, ASK],
    recommended: { keys: keys(':%s/Old/New/gc<CR>na'), reason: L('n skips the title. Everything after it changes, so a does the rest in one key.') },
    best: known(':%s/Old/New/gc<CR>na'),
    hints: [L('Say no to the title, the first match. After that, everything changes, so you need only one more answer.'), L('`:%s/Old/New/gc`, Enter, `n`, then `a`.')],
  },
  {
    kind: 'edit',
    id: 'select-sort',
    version: 1,
    chapter: 28,
    title: L('Sort just this part'),
    intro: [L('Only a part of the file has to be sorted? `:sort` alone sorts all of it. Select the lines with `V` first, and it sorts only those.')],
    newCommands: [cmd(":'<,'>sort", 'sort the selected lines: select, then :sort')],
    text: code,
    start: { line: 0, ch: 0 },
    target: ['import csv', 'import json', 'import os', 'import sys', 'import time', '', 'load()', 'check()', 'save()'],
    allowed: [...FIND, ...EDITS, 'count', 'dd', 'p', 'P', 'v', 'V', 'ip', ":'<,'>s", ":'<,'>sort"],
    recommended: { keys: keys('V4j:sort<CR>'), reason: L('The imports are sorted and the steps below keep their order.') },
    best: known('V4j:sort<CR>'),
    hints: [L('Select only the imports. The sort command then leaves the other lines alone.'), L('`V4j`, `:`, then `sort` and Enter.')],
  },
  {
    kind: 'edit',
    id: 'replace-challenge',
    version: 2,
    chapter: 28,
    title: L('Challenge: the guest list'),
    intro: [L('No new commands. Sort the five guests. Then the guests who ordered fish get rice, and rice is what to buy. The words fresh fish stay.')],
    newCommands: [],
    text: guests,
    start: { line: 1, ch: 0 },
    target: ['Guests', 'Ann, rice', 'Bo, soup', 'Kim, rice', 'Tom, soup', 'Zoe, soup', '', 'Note: fresh fish. Buy rice.'],
    allowed: [...FIND, ...EDITS, 'count', 'dd', 'p', 'P', 'v', 'V', ASK, ":'<,'>s", ":'<,'>sort"],
    recommended: {
      keys: keys('V4j:sort<CR>:%s/fish/rice/gc<CR>yyny'),
      reason: L('A selection for what belongs together, and c for what needs a decision each time.'),
    },
    best: known('V4j:sort<CR>:%s/fish/rice/gc<CR>yyny'),
    hints: [L('Sort first. Then ask yourself which fish has to stay.'), L('Start with `V4j` and `:sort`. For the fish, a `c` at the end makes Vim ask at every match.')],
  },
];
