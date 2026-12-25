import type { EditLevel } from '../core/types';
import { ALL, EDIT, OBJECTS, OPS, L, at, cmd, keys, known } from './helpers';

// ---------- Chapter 5: a A o O r dd ----------

const a1 = ['let tota = 10', 'let name = "Vim"'];
const o1 = ['Shopping list:', 'milk', 'bread'];
const r1 = ['The quick brovn fox jumqs.'];
const d1 = ['# TODO list', '- write tests', '- DELETE ME', '- fix bug', '- DELETE ME too', '- ship it'];
const u5 = ['For the pizza:', 'flour', 'tomatoes'];
const x5 = ['def greet(nme):', '    print("Hello, " + name)', '    print("debug")', '    return nme'];

export const CH5: EditLevel[] = [
  {
    kind: 'edit',
    id: 'append-a',
    version: 1,
    chapter: 5,
    title: L('Add after'),
    intro: [
      L('When the end of a word is missing, go to its last letter and press `a`. You type after it.'),
      L('To type at the end of the line, press `A` from anywhere on it.'),
    ],
    newCommands: [cmd('a', 'insert after the cursor'), cmd('A', 'insert at the end of the line')],
    text: a1,
    start: { line: 0, ch: 0 },
    target: ['let total = 10;', 'let name = "Vim";'],
    allowed: EDIT.filter((c) => !['o', 'O', 'r', 'dd'].includes(c)),
    recommended: {
      keys: keys('eeal<Esc>A;<Esc>jA;<Esc>'),
      reason: L('At the end of a line, i cannot type after the last letter. With A you do not have to walk there.'),
    },
    best: known('eeal<Esc>A;<Esc>jA;<Esc>'),
    hints: [L('The word "tota" is missing its last letter. Both lines need a ; at the end.'), L('`ee` to the end of "tota", then `al` Esc. Then `A;` Esc.')],
  },
  {
    kind: 'edit',
    id: 'open-o',
    version: 1,
    chapter: 5,
    title: L('New lines'),
    intro: [
      L('To add a line, press `o`. It opens one below, and you start typing.'),
      L('`O` opens one above.'),
    ],
    newCommands: [cmd('o', 'new line below'), cmd('O', 'new line above')],
    text: o1,
    start: { line: 1, ch: 0 },
    target: ['Shopping list:', 'eggs', 'milk', 'bread', 'apples'],
    allowed: EDIT.filter((c) => !['r', 'dd'].includes(c)),
    recommended: { keys: keys('Oeggs<Esc>Goapples<Esc>'), reason: L('You do not have to go to the line end and press Enter. For the last line, G takes you there.') },
    best: known('Oeggs<Esc>Goapples<Esc>'),
    hints: [L('"eggs" needs a new line above "milk", "apples" a new line below "bread". One key makes the line and lets you type.'), L('`O`, type `eggs`, Esc. Then `G` and `o`.')],
  },
  {
    kind: 'edit',
    id: 'replace-r',
    version: 1,
    chapter: 5,
    title: L('Swap one letter'),
    intro: [
      L('Press `r` and then the right letter when only one is wrong.'),
      L('You stay in Normal mode, so there is no Esc.'),
    ],
    newCommands: [cmd('r', 'replace one letter')],
    text: r1,
    start: { line: 0, ch: 0 },
    target: ['The quick brown fox jumps.'],
    allowed: EDIT.filter((c) => c !== 'dd'),
    recommended: { keys: keys('fvrwfqrp'), reason: L('f to the typo, r to fix it: four keys each.') },
    best: known('fvrwfqrp'),
    hints: [L('Two letters are wrong: v and q. Jump to each one and put the right letter in its place.'), L('`fv` then `rw`.')],
  },
  {
    kind: 'edit',
    id: 'delete-dd',
    version: 1,
    chapter: 5,
    title: L('Delete a line'),
    intro: [L('When a whole line has to go, press `dd` anywhere on it.')],
    newCommands: [cmd('dd', 'delete the line')],
    text: d1,
    start: { line: 0, ch: 0 },
    target: ['# TODO list', '- write tests', '- fix bug', '- ship it'],
    allowed: EDIT,
    recommended: { keys: keys('jjddjdd'), reason: L('x would need one key for every letter on the line. dd needs two.') },
    best: known('jjddjdd'),
    hints: [L('Go to a DELETE line and delete all of it. It does not matter where in the line the cursor is.'), L('`jj` then `dd`.')],
  },
  {
    kind: 'edit',
    id: 'edit-redo',
    version: 1,
    chapter: 5,
    title: L('One undo too many'),
    intro: [
      L('You pressed `u` two times too many, and the two lines you just typed are gone.'),
      L('Hold Ctrl and press `r`: each press redoes one change. Vim writes this key as `<C-r>`, and it counts as one.'),
      L('Ctrl keys go to Vim only while the cursor is in the editor. Elsewhere on the page, the browser gets them.'),
    ],
    newCommands: [cmd('<C-r>', 'redo: bring back an undone change')],
    text: u5,
    start: { line: 0, ch: 0 },
    target: [...u5, 'cheese', 'olive oil'],
    history: { undo: [], redo: [[...u5, 'cheese'], [...u5, 'cheese', 'olive oil']] },
    allowed: [...EDIT, '<C-r>'],
    recommended: { keys: keys('<C-r><C-r>'), reason: L('No typing it all again. If u went too far, Ctrl-r gets it back.') },
    best: known('<C-r><C-r>'),
    hints: [L('You do not have to type the two lines again. Vim still has them.'), L('`<C-r>` twice: hold Ctrl and press `r` two times.')],
  },
  {
    kind: 'edit',
    id: 'edit-challenge',
    version: 1,
    chapter: 5,
    title: L('Fix the function'),
    intro: [L('Challenge: fix the name typo in two places and delete the debug line.')],
    newCommands: [],
    text: x5,
    start: { line: 0, ch: 0 },
    target: ['def greet(name):', '    print("Hello, " + name)', '    return name'],
    allowed: EDIT,
    recommended: {
      keys: keys('fmia<Esc>jjdd$hia<Esc>'),
      reason: L('f and $ get you to each typo fast. i adds the missing letter. dd removes the line.'),
    },
    best: known('fmia<Esc>jjdd$hia<Esc>'),
    hints: [L('"nme" should be "name" in two places. The line with "debug" must go.'), L('`fm` then `ia` Esc. Then `jj` and `dd`.')],
  },
];

