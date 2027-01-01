import type { Localized } from '../core/types';

/**
 * Pages that answer one question about Vim each, for people who search for it (stage 157). Like the page in Chinese
 * they are plain HTML written by the build (guidePage.ts), and the game must not import this file.
 *
 * Every row says what it does to a text (`demo`, which the reader sees, or `check`, which only the script sees):
 * `npx vite-node scripts/guides-vim.ts` types all of them in a real Vim. Run it after every change here.
 */

export const T = (en: string, zh: string): Localized => ({ en, 'zh-TW': zh });

/**
 * In a text, `[words](slug)` is a link to another guide.
 * In an example, `¦` stands before the letter the cursor is on.
 */
export interface Effect {
  from: string;
  /** With a `¦` the cursor is checked too. */
  to?: string;
  /** What a copy holds afterwards. A copied line ends with a line break. */
  copies?: string;
  /** The keys that are really typed, when they are not the ones in the first column. `<CR>` after a `:` command goes without saying. */
  type?: string;
}

/** For commands that leave Vim: the file is changed first, except with `unchanged`. */
export interface Leaving {
  unchanged?: true;
  saves: boolean;
  leaves: boolean;
}

export interface Row {
  keys: string;
  does: Localized;
  demo?: Effect;
  check?: Effect;
  leaving?: Leaving;
}

export type Block =
  | { h: Localized; id?: string }
  | { p: Localized }
  | { list: Localized[] }
  /** A question or a message on the screen, and what to do. */
  | { cases: [Localized, Localized][] }
  | { rows: Row[] };

export interface Guide {
  slug: string;
  /** Names it in the list of guides. */
  name: Localized;
  title: Localized;
  description: Localized;
  h1: Localized;
  /** The answer, before anything else. */
  lead: Localized[];
  body: Block[];
  /** The level to practice it in: the first one of its chapter, so that it can open for a new player. */
  level: string;
  practice: Localized;
}

const row = (keys: string, en: string, zh: string, rest: Omit<Row, 'keys' | 'does'>): Row => ({ keys, does: T(en, zh), ...rest });
/** With a before and after that the reader sees. */
const demo = (keys: string, en: string, zh: string, from: string, to: string, type?: string): Row => row(keys, en, zh, { demo: { from, to, ...(type ? { type } : {}) } });
/** The same, without showing it. */
const check = (keys: string, en: string, zh: string, from: string, to: string, type?: string): Row => row(keys, en, zh, { check: { from, to, ...(type ? { type } : {}) } });
const copy = (keys: string, en: string, zh: string, from: string, copies: string): Row => row(keys, en, zh, { demo: { from, copies } });
const leave = (keys: string, en: string, zh: string, saves: boolean, leaves = true, unchanged?: true): Row => row(keys, en, zh, { leaving: { saves, leaves, ...(unchanged ? { unchanged } : {}) } });

const NORMAL_FIRST = T(
  'Press Esc first. You are then in Normal mode, where keys are commands and not text. After a command that starts with `:`, `/` or `?`, press Enter.',
  '先按 Esc 回到 Normal 模式，這時按鍵是指令，不會變成打字。`:`、`/` 或 `?` 開頭的指令，打完要按 Enter。',
);
const CURSOR = T('In the examples, the dark square is the cursor.', '例子裡的深色方塊是游標。');

const EXIT: Guide = {
  slug: 'exit-vim',
  name: T('Exit Vim', '離開 Vim'),
  title: T('How to exit Vim, with or without saving', 'Vim 怎麼離開：存檔離開 :wq、不存檔離開 :q!'),
  description: T(
    'Press Esc, type :q! and press Enter to leave without saving, or :wq to save and leave. What to do when it refuses or the keys do nothing.',
    '按 Esc，輸入 :q! 再按 Enter，不存檔離開；要存檔就輸入 :wq。離不開、跳出錯誤訊息、按鍵沒反應時怎麼辦，這裡都有。',
  ),
  h1: T('How to exit Vim', 'Vim 怎麼離開'),
  lead: [
    T('To leave without saving: press Esc, type `:q!`, press Enter.', '不存檔離開：按 Esc，輸入 `:q!`，按 Enter。'),
    T('To save and leave: press Esc, type `:wq`, press Enter.', '存檔再離開：按 Esc，輸入 `:wq`，按 Enter。'),
  ],
  body: [
    { h: T('Every way out', '所有離開的方法') },
    { p: T('What you type after `:` appears in the bottom line of the screen. If it appears in your text instead, delete it with Backspace, press Esc and type it again.', '`:` 後面打的字會出現在畫面最底下。如果打進了檔案內容裡，先用 Backspace 刪掉，按 Esc 再打一次。') },
    {
      rows: [
        leave(':wq', 'save and leave', '存檔並離開', true),
        leave(':q!', 'leave, and throw away what you changed', '離開，修改全部丟掉', false),
        leave(':q', 'leave when you changed nothing', '什麼都沒改時離開', false, true, true),
        leave(':w', 'save and stay', '存檔，繼續編輯', true, false),
        leave(':x', 'save if something changed, and leave', '有修改才存檔，然後離開', true),
        leave('ZZ', 'the same as `:x`, without Enter', '和 `:x` 一樣，不用按 Enter', true),
        leave('ZQ', 'the same as `:q!`, without Enter', '和 `:q!` 一樣，不用按 Enter', false),
        leave(':wqa', 'save every open file and leave', '所有打開的檔案都存檔，然後離開', true),
        leave(':qa!', 'leave at once, whatever is open, without saving', '不管開了幾個檔案，全部不存檔離開', false),
      ],
    },
    { h: T('When Vim does not let you out', '離不開的時候') },
    {
      cases: [
        [T('`E37: No write since last change`', '`E37: No write since last change`（已更改過檔案但尚未存檔）'), T('You changed the file and typed `:q`. Use `:wq` to keep the changes or `:q!` to lose them.', '你改過檔案，又只打了 `:q`。想留下修改用 `:wq`，不要了用 `:q!`。')],
        [
          T('`E45: \'readonly\' option is set` or `E212: Can\'t open file for writing`', '`E45: \'readonly\' option is set` 或 `E212: Can\'t open file for writing`'),
          T('The file is read-only. With `E45`, try `:wq!` first. If that fails, you have no permission to change it: save a copy with `:w ~/copy.txt`, then leave with `:q!`. To edit a system file, open it with `sudoedit` and the file name.', '這個檔案是唯讀的。看到 `E45` 先試 `:wq!`。還是不行，就是你沒有寫入的權限：用 `:w ~/copy.txt` 另存一份，再用 `:q!` 離開。要改系統的檔案，用 `sudoedit 檔名` 打開。'),
        ],
        [T('The keys only add letters', '按什麼都變成打字'), T('You are in Insert mode, and the bottom line says `-- INSERT --`. Press Esc first.', '你在 Insert 模式，畫面底下寫著 `-- INSERT --`（中文版是 `-- 插入 --`）。先按 Esc。')],
        [T('The bottom line says `recording @q`', '畫面底下寫著 `recording @q`'), T('You pressed `q` and then a letter, so Vim records your keys. Press `q` once more, then leave as usual.', '你按了 `q` 又按了一個字母，Vim 正在把按鍵錄下來。再按一次 `q` 停止，然後照平常離開。')],
        [T('A list of old commands opened', '跳出一排以前打過的指令'), T('You typed `q:` and not `:q`. Type `:q` and press Enter to close the list. Then type `:q` and press Enter again to leave Vim.', '你把 `:q` 打成 `q:` 了。輸入 `:q` 按 Enter 關掉它，再輸入一次 `:q` 才會離開 Vim。')],
        [T('`:q` closed something, but you are still in Vim', '打了 `:q`，卻還在 Vim 裡'), T('More than one window was open. `:qa` closes all of them. If it says `E162`, use `:wqa` to save or `:qa!` to lose the changes.', '你開了不只一個視窗。`:qa` 會全部關掉。出現 `E162` 時，要存檔用 `:wqa`，不要了用 `:qa!`。')],
        [T('`E32: No file name`', '`E32: No file name`'), T('Vim does not know where to save. Add a name: `:wq notes.txt`.', 'Vim 不知道要存成哪個檔案。在 `:wq` 後面加上檔名：`:wq notes.txt`。')],
        [
          T('`E325: ATTENTION` when you open a file', '打開檔案時出現 `E325: ATTENTION`'),
          T('The file is open in another Vim, or Vim crashed while it was open. Press `q` to leave. If no other Vim has it open, open the file again and press `r` to get back what was not saved.', '這個檔案正在另一個 Vim 裡開著，或上次 Vim 沒有正常結束。按 `q` 離開。如果沒有別的 Vim 開著它，再打開一次，按 `r` 救回還沒存檔的內容。'),
        ],
        [T('A Chinese, Japanese or Korean input method is on', '打 `:q!` 卻跑出注音或全形的 `：`'), T('Vim needs plain English letters. Switch to English input, press Esc and type the command again.', '輸入法還在中文。切換成英文輸入，按 Esc，再打一次。')],
        [T('Nothing moves at all', '畫面完全不動'), T('You may have pressed Ctrl-S. In many terminals this freezes the screen. Press Ctrl-Q to go on.', '可能按到了 Ctrl-S，很多終端機會因此停住。按 Ctrl-Q 就會恢復。')],
        [T('Vim is gone and the terminal says `Stopped`', 'Vim 不見了，終端機寫著 `Stopped`'), T('Ctrl-Z put Vim in the background. Type `fg` and press Enter to get it back, then leave.', 'Ctrl-Z 把 Vim 放到背景了。輸入 `fg` 按 Enter 叫回來，再離開。')],
        [T('Ctrl-C does not end Vim', '按 Ctrl-C 沒有用'), T('It only stops the current command. Use one of the commands above.', 'Ctrl-C 只會中斷現在的指令。要用上面表格裡的指令離開。')],
      ],
    },
    { h: T('`git commit` opened Vim', '打 `git commit` 卻跑進 Vim') },
    {
      list: [
        T('To commit: press `i`, type the message on the first line, press Esc, type `:wq` and press Enter. Git ignores the lines that start with `#`.', '要 commit：按 `i`，在第一行打訊息，按 Esc，輸入 `:wq` 再按 Enter。`#` 開頭的行 Git 會忽略。'),
        T('After `git merge` or `git pull` the message is already there. Type `:wq` and press Enter.', '`git merge` 或 `git pull` 已經寫好訊息了，直接輸入 `:wq` 再按 Enter。'),
        T('To cancel the commit: press Esc, type `:cq` and press Enter. Use this for `git commit --amend` and a rebase too. There, `:q!` does not cancel: Git uses the old message.', '不想 commit 了：按 Esc，輸入 `:cq` 再按 Enter。`git commit --amend` 和 rebase 也要用它，因為 `:q!` 會用原本的訊息繼續做下去。'),
        T('To use another editor from now on: `git config --global core.editor nano`', '以後想用別的編輯器：`git config --global core.editor nano`'),
      ],
    },
  ],
  level: 'survive-insert',
  practice: T('The first five levels let you type, undo, save and leave until it feels normal. Nothing can break.', '遊戲的前五關就是練打字、復原、存檔和離開，不會弄壞任何檔案。'),
};

