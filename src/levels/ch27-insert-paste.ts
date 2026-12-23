import type { EditLevel } from '../core/types';
import { FIND, L, at, cmd, keys, known } from './helpers';

// ---------- Chapter 27: pasting while you type ----------

const order = ['Order: TX-48213-B', 'Date: May 4', 'Status:'];
const urls = ['web:   "https://shop.test"', 'login: "http://localhost"', 'mail:  "http://old.test"', 'files: "http://10.0.0.7"'];
const sums = ['show(price * count)', 'show(total + tax)'];
const post = ['<title>Baking bread</title>', '<h1>Untitled</h1>', '<p>Text</p>', '<div>Read more</div>'];

const EDITS = ['i', 'a', 'A', 'x', 'u', 'c', 'd', '.', 'iw', 'aw', 'i"', 'i(', 'y', 'p', 'P', 'v'];

export const CH27: EditLevel[] = [
  {
    kind: 'edit',
    id: 'insert-paste',
    version: 1,
    chapter: 27,
    title: L('Paste in the middle of a sentence'),
    intro: [
      L('You are typing, and the next word is one you copied. You do not have to leave Insert mode: hold Ctrl, press `r`, let go, then press `0`.'),
      L('`0` is the register that holds your last copy. Vim writes these two keys as `<C-r>0`.'),
      L('In Normal mode `<C-r>` is still redo. Only while you type does it paste.'),
    ],
    newCommands: [cmd('<C-r>0', 'while typing: paste the last copied text')],
    text: order,
    start: at(order, 0, 'TX'),
    target: ['Order: TX-48213-B', 'Date: May 4', 'Status: order TX-48213-B is late'],
    allowed: [...FIND, ...EDITS, '<C-r>0'],
    recommended: { keys: keys('y$jjA<Space>order<Space><C-r>0<Space>is<Space>late<Esc>'), reason: L('The copy goes in while you type, so the sentence is written in one go.') },
    best: known('y$jjA<Space>order<Space><C-r>0<Space>is<Space>late<Esc>'),
    hints: [L('Copy the order number first, then type the sentence.'), L('`y$`, `jj`, `A`, type a space, order and a space. Then `<C-r>0` and the rest of the sentence.')],
  },
  {
    kind: 'edit',
    id: 'insert-repeat',
    version: 1,
    chapter: 27,
    title: L('One copy, many places'),
    intro: [
      L('Pasting over a selection swaps the texts, so the next `p` pastes the wrong one. `<C-r>0` always gives you the copy.'),
      L('And because you typed it as part of a change, `.` repeats the whole thing.'),
    ],
    newCommands: [],
    text: urls,
    start: at(urls, 0, 'shop'),
    target: ['web:   "https://shop.test"', 'login: "https://shop.test"', 'mail:  "https://shop.test"', 'files: "https://shop.test"'],
    allowed: [...FIND, ...EDITS, '<C-r>0'],
    recommended: { keys: keys('yi"jci"<C-r>0<Esc>j.j.'), reason: L('One change that empties the quotes and fills them with the copy. Then . does it again on every line.') },
    best: known('yi"jci"<C-r>0<Esc>j.j.'),
    hints: [L('Every address should be the one in the first line.'), L('`yi"`, `j`, `ci"`, `<C-r>0`, Esc. Then `j.` twice.')],
  },
  {
    kind: 'edit',
    id: 'insert-wrap',
    version: 1,
    chapter: 27,
    title: L('Put something around it'),
    intro: [
      L('`<C-r>"` pastes what you deleted or changed last. So you can change some text, type around it, and put it back in the middle.'),
      L('`ci(` takes the text out of the brackets. Type `round(`, then `<C-r>"`, then `)`.'),
    ],
    newCommands: [cmd('<C-r>"', 'while typing: paste the text you just deleted or changed')],
    text: sums,
    start: at(sums, 0, 'count'),
    target: ['show(round(price * count))', 'show(round(total + tax))'],
    // Without A, p and `.`: they are shorter here, and `.` would type the first sum again.
    allowed: [...FIND, 'i', 'a', 'x', 'u', 'c', 'd', 'iw', 'aw', 'i"', 'i(', '<C-r>"'],
    recommended: { keys: keys('ci(round(<C-r>")<Esc>jci(round(<C-r>")<Esc>'), reason: L('You never look for the start or the end: ci( takes the text from anywhere inside, and Ctrl-r puts it back.') },
    best: known('ci(round(<C-r>")<Esc>jci(round(<C-r>")<Esc>'),
    hints: [L('Both sums go inside round( ).'), L('`ci(`, type `round(`, press `<C-r>"`, type `)`, Esc. The same on the next line.')],
  },
  {
    kind: 'edit',
    id: 'insert-challenge',
    version: 1,
    chapter: 27,
    title: L('Challenge: a page from a draft'),
    intro: [L('No new commands. The heading gets the title of the page, the first sentence names it too, and "Read more" goes inside a `b` tag.')],
    newCommands: [],
    text: post,
    start: at(post, 0, 'bread'),
    target: ['<title>Baking bread</title>', '<h1>Baking bread</h1>', '<p>Today: Baking bread.</p>', '<div><b>Read more</b></div>'],
    allowed: [...FIND, ...EDITS, 'it', 'at', '<C-r>0', '<C-r>"'],
    recommended: {
      keys: keys('yitjvitpjcitToday:<Space><C-r>0.<Esc>jcit<b><C-r>"</b><Esc>'),
      reason: L('vitp swaps the heading, Ctrl-r 0 still has the title after that, and Ctrl-r " has what the last change took out.'),
    },
    best: known('yitjvitpjcitToday:<Space><C-r>0.<Esc>jcit<b><C-r>"</b><Esc>'),
    hints: [L('Copy the title once with `yit`. For the heading, `vit` and `p` are enough. The other two lines need `cit`.'), L('`<C-r>0` for the copied title, `<C-r>"` for the text that `cit` just took out.')],
  },
];