// ---------- Chapter 6: d c y p with motions ----------

const dm = ['This sentence has some very extra words in it.', 'Delete the rest: junk junk'];
const cw = ['let colour = "red";'];
const yp = ['const a = 1;'];
const ct = ['message = "Good morning, Alice!"'];
const x6 = ['function area(w, h) {', '  const result = w * h * 2;', '  console.log("debug", result);', '  return result;', '}'];

export const CH6: EditLevel[] = [
  {
    kind: 'edit',
    id: 'op-delete',
    version: 1,
    chapter: 6,
    title: L('Delete with a motion'),
    intro: [
      L('`x` takes only one letter. To delete more, use the verb `d` with a motion: Vim deletes everything the cursor would pass.'),
      L('`dw` deletes a word, `d2w` two words, `d$` the rest of the line.'),
    ],
    newCommands: [cmd('d', 'delete + motion (dw, d$, dt,)')],
    text: dm,
    start: { line: 0, ch: 0 },
    target: ['This sentence has some words in it.', 'Delete the rest:'],
    allowed: [...EDIT, 'd'],
    recommended: { keys: keys('fvd2wjF:ld$'), reason: L('Two words with d2w, the rest of the line with d$. x would need a key for every letter.') },
    best: known('fvd2wjF:ld$'),
    hints: [L('Go to the v of "very". Then delete two words with one command. On line 2, delete from after the colon to the end.'), L('`fv` then `d2w`.')],
  },
  {
    kind: 'edit',
    id: 'op-change',
    version: 1,
    chapter: 6,
    title: L('Change with a motion'),
    intro: [
      L('To put another word in place of this one, use `c`. It deletes like `d`, then starts Insert mode.'),
      L('`cw` changes from the cursor to the end of the word.'),
    ],
    newCommands: [cmd('c', 'change + motion (cw, c$, ct")')],
    text: cw,
    start: { line: 0, ch: 0 },
    target: ['let color = "blue";'],
    allowed: [...EDIT, 'd', 'c'],
    recommended: { keys: keys('wcwcolor<Esc>frcwblue<Esc>'), reason: L('dw and i would also delete the space after the word. cw leaves it.') },
    best: known('wcwcolor<Esc>frcwblue<Esc>'),
    hints: [L('Go to the first letter of "colour" and change the word. Then do the same with "red".'), L('`w`, then `cw`, type `color`, Esc.')],
  },
  {
    kind: 'edit',
    id: 'op-yank',
    version: 1,
    chapter: 6,
    title: L('Copy and paste'),
    intro: [
      L('Need another line that is almost the same? Do not type it again: `yy` copies the line. `y` and a motion copies only that part (Vim says yank).'),
      L('`p` pastes after the cursor, or below it for whole lines. `P` pastes before.'),
    ],
    newCommands: [cmd('y', 'copy + motion'), cmd('yy', 'copy the line'), cmd('p', 'paste after / below'), cmd('P', 'paste before / above')],
    text: yp,
    start: { line: 0, ch: 0 },
    target: ['const a = 1;', 'const b = 1;'],
    allowed: OPS,
    recommended: { keys: keys('yypwrb'), reason: L('Paste the copy, then change one letter.') },
    best: known('yypwrb'),
    hints: [L('The new line is almost the same as the first one. Copy the line, then change one letter.'), L('`yy` then `p`.')],
  },
  {
    kind: 'edit',
    id: 'op-till',
    version: 1,
    chapter: 6,
    title: L('Change up to here'),
    intro: [L('Verbs work with `f` and `t` too.'), L('`ct,` changes everything up to the comma, and leaves the comma.')],
    newCommands: [],
    text: ct,
    start: { line: 0, ch: 0 },
    target: ['message = "Hi, Alice!"'],
    allowed: OPS,
    recommended: { keys: keys('fGct,Hi<Esc>'), reason: L('t picks the exact end of the change, so nothing extra is deleted.') },
    best: known('fGct,Hi<Esc>'),
    hints: [L('Go to the G. The change goes up to the comma, but the comma itself stays.'), L('`fG` then `ct,`.')],
  },
  {
    kind: 'edit',
    id: 'op-challenge',
    version: 1,
    chapter: 6,
    title: L('Clean up'),
    intro: [L('Challenge: make the function return w * h, and remove the extra lines.')],
    newCommands: [],
    text: x6,
    start: { line: 0, ch: 0 },
    target: ['function area(w, h) {', '  return w * h;', '}'],
    allowed: OPS,
    recommended: { keys: keys('jwcf=return<Esc>f*;hdt;j2dd'), reason: L('c with f, then d with t: each change is one verb and one motion.') },
    best: known('jwcf=return<Esc>f*;hdt;j2dd'),
    hints: [L('Line 2 becomes "return w * h;". The next two lines go away.'), L('On "const", press `cf=` and type `return`.')],
  },
];