const DELETE: Guide = {
  slug: 'delete',
  name: T('Delete', '刪除'),
  title: T('How to delete a line, a word or everything in Vim', 'Vim 刪除指令：刪整行、刪一個字、刪到行尾、全部刪除'),
  description: T(
    'dd deletes a line, diw a word, D to the end of the line, :%d the whole file. Each command with a before and after.',
    'dd 刪整行，diw 刪一個字，D 刪到行尾，:%d 清空整個檔案。每個指令都有刪除前後的例子。',
  ),
  h1: T('How to delete in Vim', 'Vim 怎麼刪除'),
  lead: [
    T('`dd` deletes the line the cursor is on. `3dd` deletes three lines, and `:%d` everything in the file.', '`dd` 刪掉游標所在的那一行，`3dd` 刪三行，`:%d` 清空整個檔案。'),
    T('`u` brings back what you deleted.', '刪錯了按 `u` 復原。'),
  ],
  body: [
    { p: NORMAL_FIRST },
    { p: CURSOR },
    { h: T('Lines', '刪整行') },
    {
      rows: [
        demo('dd', 'this line', '這一行', 'one\nt¦wo\nthree', 'one\n¦three'),
        demo('2dd', 'two lines, this one and the next', '兩行：這一行和下一行', 'o¦ne\ntwo\nthree', '¦three'),
        demo('dG', 'from this line to the end of the file', '從這一行刪到檔案結尾', 'one\nt¦wo\nthree', '¦one'),
        demo('dgg', 'from this line to the top of the file', '從這一行刪到檔案開頭', 'one\nt¦wo\nthree', '¦three'),
        demo(':2,3d', 'lines 2 to 3. `:set number` shows the numbers', '第 2 到第 3 行。`:set number` 會顯示行號', '¦one\ntwo\nthree\nfour', 'one\n¦four'),
        demo('dip', 'this paragraph, up to the empty line', '這一段，到空行為止', 'a¦ = 1\nb = 2\n\nc = 3', '¦\nc = 3'),
        demo(':%d', 'everything in the file', '檔案裡的所有內容', 'one\nt¦wo\nthree', '¦'),
      ],
    },
    { h: T('Words and letters', '刪字和字母') },
    { p: T('A word is a whole word such as `name`. A letter is one part of it, such as `n`.', '這裡的「字」是一整個英文單字，例如 `name`。「字母」是其中一個，例如 `n`。') },
    {
      rows: [
        demo('x', 'the letter under the cursor', '游標所在的字母', 'caa¦at', 'caa¦t'),
        demo('X', 'the letter before the cursor', '游標前面的字母', 'caa¦t', 'ca¦t'),
        demo('diw', 'the word the cursor is in', '游標所在的字，在字的哪裡都可以', 'the o¦ld name', 'the ¦ name'),
        demo('daw', 'the word and the space after it', '那個字連同後面的空白', 'the o¦ld name', 'the ¦name'),
        demo('dw', 'from the cursor to the next word', '從游標刪到下一個字前面', 'the o¦ld name', 'the o¦name'),
        demo('db', 'back to the start of the word', '往回刪到字的開頭', 'the ol¦d name', 'the ¦d name'),
      ],
    },
    { p: T('`dw` starts at the cursor, so in the middle of a word it leaves the first half. `daw` takes the whole word wherever you are in it.', '`dw` 從游標的位置開始刪，停在字中間時會留下前半個字。`daw` 不管停在哪裡，都會刪掉整個字。') },
    { h: T('Up to somewhere on the line', '刪到行尾、行首或某個字母') },
    {
      rows: [
        demo('D', 'to the end of the line. `d$` is the same', '刪到行尾，和 `d$` 一樣', 'total = 5¦ // old', 'total = ¦5'),
        demo('d0', 'back to the start of the line', '往回刪到行首', 'x = ¦total', '¦total'),
        demo('dt)', 'up to the next `)`, which stays', '刪到下一個 `)` 前面，`)` 會留著', 'run(a¦, b, c)', 'run(a¦)'),
        demo('df,', 'up to the next `,`, and the `,` too', '刪到下一個 `,`，連 `,` 一起', '¦one, two', '¦ two'),
      ],
    },
    { h: T('Inside quotes, brackets and tags', '刪引號、括號、標籤裡面的內容') },
    {
      rows: [
        demo('di"', 'the text inside the quotes', '引號裡面的文字', 'name = "A¦nn"', 'name = "¦"'),
        demo('di(', 'what is inside the brackets', '括號裡面的內容', 'run(a, ¦b)', 'run(¦)'),
        demo('da(', 'the brackets too', '連括號一起', 'run(a, ¦b);', 'run¦;'),
        demo('dit', 'the text between two HTML tags', 'HTML 標籤之間的文字', '<b>o¦ld</b>', '<b>¦</b>'),
      ],
    },
    { p: T('With `c` in place of `d` you delete and start typing at once: `ci"` changes what is in the quotes. There are more of these in [text objects](text-objects).', '把 `d` 換成 `c`，刪掉之後就能直接打字：`ci"` 換掉引號裡的字。更多用法在[文字物件](text-objects)。') },
    { h: T('Every line with a certain word', '刪掉所有含有某個字的行') },
    {
      rows: [
        demo(':g/debug/d', 'every line that has `debug`', '刪掉所有含有 `debug` 的行', '¦start\ndebug 1\nstop\ndebug 2', 'start\n¦stop'),
        demo(':v/error/d', 'every line that does not have `error`', '只留下含有 `error` 的行', '¦ok\nerror 1\nok\nerror 2', 'error 1\n¦error 2'),
        demo(':g/^$/d', 'every empty line', '所有空行', '¦one\n\ntwo\n\nthree', 'one\ntwo\n¦three'),
        check(':%s/\\s\\+$//e', 'spaces at the end of every line', '每一行結尾多餘的空白', '¦one  \ntwo\nthree ', 'one\ntwo\nthree'),
      ],
    },
    { h: T('Good to know', '補充') },
    {
      cases: [
        [T('Deleted text is also a copy', '刪掉的文字也會被複製'), T('`p` pastes it again, so `dd` and `p` move a line. What you copied before is not lost: `"0p` pastes the last thing you copied with `y`.', '按 `p` 可以貼回來，所以 `dd` 再 `p` 就是搬移一行。之前用 `y` 複製的還在：`"0p` 會貼上它。')],
        [T('Delete without a copy', '刪掉但不要複製'), T('Put `"_` in front: `"_dd` deletes the line, and `p` still pastes what you had before.', '前面加上 `"_`：`"_dd` 刪掉這一行，`p` 貼出來的還是原本那份。')],
        [T('Delete while you are typing', '打字的時候刪除'), T('Backspace works as usual. Ctrl-W deletes the word before the cursor.', 'Backspace 和平常一樣。Ctrl-W 刪掉游標前面的一個字。')],
      ],
    },
  ],
  level: 'op-delete',
  practice: T('Chapter 6 of the game teaches `d` with every move you know, and shows you when there was a shorter way.', '遊戲第 6 章教你用 `d` 配上各種移動指令。過關後會告訴你，有沒有更少鍵的刪法。'),
};

