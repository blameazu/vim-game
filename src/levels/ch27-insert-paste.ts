import type { EditLevel } from '../core/types';
import { FIND, L, at, cmd, keys, known } from './helpers';

// ---------- Chapter 27: pasting while you type ----------

const order = ['Order: TX-48213-B', 'Date: May 4', 'Status:'];
const urls = ['web:   "https://shop.test"', 'login: "http://localhost"', 'mail:  "http://old.test"', 'files: "http://10.0.0.7"'];
const sums = ['show(price * count)', 'show(total + tax)'];
const save = ['def save(order):', '    # TODO tset this leter', '    store(order)'];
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
      L('You are typing, and the next word is one you copied? No need for Esc and `p`: hold Ctrl and press `r`, let go, then press `0`.'),
      L('Vim writes these two keys as `<C-r>0`. `0` is the register with your last copy.'),
      L('In Normal mode, `<C-r>` is still redo.'),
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
      L('After you paste over a selection, the next `p` pastes the text you replaced. `<C-r>0` always gives you the copy.'),
      L('And because you typed it as part of a change, `.` repeats the whole thing.'),
    ],
    newCommands: [],
    text: urls,
    start: at(urls, 0, 'shop'),
    target: ['web:   "https://shop.test"', 'login: "https://shop.test"', 'mail:  "https://shop.test"', 'files: "https://shop.test"'],
    allowed: [...FIND, ...EDITS, '<C-r>0'],
    recommended: { keys: keys('yi"jci"<C-r>0<Esc>j.j.'), reason: L('One change that empties the quotes and fills them with the copy. Then . does it again on every line.') },
    best: known('yi"jci"<C-r>0<Esc>j.j.'),
    hints: [L('Copy the address with `yi"`: `i"` is the text inside the quotes. On the next line, empty the quotes and paste while you are still typing.'), L('`yi"`, `j`, `ci"`, `<C-r>0`, Esc. Then `j.` twice.')],
  },
  {
    kind: 'edit',
    id: 'insert-wrap',
    version: 1,
    chapter: 27,
    title: L('Put something around it'),
    intro: [
      L('To put something around a piece of text, take the text out, type the new part, and paste it back in the middle: `<C-r>"` pastes what you deleted or changed last. You do not type it again.'),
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
    hints: [L('Take the sum out of the brackets, type the new part, and put the sum back in the middle.'), L('`ci(`, type `round(`, press `<C-r>"`, type `)`, Esc. The same on the next line.')],
  },
  {
    kind: 'edit',
    id: 'insert-restart',
    version: 1,
    chapter: 27,
    title: L('Start the line again'),
    intro: [
      L('You are typing, and the line goes wrong. `<C-u>` in Insert mode deletes what you typed on this line, and you just go on typing.'),
      L('If you have not typed anything yet, it deletes everything to the left of the cursor but keeps the indent. In Normal mode, `<C-u>` still moves half a screen.'),
      L('The second line should say: check(order)'),
    ],
    newCommands: [cmd('i<C-u>', 'while typing: delete what is to the left on this line')],
    text: save,
    start: at(save, 1, 'leter', 0, 4),
    target: ['def save(order):', '    check(order)', '    store(order)'],
    // Without cc, S and C, which do the same from Normal mode.
    allowed: [...FIND, 'i', 'a', 'A', 'x', 'u', 'c', 'd', 'iw', 'aw', 'i(', 'i<C-u>'],
    recommended: { keys: keys('A<C-u>check(order)<Esc>'), reason: L('No Esc, and no Backspace held down. From Normal mode, cc does the same to a whole line.') },
    best: known('A<C-u>check(order)<Esc>'),
    hints: [L('Go to the end of the line to type. From there, one key takes everything on the left away.'), L('`A`, `<C-u>`, type `check(order)`, Esc.')],
  },
  {
    kind: 'edit',
    id: 'insert-challenge',
    version: 2,
    chapter: 27,
    title: L('Challenge: a page from a draft'),
    intro: [L('No new commands. The heading gets the title of the page, the text says it too, with a period at the end, and "Read more" goes inside a `b` tag.')],
    newCommands: [],
    text: post,
    start: at(post, 0, 'bread'),
    target: ['<title>Baking bread</title>', '<h1>Baking bread</h1>', '<p>Baking bread.</p>', '<div><b>Read more</b></div>'],
    allowed: [...FIND, ...EDITS, 'it', 'at', '<C-r>0', '<C-r>"', 'i<C-u>'],
    recommended: {
      keys: keys('yitjvitpjcit<C-r>0.<Esc>jcit<b><C-r>"</b><Esc>'),
      reason: L('vitp swaps the heading, Ctrl-r 0 still has the title after that, and Ctrl-r " has what the last change took out.'),
    },
    best: known('yitjvitpjcit<C-r>0.<Esc>jcit<b><C-r>"</b><Esc>'),
    hints: [L('You need the title twice, so copy it before anything else.'), L('Start with `yit`. Later `<C-r>0` still has the title, and `<C-r>"` has the text that `cit` just took out.')],
  },
];
