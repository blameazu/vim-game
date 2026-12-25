/**
 * What a player needs on the first day in a real editor. The rows were checked in Vim 9.1, Neovim 0.13
 * and VS Code with VSCodeVim 1.33 (stage 145). For the JetBrains editors only the documentation and the source
 * code of IdeaVim 2.50 were read. The page loads this file on its own, so both languages are written here.
 */
import type { Localized } from './types';

export type EditorId = 'vim' | 'nvim' | 'vscode' | 'jetbrains';
export const EDITORS: readonly { id: EditorId; name: string }[] = [
  { id: 'vim', name: 'Vim' },
  { id: 'nvim', name: 'Neovim' },
  { id: 'vscode', name: 'VS Code' },
  { id: 'jetbrains', name: 'JetBrains' },
];

const T = (en: string, zh: string): Localized => ({ en, 'zh-TW': zh });

/** One row: what to type or what the player sees, and what it means. */
export interface GuideRow {
  id: string;
  editors: readonly EditorId[];
  /** Shown only to players who learned one of these. */
  needs?: readonly string[];
  title: Localized;
  text: Localized;
}

const ALL: readonly EditorId[] = ['vim', 'nvim', 'vscode', 'jetbrains'];
const TERMINAL: readonly EditorId[] = ['vim', 'nvim'];
const WINDOW: readonly EditorId[] = ['vscode', 'jetbrains'];

/** Getting in and out, in the order it is needed. */
export const FIRST_STEPS: readonly GuideRow[] = [
  {
    id: 'get-vim',
    editors: ['vim'],
    title: T('Get it', '安裝'),
    text: T(
      'Type `vim --version` in a terminal first, because you may have it already. If not: `sudo apt install vim` on Ubuntu and Debian, `winget install vim.vim` on Windows.',
      '先在終端機輸入 `vim --version`，說不定已經有了。沒有的話：Ubuntu 和 Debian 用 `sudo apt install vim`，Windows 用 `winget install vim.vim`。',
    ),
  },
  {
    id: 'get-nvim',
    editors: ['nvim'],
    title: T('Get it', '安裝'),
    text: T(
      '`brew install neovim` on a Mac, `sudo apt install neovim` on Ubuntu and Debian, `winget install Neovim.Neovim` on Windows.',
      'Mac 用 `brew install neovim`，Ubuntu 和 Debian 用 `sudo apt install neovim`，Windows 用 `winget install Neovim.Neovim`。',
    ),
  },
  {
    id: 'get-vscode',
    editors: ['vscode'],
    title: T('Get it', '安裝'),
    text: T(
      'Install the extension called Vim, by vscodevim. From then on every file opens in Normal mode.',
      '安裝名稱叫 Vim、作者是 vscodevim 的擴充功能。之後每個檔案打開都是 Normal 模式。',
    ),
  },
  {
    id: 'get-jetbrains',
    editors: ['jetbrains'],
    title: T('Get it', '安裝'),
    text: T('For IntelliJ IDEA, PyCharm, WebStorm and the others: open Settings, then Plugins, and install IdeaVim. Start the editor again. From then on every file opens in Normal mode.', 'IntelliJ IDEA、PyCharm、WebStorm 等等都一樣：打開 Settings 的 Plugins，安裝 IdeaVim，再重新啟動編輯器。之後每個檔案打開都是 Normal 模式。'),
  },
  {
    id: 'open-vim',
    editors: ['vim'],
    title: T('Open a file', '打開檔案'),
    text: T('`vim notes.txt` in a terminal. A file that does not exist yet is created when you save.', '在終端機輸入 `vim notes.txt`。檔案還不存在也可以，存檔時就會建立。'),
  },
  {
    id: 'open-nvim',
    editors: ['nvim'],
    title: T('Open a file', '打開檔案'),
    text: T('`nvim notes.txt` in a terminal. A file that does not exist yet is created when you save.', '在終端機輸入 `nvim notes.txt`。檔案還不存在也可以，存檔時就會建立。'),
  },
  {
    id: 'save',
    editors: ALL,
    title: T('Save', '存檔'),
    text: T('`:w` and Enter. You stay in the file.', '`:w` 再按 Enter。存完還留在檔案裡。'),
  },
  {
    id: 'leave',
    editors: TERMINAL,
    title: T('Save and leave', '存檔並離開'),
    text: T('`:wq` and Enter, as in the game.', '`:wq` 再按 Enter，和遊戲裡一樣。'),
  },
  {
    id: 'leave-window',
    editors: WINDOW,
    title: T('Save and close the file', '存檔並關掉檔案'),
    text: T('`:wq` and Enter. Only this file closes, the editor stays open.', '`:wq` 再按 Enter。只會關掉這個檔案，編輯器還開著。'),
  },
  {
    id: 'leave-without',
    editors: ['vim', 'nvim', 'vscode'],
    title: T('Leave without saving', '不存檔離開'),
    text: T('`:q!` and Enter. Your changes since the last save are gone, so this is also the way out when everything went wrong.', '`:q!` 再按 Enter。上次存檔之後的修改都會消失，所以改到一團亂時，也可以這樣離開。'),
  },
  {
    id: 'leave-without-jetbrains',
    editors: ['jetbrains'],
    title: T('Close without saving', '不存檔關掉'),
    text: T('Does not work here. `:q!` closes the file, but the editor saves by itself. Take your changes back with `u` first.', '這裡做不到。`:q!` 會關掉檔案，但編輯器會自動存檔。不要的修改先按 `u` 復原。'),
  },
  {
    id: 'practice-vim',
    editors: ['vim'],
    title: T('A safe first file', '先拿練習檔試試'),
    text: T('Type `vimtutor` in a terminal. It opens a practice text, and nothing you do there can break a file of yours.', '在終端機輸入 `vimtutor`，會打開一份練習用的文字，怎麼改都不會弄壞你的檔案。'),
  },
  {
    id: 'practice-nvim',
    editors: ['nvim'],
    title: T('A safe first file', '先拿練習檔試試'),
    text: T('Open Neovim and type `:Tutor`. It is a practice text, and nothing you do there can break a file of yours.', '打開 Neovim，輸入 `:Tutor`，會打開一份練習用的文字，怎麼改都不會弄壞你的檔案。'),
  },
  {
    id: 'off-vscode',
    editors: ['vscode'],
    title: T('Take a break from Vim', '暫時不用 Vim'),
    text: T('Open the Command Palette and run `Vim: Toggle Vim Mode`. Run it again to come back.', '打開命令選擇區，執行 `Vim: Toggle Vim Mode`。再執行一次就回來。'),
  },
  {
    id: 'off-jetbrains',
    editors: ['jetbrains'],
    title: T('Take a break from Vim', '暫時不用 Vim'),
    text: T('Choose Vim in the Tools menu. Choose it again to come back.', '在 Tools 選單裡選 Vim。再選一次就回來。'),
  },
];