const REPLACE: Guide = {
  slug: 'search-replace',
  name: T('Search and replace', '搜尋與取代'),
  title: T('Vim search and replace: the whole file or some lines', 'Vim 搜尋與取代：整個檔案、選取的幾行、逐一確認'),
  description: T(
    ':%s/old/new/g replaces everywhere in the file, and gc asks at each match. Search, whole words, upper and lower case, slashes and line breaks.',
    ':%s/old/new/g 取代整個檔案裡的字，加上 c 會逐一確認。搜尋、只找完整的字、忽略大小寫、斜線和換行怎麼打，都有例子。',
  ),
  h1: T('Find and replace in Vim', 'Vim 怎麼搜尋和取代'),
  lead: [
    T('`:%s/old/new/g` and Enter replaces every `old` in the file with `new`.', '輸入 `:%s/old/new/g` 按 Enter，整個檔案的 `old` 都會換成 `new`。'),
    T('To be asked at each one, end it with `gc`: `:%s/old/new/gc`. To search only, type `/old` and press Enter.', '想一個一個確認，結尾改成 `gc`：`:%s/old/new/gc`。只想搜尋，輸入 `/old` 按 Enter。'),
  ],
  body: [
    { p: NORMAL_FIRST },
    { p: CURSOR },
    { h: T('Search', '搜尋') },
    {
      rows: [
        demo('/two', 'search down. `n` goes on to the next match, `N` back', '往下搜尋。按 `n` 到下一個結果，按 `N` 往回', '¦one two', 'one ¦two'),
        demo('?one', 'search up', '往上搜尋', 'one tw¦o', '¦one two'),
        demo('*', 'the next place with the word under the cursor', '跳到下一個相同的字', 'i¦d = 1\nuse(id)', 'id = 1\nuse(¦id)'),
        demo('/two\\c', 'search without regard to upper and lower case', '搜尋時不分大小寫', '¦one TWO', 'one ¦TWO'),
        check(':noh', 'remove the highlight from the matches, until the next search', '取消搜尋結果的反白，下次搜尋才會再出現', '¦one two', '¦one two', '/two<CR>gg0:noh<CR>'),
      ],
    },
    { h: T('Replace', '取代') },
    {
      rows: [
        demo(':s/a/b/', 'the first one on this line', '這一行的第一個', '¦a a a\na a', '¦b a a\na a'),
        demo(':s/a/b/g', 'every one on this line', '這一行的全部', '¦a a a\na a', '¦b b b\na a'),
        demo(':%s/a/b/g', 'every one in the file', '整個檔案的全部', '¦a a a\na a', 'b b b\n¦b b'),
        demo(':2,3s/a/b/g', 'only in lines 2 to 3', '只取代第 2 到第 3 行', '¦a a\na a\na a', 'a a\nb b\n¦b b'),
        demo(':.,$s/a/b/g', 'from this line to the end of the file', '從這一行到檔案結尾', 'a a\n¦a a\na a', 'a a\nb b\n¦b b'),
      ],
    },
    { p: T('Without the `g` at the end, only the first match on each line changes. This surprises many beginners.', '結尾沒有 `g` 的話，每一行只會換第一個。很多人第一次都會漏掉。') },
    { p: T('For some lines only, press `V`, select them with `j`, then type `:s/a/b/g`. Vim puts `\'<,\'>` after the `:` by itself. Leave it there, it means the selected lines.', '只想換某幾行，按 `V`，用 `j` 選起來，再輸入 `:s/a/b/g`。Vim 會自己在 `:` 後面加上 `\'<,\'>`，意思是選取的那幾行，留著就好。') },
    { h: T('Ask at each match', '一個一個確認') },
    { p: T('With `:%s/old/new/gc`, Vim stops at every match and waits for one key:', '用 `:%s/old/new/gc`，Vim 會停在每個符合的地方，等你按一個鍵：') },
    {
      rows: [
        check('y', 'replace this one', '取代這一個', '¦a a a', 'b a a', ':%s/a/b/gc<CR>ynn'),
        check('n', 'leave this one', '跳過這一個', '¦a a a', 'a b b', ':%s/a/b/gc<CR>nyy'),
        check('a', 'replace this one and all that follow', '取代這一個和後面全部', '¦a a a', 'a b b', ':%s/a/b/gc<CR>na'),
        check('l', 'replace this one, then stop', '取代這一個就結束', '¦a a a', 'a b a', ':%s/a/b/gc<CR>nl'),
        check('q', 'stop here. What you already replaced stays replaced', '到這裡結束，已經取代的不會變回去', '¦a a a', 'b a a', ':%s/a/b/gc<CR>yq'),
      ],
    },
    { h: T('Words, slashes, line breaks', '完整的字、斜線、換行') },
    {
      rows: [
        demo(':%s/\\<id\\>/key/g', 'only the whole word, not the `id` in `width`', '只換完整的字，`width` 裡的 `id` 不會動', '¦id width', '¦key width'),
        demo(':%s/cat/dog/gi', '`i` at the end: upper and lower case do not matter', '結尾加 `i`：不分大小寫', '¦Cat cat', '¦dog dog'),
        demo(':%s#/usr#/opt#g', 'with `/` in the text, put another sign between the parts', '文字裡有 `/` 時，改用別的符號隔開', '¦/usr/bin', '¦/opt/bin'),
        demo(':%s/, /\\r/g', 'replace with a line break: `\\r`', '換成換行：用 `\\r`', '¦a, b, c', 'a\nb\n¦c'),
        demo(':%s/\\n/, /', 'join the lines: a line break in the search part is `\\n`', '把幾行接成一行：要找的換行寫成 `\\n`', '¦a\nb', '¦a, b, '),
        demo(':%s/draft //g', 'leave the new part empty to delete', '取代成空的，就是刪掉', '¦draft one', '¦one'),
        demo(':%s/\\w\\+/"&"/g', '`&` is the text that was found', '`&` 代表找到的文字', '¦ann bob', '¦"ann" "bob"'),
        demo(':%s/\\(\\w\\+\\) \\(\\w\\+\\)/\\2 \\1/', 'swap two words: `\\1` and `\\2` are the parts in brackets', '交換兩個字：`\\1` 和 `\\2` 是括號裡的部分', '¦ann lee', '¦lee ann'),
      ],
    },
    { p: T('In the search part, `.` `*` `[` `^` `$` `~` and `\\` have a special meaning. Put a `\\` in front to find the sign itself: `:%s/1\\.5/2/g`.', '在要找的文字裡，`.` `*` `[` `^` `$` `~` 和 `\\` 有特別的意思。要找符號本身，前面加 `\\`：`:%s/1\\.5/2/g`。') },
    { h: T('When you want to change only a few', '只想改其中幾個') },
    {
      list: [
        T('Put the cursor on the word and press `*`, then `N` to come back.', '游標放在那個字上，按 `*`，再按 `N` 回來。'),
        T('Type `cgn`, the new word, and Esc. This changes one match.', '輸入 `cgn`，打新的字，按 Esc。這樣就改好一個。'),
        T('Press `n` to see the next match. Press `.` to change it, or `n` again to leave it.', '按 `n` 看下一個。要改就按 `.`，不改就再按一次 `n`。'),
      ],
    },
    { h: T('Messages', '跳出訊息時') },
    {
      cases: [
        [T('`E486: Pattern not found`', '`E486: Pattern not found`'), T('There is no match. Look at upper and lower case first: Vim tells them apart unless you add `\\c` or `i`.', '沒有符合的地方。先檢查大小寫：沒加 `\\c` 或 `i` 時，Vim 會分大小寫。')],
        [T('Too much was replaced', '換錯太多了'), T('Press `u` once. The whole replace is one change.', '按一次 `u`。整次取代算一個修改，會全部復原。')],
      ],
    },
  ],
  level: 'sub-s',
  practice: T('Chapter 11 of the game goes from one line to the whole file, with real names to change.', '遊戲第 11 章從一行練到整個檔案，要改的是程式裡真的會遇到的名稱。'),
};