// ---------- Chapter 7: text objects ----------

const iw = ['The cat sat on the big red mat.'];
const iq = ['greet("Hello there")', 'name = "Bob"'];
const ip1 = ['result = add(1, 2)', 'show(result + 100)'];
const pp = ['function a() {', '  return 1;', '}', '', 'function old() {', '  return 0;', '}', '', 'function b() {', '  return 2;', '}'];
const x7 = ['config = {', '    "name": "demo",', '    "port": 8080,', '}', '', 'start(config, debug(true))'];

export const CH7: EditLevel[] = [
  {
    kind: 'edit',
    id: 'obj-word',
    version: 1,
    chapter: 7,
    title: L('Inside a word'),
    intro: [
      L('When the cursor is in the middle of a word, `cw` changes only the rest of it.'),
      L('After `d`, `c` or `y` you can also name a piece of text, a text object. `iw` is the whole word, `aw` the word and a space: `ciw` replaces it, `daw` removes it.'),
    ],
    newCommands: [cmd('iw', 'inner word (ciw, diw)'), cmd('aw', 'a word with its space (daw)')],
    text: iw,
    start: at(iw, 0, 'a'),
    target: ['The dog sat on the red mat.'],
    allowed: [...OPS, 'iw', 'aw'],
    recommended: { keys: keys('ciwdog<Esc>fbdaw'), reason: L('No need for b to get to the start of the word.') },
    best: known('ciwdog<Esc>fbdaw'),
    hints: [L('You can change "cat" from the middle of the word. "big " has to go together with its space.'), L('`ciw`, type `dog`, Esc. Then `fb` and `daw`.')],
  },
  {
    kind: 'edit',
    id: 'obj-quote',
    version: 1,
    chapter: 7,
    title: L('Inside quotes'),
    intro: [
      L('To change the text between quotes, press `ci"`. It empties them, and you type.'),
      L('`i"` is all the text inside, from anywhere in it.'),
    ],
    newCommands: [cmd('i"', 'inside quotes (ci", di")')],
    text: iq,
    start: at(iq, 0, 'l'),
    target: ['greet("Good night")', 'name = "Alice"'],
    allowed: [...OPS, 'iw', 'aw', 'i"'],
    recommended: { keys: keys('ci"Good<Space>night<Esc>jci"Alice<Esc>'), reason: L('cw would take it word by word, and only from the cursor on.') },
    best: known('ci"Good<Space>night<Esc>jci"Alice<Esc>'),
    hints: [L('The cursor is already between the quotes. Change all the text inside them at once.'), L('`ci"`, type the new text, Esc.')],
  },
  {
    kind: 'edit',
    id: 'obj-paren',
    version: 1,
    chapter: 7,
    title: L('Inside brackets'),
    intro: [L('To give a function new arguments, press `ci(`. `i(` is everything inside the ( ) around the cursor.')],
    newCommands: [cmd('i(', 'inside brackets (ci(, di(); ib works too')],
    text: ip1,
    start: at(ip1, 0, '1'),
    target: ['result = add(x, y)', 'show(result)'],
    allowed: [...OPS, 'iw', 'aw', 'i"', 'i('],
    recommended: {
      keys: keys('ci(x,<Space>y<Esc>jFtldt)'),
      reason: L('No changing them one by one. dt) then takes out the " + 100".'),
      whyLonger: L('dTt deletes backward to the t, then x removes the last digit. It is shorter, but deleting backward is harder to plan.'),
    },
    best: known('ci(x,<Space>y<Esc>jdTtx'),
    hints: [L('Replace the arguments of add. Then remove " + 100".'), L('`ci(`, type `x, y`, Esc.')],
  },
  {
    kind: 'edit',
    id: 'obj-paragraph',
    version: 1,
    chapter: 7,
    title: L('A whole paragraph'),
    intro: [
      L('This function can go, and you are in the middle of it. `dip` deletes it all.'),
      L('`ip` is the paragraph around the cursor, up to the empty lines.'),
    ],
    newCommands: [cmd('ip', 'inner paragraph (dip, yip)')],
    text: pp,
    start: at(pp, 5, 'r'),
    target: ['function a() {', '  return 1;', '}', '', 'function b() {', '  return 2;', '}'],
    // No counts and no moves by paragraph: `d3k` and `d{` would do it without the text object.
    allowed: [...OPS.filter((c) => !['count', '{', '}'].includes(c)), 'iw', 'aw', 'i"', 'i(', 'ip'],
    recommended: { keys: keys('dipdd'), reason: L('With dd you would go to its first line and count. The empty line left behind is the only thing dd is for here.') },
    best: known('dipdd'),
    hints: [L('You are inside the old function: delete the whole paragraph from here. One empty line too many is left after that.'), L('`dip`, then `dd`.')],
  },
  {
    kind: 'edit',
    id: 'obj-challenge',
    version: 1,
    chapter: 7,
    title: L('Config change'),
    intro: [L('Challenge: rename the app, change the port and turn debug off.')],
    newCommands: [],
    text: x7,
    start: { line: 0, ch: 0 },
    target: ['config = {', '    "name": "shop",', '    "port": 3000,', '}', '', 'start(config, debug(false))'],
    allowed: OBJECTS,
    recommended: {
      keys: keys('jfdci"shop<Esc>jbciw3000<Esc>G$hci(false<Esc>'),
      reason: L('Get near each value, then let a text object pick the exact text: no counting letters.'),
    },
    best: known('jfdci"shop<Esc>jbciw3000<Esc>G$hci(false<Esc>'),
    hints: [L('Three values change. Each one is a word or a string.'), L('Go to "demo" and use `ci"`.')],
  },
];