/** Where a real editor does not do what the game does. */
export const DIFFERENCES: readonly GuideRow[] = [
  {
    id: 'open-commands',
    editors: ALL,
    title: T('Every key does something', '每個鍵都有作用'),
    text: T('The game stops commands you have not learned. A real editor runs them. If the text changes in a way you did not want, press `u`.', '遊戲會擋下還沒教的指令，真正的編輯器會直接執行。文字變得不對時，按 `u` 復原。'),
  },
  {
    id: 'search-case',
    editors: ['vim', 'nvim', 'jetbrains'],
    needs: ['/', '?', ':%s', ':s'],
    title: T('Search sees capital letters', '搜尋會分大小寫'),
    text: T('Here `/name` finds Name too. A real editor finds only name, until you add the settings below.', '在遊戲裡，`/name` 也會找到 Name。真正的編輯器只會找到 name，加上下面的設定才會和遊戲一樣。'),
  },
  {
    id: 'highlight',
    editors: ['nvim'],
    needs: ['/', '?', '*', '#'],
    title: T('Matches stay marked', '找到的字會一直標著'),
    text: T('After a search every match keeps its color. Press Ctrl-L to clear it.', '搜尋之後，找到的字會一直有顏色。按 Ctrl-L 就會清掉。'),
  },
  {
    id: 'capital-y',
    editors: ['nvim'],
    needs: ['Y'],
    title: T('`Y` copies less', '`Y` 複製的範圍比較小'),
    text: T('In Neovim `Y` copies from the cursor to the end of the line. Use `yy` for the whole line, or the settings below.', 'Neovim 的 `Y` 只複製游標到行尾。要整行就用 `yy`，或加上下面的設定。'),
  },
  {
    id: 'indent-width',
    editors: TERMINAL,
    needs: ['>>', '<<', '>', '<', '=', '=='],
    title: T('Indents are wider', '縮排比較寬'),
    text: T('One step is 2 spaces in the game. Without settings, a real editor uses 8 columns, made with a tab.', '遊戲裡縮排一次是 2 個空白。真正的編輯器沒有設定時，一次是 8 格，而且用 Tab。'),
  },
  {
    id: 'format',
    editors: ['vscode'],
    needs: ['=', '=='],
    title: T('`=` asks VS Code', '`=` 會交給 VS Code'),
    text: T('It runs the formatter of VS Code on those lines, so it needs one for your language and can change more than the indent.', '它會用 VS Code 的格式化功能處理那幾行，所以你的程式語言要有格式化工具，而且改的可能不只縮排。'),
  },
  {
    id: 'global',
    editors: ['vscode'],
    needs: [':g', ':v'],
    title: T('No `:g` and `:v`', '沒有 `:g` 和 `:v`'),
    text: T('The extension does not have these two. `:%s`, `:sort` and `:norm` work.', '這個擴充功能沒有這兩個指令。`:%s`、`:sort` 和 `:norm` 都可以用。'),
  },
  {
    id: 'block-key',
    editors: TERMINAL,
    needs: ['<C-v>'],
    title: T('Ctrl-V may paste', 'Ctrl-V 可能變成貼上'),
    text: T('Some programs on Windows keep Ctrl-V for pasting. Ctrl-Q starts the same block selection.', '在 Windows 上，有些程式會把 Ctrl-V 拿去貼上。按 Ctrl-Q 一樣可以開始選取矩形。'),
  },
  {
    id: 'last-line',
    editors: WINDOW,
    needs: ['G'],
    title: T('An empty line at the end', '檔案最後多一行空行'),
    text: T('Most files show one more, empty line here, and `G` stops on it. Press `k` to reach the last line with text.', '大部分的檔案在這裡會多顯示一行空行，`G` 會停在那裡。按 `k` 就到最後一行文字。'),
  },
  {
    id: 'ctrl-vscode',
    editors: ['vscode'],
    title: T('Ctrl keys belong to Vim', 'Ctrl 鍵歸 Vim 用'),
    text: T('In Normal mode Ctrl-F does not open the search box, Ctrl-A does not select everything and Ctrl-V does not paste. Use `/` and `ggVG`, and paste in Insert mode. The settings below give Ctrl-F back.', '在 Normal 模式，Ctrl-F 不會打開搜尋框，Ctrl-A 不會全選，Ctrl-V 也不會貼上。可以改用 `/` 和 `ggVG`，貼上則先進 Insert 模式。下面的設定會把 Ctrl-F 還給 VS Code。'),
  },
  {
    id: 'ctrl-jetbrains',
    editors: ['jetbrains'],
    title: T('A message about a Ctrl key', '跳出 Ctrl 鍵的訊息'),
    text: T('Keys such as Ctrl-R and Ctrl-V mean something to Vim and to the editor. Vim gets them, and a message the first time lets you give the key back. Leave the ones you learned here with Vim. To change it later: Settings, Editor, Vim.', 'Ctrl-R、Ctrl-V 這些鍵，Vim 和編輯器都有用到。按下去會歸 Vim，第一次會跳出訊息，讓你把鍵還給編輯器。在這裡學過的就留給 Vim。之後要改，到 Settings 的 Editor、Vim。'),
  },
  {
    id: 'clipboard-vim',
    editors: ['vim'],
    needs: ['"+'],
    title: T('`"+` may be missing', '可能沒有 `"+`'),
    text: T('Type `:echo has("clipboard")`. 1 means that `"+` works. 0 means that this Vim was built without it; on Ubuntu and Debian the package `vim-gtk3` has it.', '輸入 `:echo has("clipboard")`。1 代表 `"+` 可以用，0 代表這個 Vim 沒有這個功能；在 Ubuntu 和 Debian 可以改裝 `vim-gtk3`。'),
  },
  {
    id: 'clipboard-nvim',
    editors: ['nvim'],
    needs: ['"+'],
    title: T('`"+` needs a helper on Linux', '在 Linux 上 `"+` 要多裝一個工具'),
    text: T('Install `wl-clipboard` or `xclip`. `:checkhealth` tells you if it works.', '安裝 `wl-clipboard` 或 `xclip`。用 `:checkhealth` 可以看有沒有成功。'),
  },
];