const COPY: Guide = {
  slug: 'copy-paste',
  name: T('Copy and paste', '複製貼上'),
  title: T('How to copy and paste in Vim, and use the system clipboard', 'Vim 複製貼上：整行、全選、系統剪貼簿'),
  description: T(
    'yy copies a line and p pastes it. Copy a word, a selection or the whole file, paste over text, and use the clipboard of your computer with "+y.',
    'yy 複製一行，p 貼上。複製一個字、一段、全選整個檔案，貼上蓋掉舊的文字，還有用 "+y 複製到系統剪貼簿。',
  ),
  h1: T('How to copy and paste in Vim', 'Vim 怎麼複製貼上'),
  lead: [
    T('`yy` copies the line, `p` pastes it below. To copy a part, press `v`, move to select, and press `y`.', '`yy` 複製一行，`p` 貼在下面。只要一部分的話，按 `v`，移動游標選起來，再按 `y`。'),
    T('These copies stay inside Vim. To use the clipboard of your computer, type `"` and `+` first. `"+yy` copies the line, `"+y` copies what you selected, and `"+p` pastes.', '這樣複製的內容只在 Vim 裡。要用電腦的剪貼簿，先按 `"` 和 `+`：`"+yy` 複製一行，選取後 `"+y` 複製選取的內容，`"+p` 貼上。'),
  ],
  body: [
    { p: NORMAL_FIRST },
    { p: CURSOR },
    { h: T('Copy', '複製') },
    {
      rows: [
        copy('yy', 'the line', '這一行', 'o¦ne\ntwo', 'one\n'),
        copy('2yy', 'two lines', '兩行', 'o¦ne\ntwo\nthree', 'one\ntwo\n'),
        copy('yiw', 'the word under the cursor', '游標所在的字', 'the n¦ame', 'name'),
        copy('yi"', 'the text inside the quotes', '引號裡面的文字', 'say "h¦i all"', 'hi all'),
        copy('y$', 'to the end of the line', '從游標到行尾', 'x = ¦1 + 2', '1 + 2'),
        copy('yip', 'this paragraph', '這一段', 'o¦ne\ntwo\n\nthree', 'one\ntwo\n'),
        copy(':%y', 'the whole file, and the cursor stays', '整個檔案，游標不會動', 'one\nt¦wo', 'one\ntwo\n'),
      ],
    },
    { h: T('Paste', '貼上') },
    {
      rows: [
        demo('p', 'a copied line goes below this one', '複製的是整行，貼在這一行下面', 'o¦ne\ntwo', 'one\n¦one\ntwo', 'yyp'),
        demo('P', 'a copied line goes above this one', '複製的是整行，貼在這一行上面', 'one\nt¦wo', 'one\n¦two\ntwo', 'yyP'),
        demo('p', 'a copied word goes after the cursor, and with `P` before it', '複製的是字，貼在游標後面；`P` 貼在前面', '¦ab -', 'ab -a¦b', 'yiw$p'),
        demo('3p', 'paste three times', '連貼三次', '¦-', '---¦-', 'yl3p'),
      ],
    },
    { h: T('Select first, then copy', '先選取再複製') },
    {
      rows: [
        row('v', 'select letters: move, then `y`', '選取文字：移動游標，再按 `y`', { demo: { from: 'the ¦old name', copies: 'old name', type: 'veey' } }),
        row('V', 'select whole lines: move, then `y`', '選取整行：移動游標，再按 `y`', { demo: { from: 'o¦ne\ntwo\nthree', copies: 'one\ntwo\n', type: 'Vjy' } }),
        row('Ctrl-v', 'select a rectangle, for example a column', '選取矩形，例如表格的一欄', { demo: { from: '¦1 a\n2 b', copies: '1\n2', type: '<C-v>jy' } }),
        row('ggVG', 'select the whole file', '全選', { demo: { from: 'one\nt¦wo', copies: 'one\ntwo\n', type: 'ggVGy' } }),
      ],
    },
    { p: T('With `d` in place of `y` you cut, and `p` pastes that too. If Ctrl-v pastes in your terminal, press Ctrl-q for the rectangle.', '把 `y` 換成 `d` 就是剪下，一樣用 `p` 貼上。如果終端機按 Ctrl-v 是貼上，選取矩形就改按 Ctrl-q。') },
    { h: T('Cut, move, paste over', '剪下、搬移、蓋掉舊的') },
    {
      rows: [
        demo('ddp', 'move the line down: cut it, paste it below', '把這一行往下搬：剪下，貼在下一行下面', '¦two\none', 'one\n¦two'),
        demo('xp', 'swap two letters', '交換兩個字母', '¦hte', 't¦he'),
        demo('viwp', 'select the word and paste over it', '選取這個字，貼上蓋掉它', 'n¦ew old', 'new ne¦w', 'yiwwviwp'),
        demo('"0p', 'paste the last copy, also after you deleted something else', '貼上最後一次複製的內容，中間刪過別的東西也沒關係', '¦one\ntwo', '¦one', 'yyjdd"0pkdd'),
      ],
    },
    { p: T('Each time you delete or paste over something, that text becomes what `p` pastes. To paste the same copy again, use `"0p`. From Vim 9 on, you can also paste over a selection with `P`, which keeps your copy.', '刪掉或被蓋掉的文字，會變成下次按 `p` 貼出來的內容。同一份內容要再貼到別的地方，就用 `"0p`。Vim 9 以後也可以選取後按大寫的 `P`，這樣複製的內容不會變。') },
    { h: T('Copy to and from other programs', '和別的程式互相複製'), id: 'clipboard' },
    {
      list: [
        T('Select with `v` or `V`, then type `"+y`. Now paste it anywhere with Ctrl-V or Command-V.', '用 `v` 或 `V` 選起來，輸入 `"+y`，就能在別的程式用 Ctrl-V 或 Command-V 貼上。'),
        T('`"+yy` copies the line and `:%y+` the whole file.', '`"+yy` 複製這一行，`:%y+` 複製整個檔案。'),
        T('`"+p` pastes what you copied in the browser. While you type, Ctrl-R and then `+` pastes too. For several lines of code use `"+p`, which keeps the indent.', '`"+p` 貼上在瀏覽器複製的內容。正在打字時，按 Ctrl-R 再按 `+` 也能貼上。好幾行程式碼請用 `"+p`，縮排才不會亂。'),
        T('On Linux the copy may be gone when you leave Vim. Paste it before you quit.', '在 Linux 上，離開 Vim 後複製的內容可能會消失。先貼好再離開。'),
      ],
    },
    { h: T('When the clipboard does not work', '剪貼簿沒有用的時候') },
    {
      cases: [
        [
          T('Other programs do not get what you copied with `"+y`', '用 `"+y` 複製了，別的程式卻貼不出來'),
          T('Type `:echo has("clipboard")`. If it says `0`, this Vim was built without it. On Ubuntu and Debian, `sudo apt install vim-gtk3` has it. Neovim on Linux needs `xclip` or `wl-clipboard`.', '輸入 `:echo has("clipboard")`。出現 `0`，就是這個 Vim 沒有剪貼簿功能。在 Ubuntu 和 Debian，輸入 `sudo apt install vim-gtk3` 就會裝好有剪貼簿功能的 Vim。Linux 上的 Neovim 要裝 `xclip` 或 `wl-clipboard`。'),
        ],
        [
          T('Vim runs on another computer, through `ssh`', 'Vim 在另一台電腦上，用 `ssh` 連進去'),
          T('`"+y` copies on that computer, not on yours. Select the text with the mouse and copy it with Ctrl-Shift-C, or Command-C on a Mac. If Vim takes over the mouse, hold Shift while you select (Option in iTerm2).', '`"+y` 會複製到那台電腦，不是你眼前這台。用滑鼠選取，再按 Ctrl-Shift-C（Mac 是 Command-C）。滑鼠選不起來時，按住 Shift 再選（iTerm2 是 Option）。'),
        ],
        [
          T('Pasted code moves further to the right on every line', '貼上的程式碼縮排亂掉，一行比一行更往右'),
          T('Vim treated the pasted text as typing and indented each line again. Press `u`, type `:set paste`, press `i` and paste again, then type `:set nopaste`. `"+p` does not have this problem.', 'Vim 以為是你在打字，自動加了縮排。按 `u` 復原，輸入 `:set paste`，按 `i` 再貼一次，最後輸入 `:set nopaste`。用 `"+p` 貼就不會這樣。'),
        ],
        [
          T('Use the clipboard all the time', '想讓 `y` 和 `p` 直接用剪貼簿'),
          T('Put `set clipboard=unnamedplus` in `~/.vimrc`, the settings file in your home folder. On a Mac, use `set clipboard=unnamed`. Then `y` and `p` use the clipboard without `"+`. Deleted text goes there too.', '在 Vim 的設定檔 `~/.vimrc`（沒有就新增一個）加上 `set clipboard=unnamedplus`，Mac 用 `set clipboard=unnamed`。這樣刪掉的文字也會進剪貼簿。'),
        ],
      ],
    },
  ],
  level: 'op-delete',
  practice: T('Chapter 6 of the game teaches `y` and `p` together with `d` and `c`. The clipboard has its own chapter, 30.', '遊戲第 6 章把 `y`、`p` 和 `d`、`c` 一起教。剪貼簿在第 30 章。'),
};