// ---------- Chapter 8: . ----------

const dot1 = ['apple', 'BAD', 'banana', 'BAD', 'cherry', 'BAD'];
const dot2 = ['let count = 0;', 'count = count + 1;', 'print(count);'];
const dot3 = ['let a = 1', 'let b = 2', 'let c = 3', 'let d = 4'];

export const CH8: EditLevel[] = [
  {
    kind: 'edit',
    id: 'dot-repeat',
    version: 1,
    chapter: 8,
    title: L('Do it again'),
    intro: [L('If another place needs the same change, go there and press `.` (dot). It repeats the last change.')],
    newCommands: [cmd('.', 'repeat the last change')],
    text: dot1,
    start: { line: 1, ch: 0 },
    target: ['apple', 'banana', 'cherry'],
    allowed: ALL,
    recommended: { keys: keys('ddj.j.'), reason: L('Press dd once. After that . is enough, not dd every time.') },
    best: known('ddj.j.'),
    hints: [L('Delete the first BAD line. The other two need the same change, so repeat it.'), L('`dd`, then `j` and `.`.')],
  },
  {
    kind: 'edit',
    id: 'dot-change',
    version: 1,
    chapter: 8,
    title: L('Rename'),
    intro: [L('`.` also repeats a change with typing in it, like `cw` plus a new word.'), L('Rename count to total everywhere.')],
    newCommands: [],
    text: dot2,
    start: at(dot2, 0, 'c'),
    target: ['let total = 0;', 'total = total + 1;', 'print(total);'],
    allowed: ALL,
    recommended: { keys: keys('cwtotal<Esc>j.0.jfc.'), reason: L('Type the new name once. Every other rename is one .') },
    best: known('cwtotal<Esc>j.0.jfc.'),
    hints: [L('Change the first "count", then repeat it on the others.'), L('`cw`, type `total`, Esc. Then move and press `.`.')],
  },
  {
    kind: 'edit',
    id: 'dot-challenge',
    version: 1,
    chapter: 8,
    title: L('Semicolons'),
    intro: [L('Challenge: every line needs a ; at the end.')],
    newCommands: [],
    text: dot3,
    start: { line: 0, ch: 0 },
    target: ['let a = 1;', 'let b = 2;', 'let c = 3;', 'let d = 4;'],
    allowed: ALL,
    recommended: { keys: keys('A;<Esc>j.j.j.'), reason: L('`A;` is one change. `.` repeats it at the end of each line.') },
    best: known('A;<Esc>j.j.j.'),
    hints: [L('Add ; to the first line, then repeat.'), L('`A;` Esc, then `j.`')],
  },
];