/**
 * Everyday commands that the game cannot teach (stage 108): the browser keeps the key for itself, or one short
 * text has nothing to scroll and no other file to go to.
 */
export const BEYOND: readonly GuideRow[] = [
  {
    id: 'scroll-here',
    editors: ALL,
    title: T('Bring this line to the middle: `zz`', '把這一行移到畫面中間：`zz`'),
    text: T(
      'For when you land at the edge of the screen, after a search or `G`, and want to see what is around. The text scrolls and the cursor stays on its letter. `zt` puts the line at the top, `zb` at the bottom.',
      '搜尋或按 `G` 之後，游標常常停在畫面邊緣，看不到前後文，這時就用它。文字會捲動，游標留在同一個字母上。`zt` 把這一行放到最上面，`zb` 放到最下面。',
    ),
  },
  {
    id: 'complete-word',
    editors: TERMINAL,
    title: T('Finish a long word: Ctrl-N while typing', '打字時補完長的字：Ctrl-N'),
    text: T(
      'For a name that is already in the file. Type its first letters in Insert mode, then press Ctrl-N, again for the next match. Keep typing to accept it.',
      '要打的名字檔案裡已經有了，就用它。在 Insert 模式先打前幾個字母，再按 Ctrl-N 就會補完；不是你要的就再按一次。繼續打字就是接受。',
    ),
  },
  {
    id: 'complete-word-window',
    editors: WINDOW,
    title: T('Pick a suggestion: Ctrl-N while typing', '打字時選提示：Ctrl-N'),
    text: T('When the suggestion box is open, Ctrl-N goes down in it and Ctrl-P goes up. Enter takes the marked one. Your hands stay on the letters.', '提示框打開時，Ctrl-N 往下選，Ctrl-P 往上選，Enter 用選到的那一個。手不用離開字母鍵。'),
  },
  {
    id: 'delete-word-typing',
    editors: ALL,
    title: T('Take back a word: Ctrl-W while typing', '打字時刪掉前一個字：Ctrl-W'),
    text: T(
      'For a word that came out wrong. Ctrl-W in Insert mode deletes the word before the cursor, and you go on typing. A browser closes the tab with this key, so learn it here only.',
      '剛打的字打錯了就用它。在 Insert 模式按 Ctrl-W，會刪掉游標左邊的那個字，然後繼續打。瀏覽器會用這個鍵關掉分頁，所以只能在真正的編輯器裡練。',
    ),
  },
  {
    id: 'other-file',
    editors: ALL,
    title: T('Open another file: `:e`', '打開另一個檔案：`:e`'),
    text: T('Save first with `:w`, then `:e todo.txt` and Enter. You do not leave the editor, and what you copied with `y` can be pasted there.', '先用 `:w` 存檔，再輸入 `:e todo.txt` 按 Enter。不用離開編輯器，用 `y` 複製的東西也能貼到那裡。'),
  },
  {
    id: 'back-to-file',
    editors: ['vim', 'nvim', 'jetbrains'],
    title: T('Back to the file before: Ctrl-^', '回到上一個檔案：Ctrl-^'),
    text: T('For work that goes back and forth between two files. Open both once with `:e`, then this key switches between them. On most keyboards it is Ctrl-6.', '要在兩個檔案之間來回時用。先用 `:e` 各打開一次，之後按這個鍵就會互相切換。在大部分鍵盤上就是 Ctrl-6。'),
  },
  {
    id: 'open-files',
    editors: ['vim', 'nvim', 'jetbrains'],
    title: T('A file you opened earlier: `:b`', '回到之前開過的檔案：`:b`'),
    text: T('With three files or more. `:ls` lists what is open. `:b` and a part of the name goes there: `:b todo`. A part is enough when only one file has it.', '開了三個以上的檔案時用。`:ls` 列出開過的檔案，`:b` 加上檔名的一部分就會過去，例如 `:b todo`。只要那一部分不會和別的檔案重複就行。'),
  },
  {
    id: 'file-under-cursor',
    editors: ['vim', 'nvim', 'vscode'],
    title: T('Open the file that is named here: `gf`', '打開游標上寫的檔案：`gf`'),
    text: T('For a path in the text, as in an import or a log. Put the cursor on it and press `gf`. Ctrl-O brings you back.', '文字裡寫著檔案路徑時用，例如 import 或 log。把游標移到路徑上再按 `gf`，就會打開那個檔案。Ctrl-O 可以回來。'),
  },
  {
    id: 'definition',
    editors: WINDOW,
    title: T('Where is this defined? Ctrl-]', '這個東西在哪裡定義？Ctrl-]'),
    text: T('With the cursor on a function name, it goes to the place that defines it, also in another file. The editor needs support for your language. Ctrl-O brings you back.', '游標在函式名稱上時，它會跳到定義的地方，在別的檔案也可以。編輯器要支援你的程式語言才行。Ctrl-O 可以回來。'),
  },
];