const OBJECTS: Guide = {
  slug: 'text-objects',
  name: T('Text objects', '文字物件'),
  title: T('Vim text objects: ciw, di", dap and the rest', 'Vim 文字物件（text object）：ciw、di"、dap 怎麼用'),
  description: T(
    'ciw changes the word you are in, di" empties the quotes, dap deletes a paragraph. All text objects with a before and after.',
    'ciw 換掉整個字，di" 清空引號，dap 刪掉一段。i 和 a 差在哪裡，所有文字物件都有前後對照的例子。',
  ),
  h1: T('Vim text objects', 'Vim 文字物件'),
  lead: [
    T('A text object is a piece of text such as a word, the text in quotes or a paragraph. Put a verb in front and it works on the whole piece, wherever the cursor is in it: `ciw` changes the word, `di"` deletes what is in the quotes.', '文字物件（text object）就是「一個字」「引號裡的內容」「一段」這種範圍。前面加上動詞，就會處理整個範圍，游標停在裡面哪裡都可以：`ciw` 換掉整個字，`di"` 刪掉引號裡的內容。'),
  ],
  body: [
    { h: T('Three parts', '分成三個部分') },
    {
      list: [
        T('The verb: `d` deletes, `c` deletes and lets you type, `y` copies, `v` selects.', '動詞：`d` 刪除，`c` 刪掉並開始打字，`y` 複製，`v` 選取。'),
        T('`i` or `a`: `i` is the inside, `a` takes what is around it too, such as the quotes or a space.', '`i` 或 `a`：`i` 是裡面，`a` 連外面的引號、括號或空白一起。'),
        T('The object: `w` a word, `"` text in quotes, `(` text in brackets, `p` a paragraph, `t` an HTML tag.', '範圍：`w` 一個字（整個英文單字，例如 `name`），`"` 引號，`(` 括號，`p` 一段，`t` HTML 標籤。'),
      ],
    },
    { p: T('Once you know the parts, you can build every command below yourself. They are typed in Normal mode, so press Esc first. In the examples, the dark square is the cursor.', '知道這三個部分，下面的指令都可以自己組出來。在 Normal 模式使用，先按 Esc。例子裡的深色方塊是游標。') },
    { h: T('`i` or `a`', '`i` 和 `a` 差在哪裡') },
    {
      rows: [
        demo('diw', 'the word only', '只有字', 'the o¦ld name', 'the ¦ name'),
        demo('daw', 'the word and a space', '字和一個空白', 'the o¦ld name', 'the ¦name'),
        demo('di"', 'the text, the quotes stay', '只有文字，引號留著', 'say "h¦i";', 'say "¦";'),
        demo('da"', 'the quotes and the space before them too', '連引號和前面的空白一起', 'say "h¦i";', 'say¦;'),
      ],
    },
    { p: T('To change something, `i` is usually right. To delete it completely, use `a`, so that no second space or empty pair of quotes is left.', '要換掉內容，通常用 `i`。要整個刪掉就用 `a`，才不會留下多的空白或空的引號。') },
    { h: T('Words and paragraphs', '字和段落') },
    {
      rows: [
        demo('ciw', 'change the word: type the new one, then Esc', '換掉這個字：打新的字，再按 Esc', 'let c¦nt = 0', 'let coun¦t = 0', 'ciwcount<Esc>'),
        demo('ciW', 'everything up to the spaces, signs too', '到空白為止，符號也算在內', 'cd src/u¦i/old', 'cd li¦b', 'ciWlib<Esc>'),
        demo('das', 'a sentence', '一個句子', 'One. T¦wo. Three.', 'One. ¦Three.'),
        demo('dip', 'this paragraph, up to the empty line', '這一段，到空行為止', 'a¦ = 1\nb = 2\n\nc = 3', '¦\nc = 3'),
        demo('dap', 'the empty line after it too', '連後面的空行一起', 'a¦ = 1\nb = 2\n\nc = 3', '¦c = 3'),
      ],
    },
    { h: T('Quotes', '引號') },
    {
      rows: [
        demo('ci"', 'change what is between `"` and `"`', '換掉 `"` 和 `"` 之間的內容', 'name = "A¦nn"', 'name = "Bo¦b"', 'ci"Bob<Esc>'),
        demo("ci'", "the same with `'`", "`'` 也一樣", "f('a¦b')", "f('¦x')", "ci'x<Esc>"),
        demo('di`', 'and with backticks', '反引號也可以', 'x = `a¦b`', 'x = `¦`'),
      ],
    },
    { p: T('The cursor may also be before the first quotes on the line: `ci"` goes to them. Between two pairs of quotes it takes the text between them, so move into the right pair first.', '游標在這一行第一個引號前面也可以，`ci"` 會找到它。停在兩對引號中間時，換掉的會是中間那段，所以要先移到引號裡。') },
    { h: T('Brackets and tags', '括號和標籤') },
    {
      rows: [
        demo('ci(', 'inside `( )`. `cib` is the same', '`( )` 裡面，和 `cib` 一樣', 'add(1, ¦2)', 'add(¦x)', 'ci(x<Esc>'),
        demo('di[', 'inside `[ ]`', '`[ ]` 裡面', 'a = [1, ¦2]', 'a = [¦]'),
        demo('di{', 'inside `{ }`, over several lines too. `diB` is the same', '`{ }` 裡面，跨很多行也可以，和 `diB` 一樣', 'if (x) {\n  a¦();\n  b();\n}', 'if (x) {\n¦}'),
        demo('da{', 'the `{ }` too', '連 `{ }` 一起', 'f = { a: ¦1 };', 'f = ¦;'),
        demo('di<', 'inside `< >`', '`< >` 裡面', 'List<s¦tr>', 'List<¦>'),
        demo('cit', 'between an opening and a closing tag', '一對標籤之間', '<b>o¦ld</b>', '<b>ne¦w</b>', 'citnew<Esc>'),
        demo('dat', 'the tags too', '連標籤一起', 'a <b>o¦ld</b> c', 'a ¦ c'),
      ],
    },
    { p: T('When brackets are inside other brackets, Vim uses the closest pair around the cursor. `d2i(` uses the next pair out. Put the cursor inside the brackets or on one of them. When the cursor is to the left of them, new versions of Vim find them by themselves, and older ones do nothing.', '括號裡還有括號時，算最裡面那一對；加上數字就往外算，`d2i(` 是外面那一對。游標要在括號裡面，或停在括號上。游標在括號左邊時，新版的 Vim 會自己找到它，舊版沒有反應。') },
    { h: T('Use them with other commands', '和其他指令一起用') },
    {
      rows: [
        demo('.', 'repeat the change on another word: `ciw`, type, Esc, then go there and press `.`', '在另一個字重複同樣的修改：`ciw`、打字、Esc，移過去再按 `.`', '¦a = a', 'x = ¦x', 'ciwx<Esc>$.'),
        demo('gUiw', 'make the word upper case', '把這個字改成大寫', 'max_s¦ize = 9', '¦MAX_SIZE = 9'),
        demo('>i{', 'indent everything inside the braces', '把大括號裡面往右縮排', 'if (x) {\n¦a();\n}', 'if (x) {\n\t¦a();\n}'),
        row('vi(', 'select the inside, to see it first', '先選起來看看範圍對不對', { demo: { from: 'add(1, ¦2)', copies: '1, 2', type: 'vi(y' } }),
      ],
    },
  ],
  level: 'obj-word',
  practice: T('Chapter 7 of the game teaches words, quotes, brackets and paragraphs, one at a time. Chapters 14, 19 and 26 have most of the others.', '遊戲第 7 章一個一個教字、引號、括號和段落。其他的大多在第 14、19、26 章。'),
};

const SHEET: Guide = {
  slug: 'cheat-sheet',
  name: T('Cheat sheet', '指令表'),
  title: T('Vim cheat sheet: basic commands for beginners', 'Vim 常用指令表：新手先學這些就夠用'),
  description: T(
    'Move, edit, delete, copy, search, replace, undo, save and quit. The Vim commands beginners use every day, on one page you can print.',
    '移動、編輯、刪除、複製、搜尋、取代、復原、存檔和離開。新手每天會用到的 Vim 常用指令都在這一頁，可以印出來。',
  ),
  h1: T('Vim cheat sheet', 'Vim 指令表'),
  lead: [
    T('Lost? Press Esc, then use a command from this page. After a command that starts with `:` or `/`, press Enter. `u` undoes the last change, and `:q!` leaves without saving.', '畫面怪怪的，不知道按到什麼，就先按 Esc，再用這一頁的指令。`:` 或 `/` 開頭的指令，打完要按 Enter。改錯了用 `u` 復原，`:q!` 可以不存檔離開。'),
  ],
  body: [
    { h: T('Type, save, leave', '打字、存檔、離開') },
    {
      rows: [
        check('i', 'type before the cursor', '在游標前面打字', 'a¦c', 'a¦bc', 'ib<Esc>'),
        check('a', 'type after the cursor', '在游標後面打字', '¦ac', 'a¦bc', 'ab<Esc>'),
        check('I', 'type at the start of the line', '在行首打字', 'b¦c', '¦abc', 'Ia<Esc>'),
        check('A', 'type at the end of the line', '在行尾打字', '¦ab', 'ab¦c', 'Ac<Esc>'),
        check('o', 'type on a new line below', '在下面開新的一行打字', '¦a\nc', 'a\n¦b\nc', 'ob<Esc>'),
        check('O', 'type on a new line above', '在上面開新的一行打字', '¦b', '¦a\nb', 'Oa<Esc>'),
        check('Esc', 'stop typing, back to Normal mode', '停止打字，回到 Normal 模式', '¦ab', 'b', 'i<Esc>x'),
        leave(':w', 'save', '存檔', true, false),
        leave(':wq', 'save and leave', '存檔並離開', true),
        leave(':q!', 'leave without saving', '不存檔離開', false),
      ],
    },
    { h: T('Undo and repeat', '復原和重複') },
    {
      rows: [
        check('u', 'undo', '復原', '¦ab', '¦ab', 'xu'),
        check('Ctrl-r', 'redo', '重做', '¦ab', '¦b', 'xu<C-r>'),
        check('.', 'do the last change again', '重複上一次的修改', '¦abc', '¦c', 'x.'),
        check('3', 'a number in front does it that many times: `3j`, `3x`', '前面加數字，就會重複幾次：`3j`、`3x`', '¦abcd', '¦d', '3x'),
      ],
    },
    { h: T('Move', '移動') },
    {
      rows: [
        check('h j k l', 'left, down, up, right', '左、下、上、右', '¦ab\ncd', '¦ab\ncd', 'ljkh'),
        check('w', 'to the next word', '到下一個字', '¦one two', 'one ¦two'),
        check('b', 'back one word', '往回一個字', 'one ¦two', '¦one two'),
        check('e', 'to the end of the word', '到字尾', '¦one two', 'on¦e two'),
        check('0', 'to the start of the line', '到行首', '  on¦e', '¦  one'),
        check('^', 'to the first letter of the line, after the spaces', '到這一行的第一個字母', '  on¦e', '  ¦one'),
        check('$', 'to the end of the line', '到行尾', '¦one', 'on¦e'),
        check('gg', 'to the top of the file', '到檔案開頭', 'a\n¦b', '¦a\nb'),
        check('G', 'to the end of the file', '到檔案結尾', '¦a\nb', 'a\n¦b'),
        check(':12', 'to line 12', '到第 12 行', '¦a\nb\nc\nd\ne\nf\ng\nh\ni\nj\nk\nl\nm', 'a\nb\nc\nd\ne\nf\ng\nh\ni\nj\nk\n¦l\nm'),
        check('}', 'to the next empty line, `{` back', '到下一個空行，`{` 往回', '¦a\n\nb', 'a\n¦\nb'),
        check('%', 'to the matching bracket', '到配對的括號', 'f¦(a)', 'f(a¦)'),
        check('fx', 'to the next `x` on the line. `;` goes on', '到這一行的下一個 `x`，按 `;` 繼續找', '¦a x x', 'a x ¦x', 'fx;'),
        check('tx', 'just before the next `x`', '停在下一個 `x` 前面', '¦a bx', 'a ¦bx'),
        check('Ctrl-o', 'back to where you were before a jump', '跳走之後，回到原本的位置', 'a\n¦b\nc', 'a\n¦b\nc', 'G<C-o>'),
      ],
    },
    { h: T('Delete, change, copy', '刪除、修改、複製') },
    {
      rows: [
        check('x', 'delete a letter', '刪一個字母', '¦abc', '¦bc'),
        check('dd', 'delete the line', '刪掉這一行', '¦a\nb', '¦b'),
        check('D', 'delete to the end of the line', '刪到行尾', 'a¦bc', '¦a'),
        check('diw', 'delete the word', '刪掉這個字', 'a o¦ne b', 'a ¦ b'),
        check('ciw', 'change the word', '換掉這個字', 'a o¦ne b', 'a ¦x b', 'ciwx<Esc>'),
        check('cc', 'change the line', '換掉這一行', 'o¦ne\ntwo', '¦x\ntwo', 'ccx<Esc>'),
        check('ci"', 'change what is in the quotes', '換掉引號裡的內容', '"o¦ne"', '"¦x"', 'ci"x<Esc>'),
        check('r', 'replace one letter', '換掉一個字母', '¦cat', '¦bat', 'rb'),
        check('J', 'join the next line to this one', '把下一行接上來', '¦a\nb', 'a¦ b'),
        check('~', 'switch upper and lower case', '切換大小寫', '¦ab', 'A¦b'),
        row('yy', 'copy the line', '複製這一行', { check: { from: '¦a\nb', copies: 'a\n' } }),
        check('p', 'paste after the cursor or below the line', '貼在游標後面，或這一行下面', '¦a\nb', 'a\n¦a\nb', 'yyp'),
        check('P', 'paste before the cursor or above the line', '貼在游標前面，或這一行上面', 'a\n¦b', 'a\n¦b\nb', 'yyP'),
      ],
    },
    { p: T('`d`, `c` and `y` work with almost every move above: `dw` deletes to the next word, and `yG` copies to the end of the file. See [delete](delete), [copy and paste](copy-paste) and [text objects](text-objects).', '`d`、`c`、`y` 後面可以接上面的移動指令（`Ctrl-o` 除外）：`dw`、`d$`、`ct,`、`yG`。詳細的例子在[刪除](delete)、[複製貼上](copy-paste)和[文字物件](text-objects)。') },
    { h: T('Select', '選取') },
    {
      rows: [
        check('v', 'select letters, then `d`, `c` or `y`', '選取文字，再按 `d`、`c` 或 `y`', '¦abc', '¦c', 'vld'),
        check('V', 'select whole lines', '選取整行', 'a¦b\nc\nd', '¦d', 'Vjd'),
        check('Ctrl-v', 'select a rectangle', '選取矩形', '¦ab\ncd', '¦b\nd', '<C-v>jd'),
        check('>>', 'indent the line, `<<` the other way', '整行往右縮排，`<<` 往左', '¦a', '\t¦a'),
      ],
    },
    { h: T('Search and replace', '搜尋和取代') },
    {
      rows: [
        check('/word', 'search. `n` is the next match, `N` the one before', '搜尋。`n` 是下一個，`N` 是上一個', '¦a word', 'a ¦word'),
        check('*', 'search for the word under the cursor', '搜尋游標所在的字', '¦ab ab', 'ab ¦ab'),
        check(':%s/old/new/g', 'replace in the whole file', '把整個檔案的 `old` 換成 `new`', '¦old old', '¦new new'),
        check(':s/old/new/g', 'replace on this line', '把這一行的 `old` 換成 `new`', '¦old old\nold', '¦new new\nold'),
      ],
    },
    { h: T('How to learn them', '怎麼記住') },
    {
      p: T(
        'Do not learn the page by heart. Start with `i`, Esc, `u`, `:wq`, `h` `j` `k` `l` and `dd`. When something takes many keys, look here for a shorter way and use that one for a day.',
        '不用把整頁背起來。先用 `i`、Esc、`u`、`:wq`、`h` `j` `k` `l` 和 `dd`。哪件事要按很多鍵，再回來找更短的做法，連用一天就記得了。',
      ),
    },
  ],
  level: 'survive-insert',
  practice: T('The game teaches almost every command on this page, one at a time, and shows which keys you wasted.', '這一頁的指令，遊戲幾乎都會教。一次只學一個，過關後還會告訴你哪幾鍵多按了。'),
};

