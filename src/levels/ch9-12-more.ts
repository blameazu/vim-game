import type { MoveLevel } from '../core/types';
import { FIND, LINE, L, at, cmd, keys, proven } from './helpers';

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
      L('w stops at every dot, slash and dash. W only stops at spaces.'),
      L('So W jumps over a whole path or link in one key. B does the same backward.'),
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
    intro: [L('E jumps to the end of a big word: the last letter before a space.'), L('Emails, file lists and version numbers are one big word each.')],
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
    intro: [L('Both kinds of word are useful.'), L('Use W, B and E to cross a long name, and w, b and e to step inside it.')],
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
    allowed: [...FIND, 'count', 'gg', 'G', '{', '}', '%', ...WORD],
    recommended: {
      keys: keys('jWWE4jEjWGWEW'),
      reason: L('E reaches the end of a path or link in one key, and W hops from word to comment.'),
      whyLonger: L('Counts like 9e and 7W are shorter, but counting big words by eye is hard.'),
    },
    best: proven('9e9E7W5Ew'),
    hints: [L('Target 1 is the end of api.example.com.'), L('`j`, then `WW`, then `E`.')],
  },
];