/** What the player sees when something odd happens, and the way out. */
export const TROUBLE: readonly GuideRow[] = [
  {
    id: 'lost',
    editors: ALL,
    title: T('You do not know what is going on', '不知道現在怎麼了'),
    text: T('Press Esc once or twice. You are in Normal mode again.', '按一兩次 Esc，就會回到 Normal 模式。'),
  },
  {
    id: 'ime',
    editors: ALL,
    title: T('Keys do nothing, or a box with characters opens', '按鍵沒反應，或跳出選字框'),
    text: T('Your keyboard is set to Chinese or another language with an input method. Switch to English before you use commands.', '輸入法還在中文。用指令之前先切換成英文。'),
  },
  {
    id: 'caps',
    editors: ALL,
    title: T('Lines join, or the cursor jumps far', '兩行黏在一起，或游標跳很遠'),
    text: T('Look at Caps Lock. `J` and `G` are not `j` and `g`. `u` takes the change back.', '看看 Caps Lock 是不是開著。`J` 和 `G` 跟 `j` 和 `g` 不一樣。按 `u` 復原。'),
  },
  {
    id: 'recording',
    editors: ALL,
    title: T('`recording @a`', '`recording @a`'),
    text: T('You pressed `q` and a letter, and now every key is recorded. Press `q` to stop.', '你按到了 `q` 和一個字母，現在每個鍵都會被錄下來。再按 `q` 就停止。'),
  },
  {
    id: 'e37',
    editors: TERMINAL,
    title: T('`E37: No write since last change`', '`E37: No write since last change`'),
    text: T('You tried to leave with unsaved changes. `:wq` keeps them, `:q!` throws them away.', '你還有修改沒存檔就要離開。`:wq` 會留下修改，`:q!` 會丟掉。'),
  },
  {
    id: 'e32',
    editors: TERMINAL,
    title: T('`E32: No file name`', '`E32: No file name`'),
    text: T('You opened the editor without a file. Save with a name: `:w notes.txt`.', '你打開編輯器時沒有指定檔案。存檔時加上名字：`:w notes.txt`。'),
  },
  {
    id: 'command-window',
    editors: TERMINAL,
    title: T('A list of your earlier commands: `[Command Line]`', '出現一排舊指令：`[Command Line]`'),
    text: T('You typed `q:` and not `:q`. Close the list with `:q`.', '你把 `:q` 打成了 `q:`。用 `:q` 關掉這個視窗。'),
  },
  {
    id: 'suspended',
    editors: TERMINAL,
    title: T('The editor is gone and the terminal says `Stopped`', '編輯器不見了，終端機寫著 `Stopped`'),
    text: T('You pressed Ctrl-Z, and it waits in the background. Type `fg` and press Enter to get it back.', '你按到了 Ctrl-Z，它還在背景等你。輸入 `fg` 再按 Enter 就會回來。'),
  },
  {
    id: 'swap',
    editors: TERMINAL,
    title: T('`Swap file … already exists!`', '`Swap file … already exists!`'),
    text: T('The editor crashed last time, or Vim has the file open in another window. Press `q` and look for that window. After a crash, open the file again, press `r` to get your unsaved text back, and save it.', '上次編輯器當掉了，或是 Vim 在另一個視窗開著這個檔案。先按 `q` 離開，找找另一個視窗。如果是當掉，再打開一次，按 `r` 救回還沒存的內容，然後存檔。'),
  },
  {
    id: 'git',
    editors: TERMINAL,
    title: T('`git commit` opened Vim', '`git commit` 打開了 Vim'),
    text: T('Press `i`, type the message, press Esc, then `:wq`. To stop the commit, type `:cq`.', '按 `i` 打訊息，按 Esc，再 `:wq`。不想 commit 了就輸入 `:cq`。'),
  },
  {
    id: 'mac-repeat',
    editors: ['vscode'],
    title: T('On a Mac, holding `j` moves only once', '在 Mac 按住 `j` 只會動一次'),
    text: T('Run this in a terminal, log out of the Mac and in again: `defaults write com.microsoft.VSCode ApplePressAndHoldEnabled -bool false`', '在終端機執行這一行，再登出 Mac 重新登入：`defaults write com.microsoft.VSCode ApplePressAndHoldEnabled -bool false`'),
  },
];