const MOVE: Guide = {
  slug: 'move',
  name: T('Move around', '移動游標'),
  title: T('How to go to a line, the end of the file or a word in Vim', 'Vim 移動游標：跳到某一行、檔案結尾、行首行尾、下一個字'),
  description: T(
    ':12 goes to line 12, G to the end of the file, 0 and $ to the start and end of the line, w to the next word. With examples.',
    ':12 跳到第 12 行，G 到檔案結尾，gg 到開頭，0 和 $ 到行首行尾，w 到下一個字。每個指令都有移動前後的例子。',
  ),
  h1: T('How to move around in Vim', 'Vim 怎麼移動游標'),
  lead: [
    T('To go to line 12, type `:12` and press Enter, or press `12G`. `G` goes to the last line of the file and `gg` to the first.', '要到第 12 行，輸入 `:12` 按 Enter，或直接按 `12G`。`G` 到檔案的最後一行，`gg` 到第一行。'),
    T('On the line, `0` goes to the start, `$` to the end, and `w` to the next word.', '在同一行裡，`0` 到行首，`$` 到行尾，`w` 到下一個字。'),
  ],
  body: [
    { p: NORMAL_FIRST },
    { p: CURSOR },
    { h: T('To a line', '跳到某一行') },
    {
      rows: [
        demo(':3', 'line 3', '第 3 行', 'o¦ne\ntwo\nthree\nfour', 'one\ntwo\n¦three\nfour'),
        demo('3G', 'line 3 too, without Enter. `3gg` is the same', '也是第 3 行，不用按 Enter。`3gg` 也一樣', 'o¦ne\ntwo\nthree\nfour', 'one\ntwo\n¦three\nfour'),
        demo('G', 'the last line of the file', '檔案的最後一行', 'o¦ne\ntwo\nthree', 'one\ntwo\n¦three'),
        demo('gg', 'the first line of the file', '檔案的第一行', 'one\ntwo\nth¦ree', '¦one\ntwo\nthree'),
        demo('G$', 'the very end of the file', '檔案的最後一個字母', 'o¦ne\ntwo\nthree', 'one\ntwo\nthre¦e'),
        demo('2j', 'two lines down. `2k` goes up', '往下兩行。往上是 `2k`', '¦one\ntwo\nthree\nfour', 'one\ntwo\n¦three\nfour'),
        demo('50%', 'halfway through the file', '檔案的一半', '¦one\ntwo\nthree\nfour', 'one\n¦two\nthree\nfour'),
      ],
    },
    { p: T('`:set number` shows the line numbers, and `:set nonumber` hides them. To open a file at line 12, start Vim with `vim +12 file.txt`.', '`:set number` 顯示行號，`:set nonumber` 關掉。想一打開檔案就在第 12 行，用 `vim +12 file.txt`。') },
    { h: T('To the start or end of the line', '到行首或行尾') },
    {
      rows: [
        demo('0', 'the start of the line', '行首', '  let x = ¦1;', '¦  let x = 1;'),
        demo('^', 'the first letter, after the spaces', '這一行的第一個字母，會跳過前面的空白', '  let x = ¦1;', '  ¦let x = 1;'),
        demo('$', 'the end of the line', '行尾', '  ¦let x = 1;', '  let x = 1¦;'),
        demo('5|', 'column 5, for an error message that names one', '第 5 欄。錯誤訊息寫著第幾欄時很好用', '¦let x = 1;', 'let ¦x = 1;'),
      ],
    },
    { p: T('To type there at once, press `A` to go to the end of the line, or `I` to go to the first letter. Both start Insert mode.', '想到那裡直接打字，按 `A` 會到行尾，按 `I` 會到第一個字母，兩個都會進入 Insert 模式。') },
    { h: T('By words', '一個字一個字移動') },
    {
      rows: [
        demo('w', 'the start of the next word', '下一個字的開頭', '¦the old name', 'the ¦old name'),
        demo('b', 'back to the start of the word, or to the word before', '往回到字的開頭；已經在開頭時，到上一個字', 'the old ¦name', 'the ¦old name'),
        demo('e', 'the end of the word', '字的最後一個字母', '¦the old name', 'th¦e old name'),
        demo('ge', 'back to the end of the word before', '往回到上一個字的最後一個字母', 'the old ¦name', 'the ol¦d name'),
        demo('2w', 'two words on', '往右兩個字', '¦the old name', 'the old ¦name'),
        demo('W', 'the next big word: only spaces end it', '下一個大字，只有空白才算分隔', '¦a.b(c) d', 'a.b(c) ¦d'),
      ],
    },
    { p: T('For `w`, signs such as `.` and `(` are words of their own. In code it stops often, and `W` goes past them.', '對 `w` 來說，`.` 和 `(` 這類符號也算一個字，所以在程式碼裡常常停下來。用 `W` 就會直接跳過。') },
    { h: T('To a letter or a piece of text', '跳到某個字母或某段文字') },
    {
      rows: [
        demo('f,', 'the next `,` on this line. `;` goes on to the one after it', '這一行的下一個 `,`。再按 `;` 到更後面的那一個', '¦one, two, three', 'one¦, two, three'),
        demo('t,', 'the letter before the next `,`', '下一個 `,` 的前一個字母', '¦one, two', 'on¦e, two'),
        demo('F,', 'back to a `,` on this line', '往回找這一行的 `,`', 'one, tw¦o', 'one¦, two'),
        demo('/three', 'the next place with `three`, on any line. `n` goes on', '下一個 `three`，在哪一行都找得到。按 `n` 繼續找', '¦one\ntwo\na three', 'one\ntwo\na ¦three'),
        demo('%', 'the bracket that belongs to this one', '和這個括號成對的另一個括號', 'run¦(a, b);', 'run(a, b¦);'),
      ],
    },
    { h: T('Through a long file', '在很長的檔案裡移動') },
    {
      rows: [
        demo('}', 'the next empty line, after this paragraph', '這一段後面的空行', '¦one\ntwo\n\nthree', 'one\ntwo\n¦\nthree'),
        demo('{', 'the empty line before this paragraph', '這一段前面的空行', 'one\n\ntwo\nth¦ree', 'one\n¦\ntwo\nthree'),
        row('Ctrl-o', 'back to where you were before a jump such as `G`', '用 `G` 這類指令跳走以後，回到原本的地方', { demo: { from: 'one\nt¦wo\nthree', to: 'one\nt¦wo\nthree', type: 'G<C-o>' } }),
      ],
    },
    { p: T('Ctrl-D goes half a screen down and Ctrl-U half a screen up. Ctrl-F and Ctrl-B go a whole screen.', 'Ctrl-D 往下半個畫面，Ctrl-U 往上半個畫面。Ctrl-F 和 Ctrl-B 一次一整個畫面。') },
    { h: T('When the cursor goes somewhere else', '游標跑到別的地方') },
    {
      cases: [
        [T('The keys type `G` or `$` into the text', '`G` 和 `$` 變成文字打進檔案裡'), T('You are in Insert mode. Press Backspace to delete those letters, then Esc, and try again.', '你在 Insert 模式。先用 Backspace 刪掉多打的字，按 Esc，然後重新按一次。')],
        [T('`j` jumps over the rest of a long line', '一行很長，在畫面上排成好幾排，按 `j` 卻直接跳到下一行'), T('The line is one line for Vim, even when it fills several rows on the screen. `gj` and `gk` move by rows on the screen.', '畫面上排成好幾排，對 Vim 來說還是同一行。`gj` 和 `gk` 會照畫面上的排移動。')],
        [T('You want to add text at the end of the file', '想在檔案最後面加上文字'), T('Press `G`, then `o`. This opens a new line below the last one.', '按 `G`，再按 `o`，就會在最後一行下面開新的一行。')],
        [T('You do not know which line you are on', '不知道自己在第幾行'), T('Look at the bottom right of the screen: `12,3` means line 12, column 3. If nothing is there, press Ctrl-G.', '看畫面右下角：`12,3` 就是第 12 行第 3 欄。那裡沒有數字的話，按 Ctrl-G。')],
      ],
    },
    { p: T('Each of these moves also works after a verb: `dG` deletes to the end of the file and `dw` to the next word. See [how to delete](delete).', '這些移動指令也能接在動詞後面：`dG` 刪到檔案結尾，`dw` 刪到下一個字。更多例子在[刪除](delete)。') },
  ],
  level: 'move-w-b',
  practice: T('Chapter 2 of the game teaches words and the two ends of a line. Chapters 3 and 4 go on with letters, search and the ends of the file.', '遊戲第 2 章練一個字一個字移動，還有行首和行尾。第 3、4 章接著練跳到某個字母、搜尋，以及檔案開頭和結尾。'),
};

