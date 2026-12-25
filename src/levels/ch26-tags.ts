import type { EditLevel } from '../core/types';
import { FIND, L, at, cmd, keys, known } from './helpers';

// ---------- Chapter 26: HTML tags ----------
// it and at follow Vim 9.1 (src/core/tags.ts).

const page = ['<h1>My page</h1>', '<p>Hello there, visitor</p>'];
const site = [
  '<header><a href="/">Home</a><a href="/old">Old</a><a href="/help">Help</a></header>',
  '<main>Welcome!</main>',
  '<footer><a href="/">Home</a><a href="/old">Old</a></footer>',
];
const title = ['<title>Rice and beans</title>', '<h1>Heading</h1>'];
const block = ['<main>', '  <h2>News</h2>', '  <div class="ad">', '    <h3>Big sale</h3>', '    <p>Only today!</p>', '    <a href="/buy">Buy</a>', '  </div>', '<p>The library is open.</p>', '</main>'];
const menu = ['<h1>Menu</h1>', '<p>Soup of the <b>month</b> with bread</p>', '<p><i>Sold out: </i>Juice</p>'];

const EDITS = ['i', 'a', 'x', 'u', 'c', 'd', '.', 'iw', 'aw', 'i"', 'a"', 'i<'];

export const CH26: EditLevel[] = [
  {
    kind: 'edit',
    id: 'tag-inside',
    version: 1,
    chapter: 26,
    title: L('Between the tags'),
    intro: [
      L('The text of a heading or a link has to change? `it` is the text between a start tag like `<p>` and an end tag like `</p>`: inner tag.'),
      L('`cit` changes it, from anywhere inside. You do not go to its start first.'),
    ],
    newCommands: [cmd('it', 'the text between two tags, after d, c, y or v')],
    text: page,
    start: at(page, 0, 'page'),
    target: ['<h1>News</h1>', '<p>Welcome back</p>'],
    allowed: [...FIND, ...EDITS, 'it'],
    recommended: { keys: keys('citNews<Esc>jcitWelcome<Space>back<Esc>'), reason: L('cit replaces all the text and leaves both tags alone, without going to its start.') },
    best: known('citNews<Esc>jcitWelcome<Space>back<Esc>'),
    hints: [L('The tags stay. Change only the text between them; you do not have to go to its start.'), L('`cit`, type News, Esc. Then `j` and `cit` again.')],
  },
  {
    kind: 'edit',
    id: 'tag-around',
    version: 1,
    chapter: 26,
    title: L('Tags and all'),
    intro: [
      L('A whole link, button or list item has to go? `dit` would leave the tags behind. `dat` takes them along: `at` is the text with its tags.'),
      L('Tags can be inside other tags. `it` and `at` take the closest pair around the cursor.'),
    ],
    newCommands: [cmd('at', 'a tag with everything in it, after d, c, y or v')],
    text: site,
    start: at(site, 0, 'Old'),
    target: [
      '<header><a href="/">Home</a><a href="/help">Help</a></header>',
      '<main>Welcome!</main>',
      '<footer><a href="/">Home</a></footer>',
    ],
    allowed: [...FIND, ...EDITS, 'it', 'at'],
    recommended: { keys: keys('datjj.'), reason: L('dat takes the start tag, the text and the end tag in one go, and . does the same in the footer.') },
    best: known('datjj.'),
    hints: [L('The whole Old link goes away, tags and text. Do it once in the header, then repeat it in the footer.'), L('`dat`, `jj`, then `.`.')],
  },
  {
    kind: 'edit',
    id: 'tag-copy',
    version: 1,
    chapter: 26,
    title: L('The same text twice'),
    intro: [
      L('`it` works after `y` and `v` as well. `yit` copies the text; `vit` selects it, and `p` puts the copy in its place.'),
    ],
    newCommands: [],
    text: title,
    start: at(title, 0, 'beans'),
    target: ['<title>Rice and beans</title>', '<h1>Rice and beans</h1>'],
    allowed: [...FIND, ...EDITS, 'y', 'yy', 'p', 'P', 'v', 'it', 'at'],
    recommended: { keys: keys('yitjvitp'), reason: L('Copy one inner text, select the other, paste over it. The tags are never touched.') },
    best: known('yitjvitp'),
    hints: [L('Copy the text between the title tags. Then select the text between the h1 tags and paste over it.'), L('`yit`, `j`, `vit`, `p`.')],
  },
  {
    kind: 'edit',
    id: 'tag-block',
    version: 3,
    chapter: 26,
    title: L('Many lines, one tag'),
    intro: [
      L('A tag can be many lines long. On its start tag or its end tag, `at` means that tag, with every line in between.'),
      L('Take the ad out, and indent the line about the library like the heading.'),
    ],
    newCommands: [],
    text: block,
    start: at(block, 1, 'News'),
    target: ['<main>', '  <h2>News</h2>', '  <p>The library is open.</p>', '</main>'],
    allowed: [...FIND, ...EDITS, 'dd', '>>', '<<', 'it', 'at'],
    recommended: { keys: keys('jdat>>'), reason: L('You do not count lines or look for the end: dat finds the matching </div> for you. The next line moves up under the cursor, ready for >>.') },
    best: known('jdat>>'),
    hints: [L('Go to the line with the start tag. From there one command takes everything up to its end tag.'), L('`j` puts you on the start tag. Then `dat`, and `>>` for the line that is left.')],
  },
  {
    kind: 'edit',
    id: 'tag-challenge',
    version: 1,
    chapter: 26,
    title: L('Challenge: today on the menu'),
    intro: [
      L('No new commands. The heading becomes Lunch, "month" is no longer bold, and the juice is back, so the note goes away.'),
      L('To take tags off and keep the text, copy the inside and paste it over the whole tag.'),
    ],
    newCommands: [],
    text: menu,
    start: at(menu, 0, 'Menu'),
    target: ['<h1>Lunch</h1>', '<p>Soup of the month with bread</p>', '<p>Juice</p>'],
    allowed: [...FIND, ...EDITS, 'count', 'y', 'yy', 'p', 'P', 'v', 'it', 'at'],
    recommended: { keys: keys('citLunch<Esc>jfmyitvatpjdat'), reason: L('Three tags, three ideas: change the inside, swap a tag for its own text, delete it with everything in it.') },
    best: known('citLunch<Esc>jfmyitvatpjdat'),
    hints: [L('Change inside h1. Take the b tags off. Delete the i tag.'), L('`cit`. Then `yit` and `vatp` on "month". Then `dat` on the last line.')],
  },
];