/** The rows for one editor. What a player has not learned yet is left out. */
export function rowsFor(rows: readonly GuideRow[], editor: EditorId, learned: ReadonlySet<string>): GuideRow[] {
  return rows.filter((r) => r.editors.includes(editor) && (!r.needs || r.needs.some((c) => learned.has(c))));
}

export interface StarterConfig {
  /** Where the file belongs. */
  file: Localized;
  why: Localized;
  text: string;
}

/**
 * A short settings file. With the one for Vim or Neovim every path of the game ends the same there
 * (`npx vite-node scripts/compare-vim.ts starter`).
 */
export const STARTER: Record<EditorId, StarterConfig> = {
  vim: {
    file: T('`~/.vimrc`, or `_vimrc` in your user folder on Windows', '`~/.vimrc`；Windows 是使用者資料夾裡的 `_vimrc`'),
    why: T(
      'With these lines Vim does what you know from the game. Keep the first two: a settings file of your own turns off the friendly defaults of Vim, and they bring them back.',
      '有了這幾行，Vim 就會和遊戲裡一樣。最前面兩行要留著：自己建立設定檔之後，Vim 原本給新手的預設會關掉，這兩行會把它們打開。',
    ),
    text: `unlet! skip_defaults_vim
source $VIMRUNTIME/defaults.vim

" Line numbers
set number
" /name finds Name too, /Name finds only Name
set ignorecase smartcase
" One indent is 2 spaces, and new lines keep the indent
set expandtab shiftwidth=2 softtabstop=2 autoindent
`,
  },
  nvim: {
    file: T('`~/.config/nvim/init.vim`, or `~/AppData/Local/nvim/init.vim` on Windows', '`~/.config/nvim/init.vim`；Windows 是 `~/AppData/Local/nvim/init.vim`'),
    why: T('Neovim starts with good defaults. These lines make the rest work as in the game.', 'Neovim 的預設已經很好用。這幾行讓剩下的部分和遊戲一樣。'),
    text: `" Line numbers
set number
" /name finds Name too, /Name finds only Name
set ignorecase smartcase
" One indent is 2 spaces
set expandtab shiftwidth=2 softtabstop=2
" G and Ctrl-D go to the first letter of the line
set startofline
" Y copies the whole line, as in Vim
nnoremap Y yy
`,
  },
  vscode: {
    file: T('`settings.json` (Command Palette: `Preferences: Open User Settings (JSON)`)', '`settings.json`（命令選擇區：`Preferences: Open User Settings (JSON)`）'),
    why: T('The extension already searches as the game does. These lines set the indent and give Ctrl-F back to VS Code. Put them inside the outer braces.', '這個擴充功能的搜尋本來就和遊戲一樣。這幾行設定縮排，並把 Ctrl-F 還給 VS Code。請放在最外層的大括號裡面。'),
    text: `"editor.tabSize": 2,
"editor.insertSpaces": true,
"vim.handleKeys": {
  "<C-f>": false
}
`,
  },
  jetbrains: {
    file: T('`~/.ideavimrc`, or `_ideavimrc` in your user folder on Windows', '`~/.ideavimrc`；Windows 是使用者資料夾裡的 `_ideavimrc`'),
    why: T('The indent comes from the editor itself. These lines make the search work as in the game and give Ctrl-F back to the editor.', '縮排由編輯器自己決定。這幾行讓搜尋和遊戲一樣，並把 Ctrl-F 還給編輯器。'),
    text: `" Line numbers
set number
" /name finds Name too, /Name finds only Name
set ignorecase smartcase
" Show the match while you type it
set incsearch
" Ctrl-F searches as in the editor
sethandler <C-F> a:ide
`,
  },
};