// The script guides-vim.ts feeds keys with `vim -s`, and from there Vim joins changes into one undo step. NEXT starts a
// new step, as happens by itself for keys typed by hand. The reader does not see it.
const NEXT = ':let &ul=&ul<CR>';

const UNDO: Guide = {
  slug: 'undo',
  name: T('Undo and redo', '復原與重做'),
  title: T('How to undo and redo in Vim: u, Ctrl-r and back to the saved file', 'Vim 復原與重做：u、Ctrl-r、回到存檔時的內容'),
  description: T(
    'Press u to undo and Ctrl-r to redo. Undo several changes, go back in time or to the saved file, and see what counts as one change.',
    '按 u 復原，按 Ctrl-r 重做。一次復原好幾個修改、回到幾分鐘前、回到存檔時的內容，還有怎樣算一個修改，都有例子。',
  ),
  h1: T('How to undo and redo in Vim', 'Vim 怎麼復原和重做'),
  lead: [
    T('Press Esc, then `u` to undo the last change. Press `u` again to go further back.', '按 Esc，再按 `u`，就會復原上一個修改。繼續按 `u`，可以復原更早的修改。'),
    T('To redo, hold Ctrl and press `r`. Each press brings back one undone change.', '要重做的話，按住 Ctrl 再按 `r`，每按一次拿回一個復原掉的修改。'),
  ],
  body: [
    { p: NORMAL_FIRST },
    { h: T('Undo and redo', '復原和重做') },
    {
      rows: [
        check('u', 'undo the last change', '復原上一個修改', '¦one two three', '¦two three', `dw${NEXT}dwu`),
        check('3u', 'undo three changes', '一次復原三個修改', '¦a b c d e', '¦b c d e', `dw${NEXT}dw${NEXT}dw${NEXT}dw${NEXT}3u`),
        check('Ctrl-r', 'redo one change', '重做一個修改', '¦one two three', '¦two three', `dw${NEXT}dwuu<C-r>`),
        check('3 Ctrl-r', 'redo three changes', '一次重做三個修改', '¦a b c d e', '¦d e', `dw${NEXT}dw${NEXT}dw${NEXT}dw${NEXT}4u3<C-r>`),
        check('U', 'undo all the latest changes on the line you changed last', '把最後改過的那一行，最近的修改全部復原', '¦one two three', 'one two three', 'dwdwU'),
      ],
    },
    { p: T('`U` works on the line you changed last, and it counts as a change itself: `u` takes it back. For daily work, `u` is enough.', '`U` 只管最後改過的那一行，而且它自己也算一個修改，按 `u` 可以取消它。平常用 `u` 就夠了。') },
    { h: T('What counts as one change', '怎樣算一個修改') },
    { p: CURSOR },
    {
      rows: [
        demo('xxu', 'each `x` is one change, so `u` brings back one letter', '每個 `x` 各算一個修改，`u` 只拿回一個字母', '¦abcd', '¦bcd', `x${NEXT}xu`),
        demo('2xu', 'a command with a number is one change', '前面加數字的指令，整個算一個修改', '¦abcd', '¦abcd'),
        demo('A, two Esc u', 'all you type before Esc is one change', '按 Esc 之前打的字，全部算一個修改', 'on¦e', 'on¦e', 'A, two<Esc>u'),
        demo(':%s/a/b/g Enter u', 'a replace in the whole file is one change', '取代整個檔案，也只算一個修改', '¦a a\na a', '¦a a\na a', ':%s/a/b/g<CR>u'),
      ],
    },
    { p: T('So one `u` can take away a lot of typing. Press Esc now and then while you write, and each part can be undone by itself. An arrow key in Insert mode starts a new change too.', '所以按一次 `u`，可能會少掉一大段字。打字時偶爾按一下 Esc，每一段就能分開復原。在 Insert 模式按方向鍵，也會開始一個新的修改。') },
    { h: T('Go back in time', '回到一段時間以前') },
    {
      rows: [
        check(':earlier 5m', 'the text as it was five minutes ago', '回到五分鐘前的內容', '¦one two three', 'one two three', 'dwdw:earlier 5m<CR>'),
        check(':earlier 30s', 'thirty seconds ago. `h` is for hours', '回到 30 秒前。小時用 `h`', '¦one two three', 'one two three', 'dwdw:earlier 30s<CR>'),
        check(':later 5m', 'five minutes forward again', '回到太早以前的話，往新的走五分鐘', '¦one two three', 'three', `dw${NEXT}dwuu:later 5m<CR>`),
        check(':earlier 1f', 'the text as you last saved it', '回到上次存檔時的內容', '¦one two three', 'two three', `dw:w<CR>${NEXT}dw:earlier 1f<CR>`),
      ],
    },
    { h: T('Go back to the saved file', '回到存檔時的內容') },
    {
      rows: [
        check(':e!', 'open the file again without the changes you did not save. `u` brings them back', '重新打開檔案，不要沒存檔的修改。後悔的話，按 `u` 可以拿回來', '¦one two\nthree', 'one two\nthree', 'dwdd:e!<CR>'),
      ],
    },
    { p: T('Without the `!`, Vim stops with `E37` when you have changes that are not saved. To drop them and leave as well, use `:q!`, as in [how to exit Vim](exit-vim).', '沒有 `!` 的話，只要有修改還沒存檔，Vim 就會停下來顯示 `E37`。不想留下修改，也想順便離開，就用 `:q!`，見[離開 Vim](exit-vim)。') },
    { h: T('When it does not work', '沒有照你想的復原時') },
    {
      cases: [
        [T('`u` types the letter u', '按 `u` 卻打出字母 u'), T('You are in Insert mode. Press Esc first.', '你在 Insert 模式。先按 Esc。')],
        [T('`u` makes the text lower case', '按 `u` 卻把字改成小寫'), T('Some text was selected, and there `u` means lower case. Press `u` again to undo that.', '剛才有選取文字，這時 `u` 是改成小寫。再按一次 `u` 就會復原。')],
        [T('`Already at oldest change`', '`Already at oldest change`'), T('Nothing is left to undo. The text is as it was when you opened the file.', '已經沒有可以復原的修改了，現在就是剛打開檔案時的內容。')],
        [T('`Already at newest change`', '`Already at newest change`'), T('Nothing is left to redo. This is also what you see when you undo, change something else, and then press Ctrl-r.', '已經沒有可以重做的修改了。復原之後又改了別的地方，再按 Ctrl-r 也會看到它。')],
        [T('You undid, typed something new, and want the old text', '復原之後又打了新的字，卻想找回原本的'), T('Press `g-` a few times. It goes through every state of the text in order of time, and `g+` goes forward.', '按幾次 `g-`。它會照時間順序，一步一步回到以前的每個內容，`g+` 則是往新的走。')],
        [T('You pressed Ctrl-Z and Vim is gone', '按了 Ctrl-Z，Vim 就不見了'), T('In most terminals, Ctrl-Z puts Vim in the background. Type `fg` and press Enter to get it back, then use `u`.', '在多數終端機裡，Ctrl-Z 會把 Vim 放到背景。輸入 `fg` 按 Enter 叫回來，再用 `u` 復原。')],
        [T('You closed the file and opened it again', '關掉檔案又重新打開'), T('The old changes can no longer be undone. To keep them from now on, add the line `set undofile` to the settings file of Vim, `~/.vimrc` on Mac and Linux. Make the file if it is not there.', '之前的修改就不能復原了。以後想留著，在 Vim 的設定檔加一行 `set undofile`。Mac 和 Linux 的設定檔是 `~/.vimrc`，沒有就新增一個。')],
      ],
    },
  ],
  level: 'survive-insert',
  practice: T('The third level of the game is about `u`, right after typing and deleting. Ctrl-r comes in chapter 5.', '遊戲第三關就是練 `u`，前兩關先學打字和刪除。Ctrl-r 在第 5 章。'),
};

