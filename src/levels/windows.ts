import type { WindowLevel } from '../core/windows';

/**
 * The optional split window levels (stage 50). They need Ctrl-W, which a browser gives to a page only
 * in full screen, so they are not on the main path. Chinese is inline: this file loads only with
 * its page. Every recommended path is the shortest one (checked in windows.test.ts).
 */
export const WINDOW_LEVELS: readonly WindowLevel[] = [
  {
    id: 'win-sides',
    version: 1,
    title: { en: 'Two files side by side', 'zh-TW': '兩個檔案並排' },
    intro: [
      { en: 'Vim can show several files at once. Each one is in its own window.', 'zh-TW': 'Vim 可以同時顯示好幾個檔案，每個檔案在自己的視窗裡。' },
      { en: 'Window commands start with `<C-w>`: hold Ctrl, press w, let go. Then press the next key.', 'zh-TW': '視窗指令都從 `<C-w>` 開始：按住 Ctrl 再按 w，放開，然後按下一個鍵。' },
      { en: 'Go to `app.js`, then come back to `notes.md`.', 'zh-TW': '先到 `app.js`，再回到 `notes.md`。' },
    ],
    newCommands: [
      { keys: '<C-w>l', description: { en: 'go to the window on the right', 'zh-TW': '到右邊的視窗' } },
      { keys: '<C-w>h', description: { en: 'go to the window on the left', 'zh-TW': '到左邊的視窗' } },
    ],
    start: 'notes.md*|app.js',
    goals: [{ file: 'app.js' }, { file: 'notes.md' }],
    allowed: ['h', 'l'],
    recommended: {
      commands: ['l', 'h'],
      reason: { en: 'h and l mean left and right for windows too. You already know the direction.', 'zh-TW': '在視窗之間，h 和 l 一樣是左和右，方向你早就會了。' },
    },
    hints: [
      { en: 'The same letters as moving the cursor left and right.', 'zh-TW': '和游標左右移動用一樣的字母。' },
      { en: '`<C-w>l`, then `<C-w>h`.', 'zh-TW': '`<C-w>l`，再 `<C-w>h`。' },
    ],
  },
  {
    id: 'win-around',
    version: 1,
    title: { en: 'Four windows', 'zh-TW': '四個視窗' },
    intro: [
      { en: '`<C-w>j` goes down and `<C-w>k` goes up, just like the cursor.', 'zh-TW': '`<C-w>j` 往下，`<C-w>k` 往上，和游標一樣。' },
      { en: 'Follow the mark around the four windows.', 'zh-TW': '跟著目標標記繞一圈。' },
    ],
    newCommands: [
      { keys: '<C-w>j', description: { en: 'go to the window below', 'zh-TW': '到下面的視窗' } },
      { keys: '<C-w>k', description: { en: 'go to the window above', 'zh-TW': '到上面的視窗' } },
    ],
    start: '(menu.js/app.js)|(style.css/index.html*)',
    goals: [{ file: 'app.js' }, { file: 'menu.js' }, { file: 'style.css' }, { file: 'index.html' }],
    allowed: ['h', 'j', 'k', 'l'],
    recommended: {
      commands: ['h', 'k', 'l', 'j'],
      reason: { en: 'One command per window. Look where the window is, then press that direction.', 'zh-TW': '一個指令到一個視窗。看目標在哪個方向，就按那個方向。' },
    },
    hints: [
      { en: 'Each mark is right next to the window you are in.', 'zh-TW': '每個目標都在你所在視窗的隔壁。' },
      { en: '`<C-w>` with `h`, `k`, `l`, `j`.', 'zh-TW': '`<C-w>` 依序加 `h`、`k`、`l`、`j`。' },
    ],
  },
  {
    id: 'win-next',
    version: 1,
    title: { en: 'The next window', 'zh-TW': '下一個視窗' },
    intro: [
      { en: '`<C-w>w` goes to the next window, and from the last one back to the first.', 'zh-TW': '`<C-w>w` 到下一個視窗，從最後一個會回到第一個。' },
      { en: 'You can keep Ctrl down and press w twice: `<C-w><C-w>` does the same.', 'zh-TW': '也可以按住 Ctrl 不放，連按兩次 w：`<C-w><C-w>` 效果一樣。' },
    ],
    newCommands: [{ keys: '<C-w>w', description: { en: 'go to the next window', 'zh-TW': '到下一個視窗' } }],
    start: 'log.txt*|(app.js/test.js)',
    goals: [{ file: 'app.js' }, { file: 'test.js' }, { file: 'log.txt' }],
    allowed: ['w'],
    recommended: {
      commands: ['w', 'w', 'w'],
      reason: { en: 'With two or three windows you do not have to think about directions: just go to the next one.', 'zh-TW': '只有兩三個視窗時不必想方向，一直到下一個就好。' },
    },
    hints: [
      { en: 'The windows are visited in order, and then it starts again.', 'zh-TW': '會照順序走過每個視窗，然後從頭開始。' },
      { en: '`<C-w>w` three times.', 'zh-TW': '`<C-w>w` 三次。' },
    ],
  },
  {
    id: 'win-split',
    version: 1,
    title: { en: 'Split a window', 'zh-TW': '切開視窗' },
    intro: [
      { en: '`<C-w>v` splits side by side, `<C-w>s` splits into top and bottom. Both show the same file, so you can see two places in it at once.', 'zh-TW': '`<C-w>v` 切成左右，`<C-w>s` 切成上下。兩邊是同一個檔案，所以可以同時看檔案裡的兩個地方。' },
      { en: 'The cursor goes to the new window: on the left, or on top.', 'zh-TW': '游標會在新的視窗：左邊，或上面。' },
      { en: 'In real Vim, `:vs name` and `:sp name` split and open another file.', 'zh-TW': '在真正的 Vim，`:vs name` 和 `:sp name` 會切開並打開另一個檔案。' },
    ],
    newCommands: [
      { keys: '<C-w>v', description: { en: 'split side by side', 'zh-TW': '切成左右兩個' } },
      { keys: '<C-w>s', description: { en: 'split into top and bottom', 'zh-TW': '切成上下兩個' } },
    ],
    start: 'app.js*',
    goals: [{ layout: 'app.js*|app.js' }, { layout: 'app.js|(app.js*/app.js)' }],
    allowed: ['h', 'j', 'k', 'l', 'w', 'v', 's'],
    recommended: {
      commands: ['v', 'l', 's'],
      reason: { en: 'v for vertical, s for split. Go to the window first, because only the one with the cursor is split.', 'zh-TW': 'v 是 vertical（左右），s 是 split（上下）。只有游標所在的視窗會被切開，所以要先走過去。' },
    },
    hints: [
      { en: 'First two windows side by side. Then split the right one.', 'zh-TW': '先切成左右兩個，再切右邊那個。' },
      { en: '`<C-w>v`, `<C-w>l`, `<C-w>s`.', 'zh-TW': '`<C-w>v`、`<C-w>l`、`<C-w>s`。' },
    ],
  },
  {
    id: 'win-close',
    version: 1,
    title: { en: 'Close a window', 'zh-TW': '關掉視窗' },
    intro: [
      { en: '`<C-w>c` closes the window with the cursor. The file itself stays open in Vim.', 'zh-TW': '`<C-w>c` 關掉游標所在的視窗。檔案本身在 Vim 裡還開著。' },
      { en: 'Close `old.js` and `tmp.js`.', 'zh-TW': '關掉 `old.js` 和 `tmp.js`。' },
    ],
    newCommands: [{ keys: '<C-w>c', description: { en: 'close this window', 'zh-TW': '關掉這個視窗' } }],
    start: 'app.js|(old.js*/test.js)|tmp.js',
    goals: [{ layout: 'app.js|test.js*' }],
    allowed: ['h', 'j', 'k', 'l', 'w', 'c'],
    recommended: {
      commands: ['c', 'l', 'c'],
      reason: { en: 'After closing, the cursor is in a window next door, so the next one is only a step away.', 'zh-TW': '關掉之後，游標會在隔壁的視窗，再走一步就到下一個。' },
    },
    hints: [
      { en: 'You are already in the first one to close.', 'zh-TW': '你已經在第一個要關的視窗裡了。' },
      { en: '`<C-w>c`, `<C-w>l`, `<C-w>c`.', 'zh-TW': '`<C-w>c`、`<C-w>l`、`<C-w>c`。' },
    ],
  },
  {
    id: 'win-only',
    version: 1,
    title: { en: 'Only this one', 'zh-TW': '只留這一個' },
    intro: [
      { en: 'Too many windows? `<C-w>o` closes all the others and keeps the one with the cursor.', 'zh-TW': '視窗太多了？`<C-w>o` 會關掉其他全部，只留游標所在的那個。' },
      { en: 'Keep only `app.js`.', 'zh-TW': '只留下 `app.js`。' },
    ],
    newCommands: [{ keys: '<C-w>o', description: { en: 'keep only this window', 'zh-TW': '只留這個視窗' } }],
    start: 'log.txt|(app.js/test.js*)|(menu.js/style.css)',
    goals: [{ layout: 'app.js*' }],
    allowed: ['h', 'j', 'k', 'l', 'w', 'c', 'o'],
    recommended: {
      commands: ['k', 'o'],
      reason: { en: 'o is for "only". Closing four windows one by one takes at least 8 keys.', 'zh-TW': 'o 是 only（只留）。一個一個關四個視窗，至少要 8 鍵。' },
    },
    hints: [
      { en: 'Go to the window you want to keep first.', 'zh-TW': '先走到想留下的視窗。' },
      { en: '`<C-w>k`, then `<C-w>o`.', 'zh-TW': '`<C-w>k`，再 `<C-w>o`。' },
    ],
  },
  {
    id: 'win-challenge',
    version: 1,
    title: { en: 'Challenge: tidy the desk', 'zh-TW': '挑戰：整理桌面' },
    intro: [
      { en: 'No new commands. First close `tmp.js` and put `app.js` side by side with itself. Then close the notes.', 'zh-TW': '沒有新指令。先關掉 `tmp.js`，讓 `app.js` 左右各一個，再關掉筆記。' },
    ],
    newCommands: [],
    start: 'notes.md/(app.js|tmp.js*)',
    goals: [{ layout: 'notes.md/(app.js*|app.js)' }, { layout: 'app.js*|app.js' }],
    allowed: ['h', 'j', 'k', 'l', 'w', 'v', 's', 'c', 'o'],
    recommended: {
      commands: ['c', 'v', 'k', 'c'],
      reason: { en: 'Closing moves the cursor for you: after each `c` you are already where the next step starts.', 'zh-TW': '關視窗時游標會自己移動：每次 `c` 之後，你已經在下一步要開始的地方了。' },
    },
    hints: [
      { en: 'You are in the window that goes first. Watch where the cursor lands.', 'zh-TW': '你就在第一個要關的視窗裡。看清楚游標接著到哪裡。' },
      { en: '`<C-w>c`, `<C-w>v`, `<C-w>k`, `<C-w>c`.', 'zh-TW': '`<C-w>c`、`<C-w>v`、`<C-w>k`、`<C-w>c`。' },
    ],
  },
];

/** What each window shows. */
export const WINDOW_FILES: Record<string, readonly string[]> = {
  'notes.md': ['# Notes', '- fix the login', '- write a test', '- ask Sam about', '  the new menu'],
  'app.js': ["import { menu } from './menu';", '', 'function start() {', '  login();', '  menu.show();', '}', '', 'start();'],
  'menu.js': ['export const menu = {', '  items: [],', '  show() {', '    draw(this.items);', '  },', '};'],
  'style.css': ['body {', '  margin: 0;', '}', '.menu {', '  color: teal;', '}'],
  'index.html': ['<!doctype html>', '<title>My app</title>', '<script src="app.js">', '</script>'],
  'test.js': ["test('login', () => {", '  start();', '  expect(user).toBe(1);', '});'],
  'log.txt': ['10:02 start', '10:02 login ok', '10:03 menu error', '10:04 stop'],
  'old.js': ['// old version', 'function begin() {', '  loginOld();', '}'],
  'tmp.js': ['// just trying', 'console.log(1);'],
};