const MANY_LINES: Guide = {
  slug: 'many-lines',
  name: T('Many lines at once', '一次改很多行'),
  title: T('Comment, uncomment or indent many lines at once in Vim', 'Vim 多行註解、取消註解、多行縮排'),
  description: T(
    'Ctrl-v, j, I, // and Esc comments many lines. How to uncomment them, and how to indent with >> and V. Each with a before and after.',
    'Ctrl-v 選好幾行，按 I 打 // 再按 Esc，就能一次註解。取消註解、用 >> 和 V 縮排、自動排好縮排，都有前後對照的例子。',
  ),
  h1: T('Comment, uncomment or indent many lines in Vim', 'Vim 怎麼一次註解或縮排很多行'),
  lead: [
    T('To comment: go to the start of the first line, press Ctrl-v, go down with `j`, press `I`, type `//` and press Esc.', '註解：游標移到第一行的行首，按 Ctrl-v，用 `j` 往下選，按 `I`，打 `//`，再按 Esc。'),
    T('To uncomment: go to the first `/` of the top line, press Ctrl-v, go down with `j`, press `l` to take in the second `/`, then press `d`.', '取消註解：游標移到第一行的第一個 `/`，按 Ctrl-v，用 `j` 往下選，按 `l` 把第二個 `/` 也選進來，再按 `d`。'),
    T('To indent: press `V`, select lines with `j`, then press `>`. `<` goes the other way.', '縮排：按 `V`，用 `j` 選好幾行，按 `>` 往右，按 `<` 往左。'),
  ],
  body: [
    { p: NORMAL_FIRST },
    { p: CURSOR },
    { h: T('Comment lines', '加上註解') },
    {
      rows: [
        demo('Ctrl-v 2j I// Esc', 'put `//` in front of three lines', '在三行前面加上 `//`', '¦a();\nb();\nc();', '¦//a();\n//b();\n//c();', '<C-v>2jI//<Esc>'),
        demo('^ Ctrl-v j I# Esc', 'put `#` after the indent: `^` goes to the first letter of the line', '`#` 加在縮排後面：`^` 會移到這一行的第一個字母', '¦  a = 1\n  b = 2', '  ¦#a = 1\n  #b = 2', '^<C-v>jI#<Esc>'),
        demo(':2,4s/^/# /', 'put `# ` in front of lines 2 to 4. `:set number` shows the numbers', '在第 2 到第 4 行前面加上 `# `。`:set number` 會顯示行號', '¦one\ntwo\nthree\nfour', 'one\n# two\n# three\n¦# four'),
        demo(':2,3s#^#// #', 'the same with `// `: put another sign between the parts', '要加 `// ` 時，改用別的符號隔開', '¦one\ntwo\nthree', 'one\n// two\n¦// three'),
        demo(':%s/^/# /', 'every line in the file', '檔案裡的每一行', '¦one\ntwo', '# one\n¦# two'),
      ],
    },
    { p: T('While you type after `I`, only the first line changes. The other lines follow when you press Esc.', '按 `I` 打字的時候，只有第一行會變。按下 Esc，其他行才會跟著變。') },
    { p: T('You can also select the lines with `V` and type `:s/^/# /`. Vim puts `\'<,\'>` after the `:` by itself. Leave it there, it means the selected lines.', '也可以先用 `V` 選好幾行，再輸入 `:s/^/# /`。Vim 會自己在 `:` 後面加上 `\'<,\'>`，意思是選取的那幾行，留著就好。') },
    { p: T('Empty lines get the sign too. To skip them, use `:2,4s/^./# &/`.', '空行也會加上註解符號。想跳過空行，用 `:2,4s/^./# &/`。') },
    { h: T('Uncomment lines', '取消註解') },
    {
      rows: [
        demo('Ctrl-v 2j d', 'delete one column, for `#`', '刪掉一欄，適合 `#`', '¦#a\n#b\n#c', '¦a\nb\nc', '<C-v>2jd'),
        demo('Ctrl-v 2j l d', 'delete two columns, for `//`. If a space follows, press `l` twice', '刪掉兩欄，適合 `//`。後面還有空白的話，`l` 按兩次', '¦//a\n//b\n//c', '¦a\nb\nc', '<C-v>2jld'),
        demo(':2,4s/^# //', 'take `# ` off lines 2 to 4. Lines without it stay as they are', '拿掉第 2 到第 4 行開頭的 `# `，沒有的話那一行不會變', '¦one\n# two\nthree\n# four', 'one\ntwo\nthree\n¦four'),
        demo(':%s#^\\s*\\zs// \\?##', 'take `//` off every line, also after an indent', '拿掉每一行開頭的 `//`，前面有縮排也可以', '¦// a\n  //b\nc // d', 'a\n  ¦b\nc // d'),
      ],
    },
    { h: T('Indent lines', '縮排') },
    { p: T('How far one step goes is a setting. In these examples it is 2 spaces: `:set shiftwidth=2 expandtab`. Without it, Vim uses steps of 8 and puts in a Tab. What you set lasts until you close Vim.', '一次縮排多寬是設定出來的。下面的例子是 2 個空白：`:set shiftwidth=2 expandtab`。沒有設定的話，Vim 一次縮排 8 格，而且用的是 Tab。這個設定關掉 Vim 就沒了。') },
    {
      rows: [
        demo('>>', 'this line to the right', '這一行往右', '¦a\nb', '  ¦a\nb', ':set sw=2 et<CR>>>'),
        demo('<<', 'this line to the left', '這一行往左', '    ¦a\nb', '  ¦a\nb', ':set sw=2 et<CR><<'),
        demo('3>>', 'three lines, this one and the next two', '三行：這一行和下面兩行', '¦a\nb\nc', '  ¦a\n  b\n  c', ':set sw=2 et<CR>3>>'),
        demo('Vj>', 'the lines you select', '選取的那幾行', '¦a\nb\nc', '  ¦a\n  b\nc', ':set sw=2 et<CR>Vj>'),
        demo('Vj2>', 'the lines you select, two steps', '選取的那幾行，一次縮排兩層', '¦a\nb\nc', '    ¦a\n    b\nc', ':set sw=2 et<CR>Vj2>'),
        demo('>ip', 'this paragraph, up to the empty line', '這一段，到空行為止', '¦a\nb\n\nc', '  ¦a\n  b\n\nc', ':set sw=2 et<CR>>ip'),
        demo(':2,3>', 'lines 2 to 3', '第 2 到第 3 行', '¦a\nb\nc', 'a\n  b\n  ¦c', ':set sw=2 et<CR>:2,3><CR>'),
      ],
    },
    { p: T('The selection ends after `>`. Press `.` for one more step, or `gv` to select the same lines again.', '按了 `>` 之後，選取就結束了。要再縮排一層按 `.`，要選回同樣的幾行按 `gv`。') },
    { h: T('Let Vim find the right indent', '讓 Vim 自動排好縮排') },
    {
      rows: [
        demo('==', 'this line', '這一行', 'if (x) {\n¦a();\n}', 'if (x) {\n  ¦a();\n}', ':set sw=2 et<CR>=='),
        demo('=ip', 'this paragraph', '這一段', '¦if (x) {\na();\n    b();\n}', '¦if (x) {\n  a();\n  b();\n}', ':set sw=2 et<CR>=ip'),
        demo('gg=G', 'the whole file', '整個檔案', 'if (x) {\n¦a();\n    }', '¦if (x) {\n  a();\n}', ':set sw=2 et<CR>gg=G'),
      ],
    },
    { p: T('This works well for code with braces. In Python the indent is part of the meaning, so use `>` and `<` there. More about `ip` in [text objects](text-objects).', '有大括號的程式很適合這樣做。Python 的縮排會影響程式的意思，所以用 `>` 和 `<` 自己調整。`ip` 的說明在[文字物件](text-objects)。') },
    { h: T('When it does not work', '沒有成功的時候') },
    {
      cases: [
        [T('Only the first line changed', '只有第一行變了'), T('Leave with Esc, not with Ctrl-C. The bottom line must also say `-- VISUAL BLOCK --` before you press `I`: with `v` in place of Ctrl-v, only one line changes too.', '最後要按 Esc，不要按 Ctrl-C，不然其他行不會跟著變。另外，按 `I` 之前，畫面底下要寫著 `-- VISUAL BLOCK --`：如果按成 `v`，也只會改到一行。')],
        [T('Ctrl-v pastes', '按 Ctrl-v 變成貼上'), T('Your terminal uses this key itself. Press Ctrl-q, which does the same in Vim.', '這個鍵被終端機拿去用了。改按 Ctrl-q，在 Vim 裡的作用一樣。')],
        [T('`E486: Pattern not found`', '`E486: Pattern not found`'), T('None of the lines starts with what you typed. Look for an indent before the sign, or a missing space after it.', '沒有一行的開頭和你打的一樣。看看符號前面是不是有縮排，或後面少了一個空白。')],
        [T('The wrong lines changed', '改錯行了'), T('Press `u` once. All the lines go back together.', '按一次 `u`，所有行會一起復原。')],
      ],
    },
  ],
  level: 'shift-lines',
  practice: T('Chapter 15 of the game starts with `>>` and `<<`, then indents several lines at once. Chapter 24 teaches Ctrl-v and typing on many lines.', '遊戲第 15 章從 `>>` 和 `<<` 開始，接著一次縮排好幾行。第 24 章會教 Ctrl-v，還有同時在很多行打字。'),
};

/** The cheat sheet comes first: the game links to it, and it leads to the others. */
export const GUIDES: readonly Guide[] = [SHEET, EXIT, MOVE, UNDO, DELETE, COPY, REPLACE, OBJECTS, MANY_LINES];
