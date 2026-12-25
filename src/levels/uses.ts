/**
 * The words in each teaching level that say when someone would reach for its command, and what they would do without
 * it (stage 137). Asking readers did not find this out: they thought of a reason themselves when the text gave none.
 * Only the tests load this file: uses.test.ts fails when a level has no such words, or when a rewrite took them out.
 *
 * To mark a level: copy the words as the player reads them. `when` is a situation, in the text shown before playing,
 * and names no command. `instead` is the slower or clumsier way, there or in the text after the level. If there are
 * no words to copy, change the level.
 */
export interface Use {
  /** English, Chinese. */
  when: readonly [string, string];
  instead?: readonly [string, string];
}

/** The first commands of all: the player knows no other way yet. */
export const NOTHING_BEFORE: ReadonlySet<string> = new Set(['survive-insert', 'survive-x', 'survive-wq']);

export const USES: Readonly<Record<string, Use>> = {
  'survive-insert': { when: ['To write something', '想打字'] },
  'survive-x': { when: ['When you typed too much', '多打了幾個字母'] },
  'survive-undo': { when: ['most of this line is gone', '這行被刪掉一大半'], instead: ['You could type the line again', '整行重打也可以'] },
  'survive-wq': { when: ['To save a file and close it', '要存檔並離開'] },
  'move-hjkl': { when: ['To move the cursor', '要移動游標'], instead: ['what the arrow keys do', '和方向鍵一樣'] },
  'move-w-b': { when: ['the place is a few words away', '要去的地方隔了幾個字'], instead: ['One letter at a time is slow', '一次走一個字母太慢了'] },
  'move-e': { when: ['you need the last letter of a word', '目標在字的最後一個字母時'], instead: ['`w` goes past it', '用 `w` 會走過頭'] },
  'move-0-dollar': { when: ['a line is long', '行很長時'], instead: ['walk along it', '一格一格走'] },
  'move-caret': { when: ['To get to the first letter', '要到這行的第一個字母'], instead: ['`0` lands on a space', '按 `0` 會停在最前面的空白上'] },
  'find-f': { when: ['you can see the letter you want', '看到要去的字母'], instead: ['w would need many more', '比一直按 w 快'] },
  'till-t': { when: ['you want to stop just before a comma', '想停在逗號前一格'], instead: ['`f` goes one step too far', '用 `f` 會多走一格'] },
  'repeat-find': { when: ['stops at the wrong one', '停下來的不是你要的那個'], instead: ['type it again', '不用再打'] },
  'counts': { when: ['To go five lines down', '要往下五行'], instead: ['press `j` five times', '按五次 `j`'] },
  'file-edges': { when: ['To get to the last line of a file', '要到檔案最後一行'], instead: ['Holding down j', '按住 j'] },
  'paragraphs': { when: ['a file is long', '檔案很長時'], instead: ['`j` takes forever', '`j` 太慢了'] },
  'match-percent': { when: ['To see where a bracket closes', '想知道這個括號在哪裡結束'], instead: ['count brackets', '自己數括號'] },
  'search': { when: ['you know a word in the place you want to go', '你記得那裡有什麼字'], instead: ['line by line', '一行一行走'] },
  'append-a': { when: ['the end of a word is missing', '字尾漏了字母'], instead: ['i cannot type after the last letter', 'i 只能打在游標前面'] },
  'open-o': { when: ['To add a line', '要多加一行'], instead: ['go to the line end and press Enter', '先走到行尾再按 Enter'] },
  'replace-r': { when: ['when only one is wrong', '只錯一個字母'], instead: ['there is no Esc', '不用按 Esc'] },
  'delete-dd': { when: ['a whole line has to go', '整行都不要了'], instead: ['x would need one key for every letter', '這行有幾個字母就要按幾次'] },
  'edit-redo': { when: ['the two lines you just typed are gone', '剛打好的兩行不見了'], instead: ['typing it all again', '重打'] },
  'op-delete': { when: ['To delete more', '要刪更多'], instead: ['`x` takes only one letter', '`x` 一次只刪一個字母'] },
  'op-change': { when: ['To put another word in place of this one', '想把字換成別的'], instead: ['dw and i would also delete the space', '用 dw 再 i，會連後面的空白也刪掉'] },
  'op-yank': { when: ['Need another line that is almost the same?', '還要一行差不多的？'], instead: ['type it again', '重打'] },
  'obj-word': { when: ['the cursor is in the middle of a word', '游標在字的中間時'], instead: ['`cw` changes only the rest of it', '`cw` 只會改掉後半'] },
  'obj-quote': { when: ['To change the text between quotes', '想換掉引號裡的文字'], instead: ['cw would take it word by word', '用 cw 要一個字一個字改'] },
  'obj-paren': { when: ['To give a function new arguments', '函式的參數要換掉'], instead: ['changing them one by one', '一個一個改'] },
  'obj-paragraph': { when: ['This function can go', '這個函式不要了'], instead: ['go to its first line and count', '得先回到第一行，再數有幾行'] },
  'dot-repeat': { when: ['another place needs the same change', '別的地方也要這樣改'], instead: ['dd every time', '每次都 dd'] },
  'word-W-B': { when: ['a path or a link is in the way', '碰到路徑或網址時'], instead: ['`w` stops at every dot and slash', '`w` 每個點、每條斜線都要停'] },
  'word-E': { when: ['To reach the end of an email address', '要到電子郵件地址的結尾'], instead: ['`e` would stop at every dot', '用 `e` 的話，每個點都會停'] },
  'line-I': { when: ['To add something at the start of a line', '要在行首加東西'], instead: ['No ^ and then i', '不用先按 ^ 再按 i'] },
  'line-D-C': { when: ['the rest of the line has to go', '這行後面都不要了'], instead: ['`d$` and `c$` with one key less', '`d$` 和 `c$`，少按一鍵'] },
  'line-J': { when: ['a sentence is broken over several lines', '一句話斷成好幾行'], instead: ['By hand you would delete the line break', '要刪換行、刪縮排'] },
  'line-tilde': { when: ['only the case is wrong', '只有大小寫錯了'], instead: ['With r you would have to type the letter again', '還得把字母再打一次'] },
  'sub-s': { when: ['the word to change is far along the line', '要改的字在這行很後面'], instead: ['Going there and using cw', '走過去用 cw'] },
  'sub-all': { when: ['a word has to change in the whole file', '整個檔案都要換'], instead: ['Without % you would run :s on each line', '每一行都要打一次 :s'] },
  'macro-q': { when: ['every line needs a few changes', '每行都要改好幾個地方時'], instead: ['it remembers only one', '它只記得一次修改'] },
  'visual-v': { when: ['it is hard to say in one motion what to delete', '要從這行中間刪到下一行中間'], instead: ['hard to say in one motion', '很難用一個移動指令剛好抓到'] },
  'visual-line': { when: ['To copy a few whole lines', '要複製好幾行'], instead: ['counting', '先數幾行'] },
  'star': { when: ['To see where else a name is used', '想知道這個名字還用在哪裡'], instead: ['type the name yourself', '自己把名字打一次'] },
  'hash': { when: ['To look for a name further up', '想往上找這個名字'], instead: ['scrolling up', '捲上去慢慢看'] },
  'inner-brackets': { when: ['To empty an object', '要清空大括號'], instead: ['look for where the brackets open or close', '去找括號從哪裡開始'] },
  'shift-lines': { when: ['a line needs more indent', '這行縮排不夠'], instead: ['go to the line start, type spaces and press Esc', '要到行首、打空白，再按 Esc'] },
  'shift-motion': { when: ['a whole paragraph is indented too far', '整段都縮太多時'], instead: ['press `<<` on each line', '一行一行按 `<<`'] },
  'case-word': { when: ['To write a constant in capitals', '想把常數的名字改成大寫'], instead: ['retyping', '重打'] },
  'case-line': { when: ['a whole line is in the wrong case', '整行大小寫都不對時'], instead: ['`~` would make you count the letters', '用 `~` 還要數有幾個字母'] },
  'mark-delete': { when: ['To delete a long stretch', '要刪很長一段'], instead: ['counting lines', '數行數'] },
  'register-zero': { when: ['you paste over a selection', '你選一個字、貼上去蓋掉它'], instead: ['gives you the text you replaced, not your copy', '會貼出剛蓋掉的字，不是你複製的'] },
  'global-delete': { when: ['the lines to delete are all over the file', '要刪的行到處都是'], instead: ['find these four one by one', '自己一行一行找'] },
  'quick-cc': { when: ['a whole line has to be written again', '整行都要重寫'], instead: ['0 and C would delete the indent too', '會連縮排一起刪掉'] },
  'search-back': { when: ['what you want is above the cursor', '要找的文字在上面'], instead: ['`/` would go down first', '用 `/` 會先往下找'] },
  'cgn-dot': { when: ['the same word has to change in several places', '同一個字在好幾個地方都要改成一樣的'], instead: ['With `cw` it would be `n` and `.` every time', '用 `cw` 的話，每次都要按 `n` 再按 `.`'] },
  'obj-around': { when: ['To delete a string with its quotes', '字串連引號都不要了'], instead: ['`di"` would leave the quotes', '用 `di"` 會留下引號'] },
  'obj-brackets': { when: ['This table no longer needs the sizes', '這張表不用寫長度了'], instead: ['If the brackets should stay, use di(', '括號要留著的時候，才用 di('] },
  'obj-ap': { when: ['To move a whole function', '要搬動整個函式'], instead: ['After dip you would have to add an empty line', '貼完還要自己補空行'] },
  'obj-tick': { when: ['To change text between backticks', '要換裡面的文字'], instead: ['go there first', '先走過去'] },
  'obj-angle': { when: ['To change the types', '想換掉'], instead: ['changing them one by one', '一個一個改'] },
  'ex-norm': { when: ['every line needs the same small edit', '每一行都要做同樣的小修改時'], instead: ['press `.` on each one', '用 `.` 得一行一行按'] },
  'ex-sort': { when: ['To put a list in order', '要把清單照字母順序排'], instead: ['With dd and p', '自己用 dd 和 p 搬'] },
  'move-ge': { when: ['To add something to the word before', '要在前一個字後面補東西'], instead: ['they take three keys', '要按三次'] },
  'move-plus-minus': { when: ['When you work down line by line', '一行一行往下改時'], instead: ['j and ^ get there too', '用 j 再 ^ 也到得了'] },
  'move-column': { when: ['Error messages often give a line and a column', '錯誤訊息常常會寫行和欄'], instead: ['counting letters', '自己數'] },
  'tool-x-s': { when: ['stops one letter after the typo', '停在錯字後面一格時'], instead: ['go back first', '先退回去'] },
  'tool-y': { when: ['you need the same line in several places', '同一行要貼好幾個地方'], instead: ['`yy` in one key', '比 `yy` 少一鍵'] },
  'tool-g-tilde': { when: ['you typed a line with Caps Lock on', '大寫鎖定沒關就打了一行'], instead: ['For ~ you would have to count the letters', '用 ~ 就得數字母'] },
  'again-at-colon': { when: ['the next line needs', '要在下一行再用剛打的'], instead: ['`.` does not repeat those', '`.` 不會重複這種指令'] },
  'again-count-dot': { when: ['the next place has more words to change', '下一個地方要改的字更多時'], instead: ['typing none a second time', '再打一次 none'] },
  'ctrl-number': { when: ['To add 1 to a number', '數字要加 1'], instead: ['go to the number', '先走到數字上'] },
  'ctrl-block': { when: ['every line starts with quote marks that have to go', '每行開頭都有引用符號要刪'], instead: ['line by line', '一行一行刪'] },
  'ctrl-half-screen': { when: ['a file is longer than the window', '檔案比視窗長時'], instead: ['`j` is slow', '用 `j` 太慢'] },
  'jump-back': { when: ['you go somewhere only to look', '有時候只是跳去看一眼'], instead: ['remember which line you were on', '自己記剛才在第幾行'] },
  'jump-forward': { when: ['you went back too far', '退過頭了'], instead: ['type its line number again', '再打一次行號'] },
  'go-definition': { when: ['To see where a value is set', '想知道這個值是在哪裡設定的'], instead: ['# would stop at every use on the way', '每個用到的地方都會停'] },
  'jump-typing': { when: ['You were typing on line 3', '你剛才在第 3 行打到'], instead: ['<C-o> only knows jumps', '<C-o> 只記得跳躍'] },
  'jump-changes': { when: ['You just changed three numbers', '你剛才改了三個數字'], instead: ['Looking for them yourself', '自己找'] },
  'tag-inside': { when: ['To change the text of a heading or a link', '標題或連結的文字要換掉'], instead: ['go to the start of the text first', '先走到文字的開頭'] },
  'tag-around': { when: ['To delete a whole link', '整個連結都不要了'], instead: ['`dit` would leave the tags', '用 `dit` 會留下標籤'] },
  'insert-paste': { when: ['You are typing, and now you need your copy', '打字打到一半要貼東西時'], instead: ['Skip Esc and `p`', '按 Esc 再 `p`'] },
  'insert-wrap': { when: ['To put round( ) around a sum', '想在算式外面包一層'], instead: ['type the sum again', '重打算式'] },
  'insert-restart': { when: ['a line goes wrong while you type', '字打到一半發現整行不對'], instead: ['Holding down Backspace', '一直按 Backspace'] },
  'replace-ask': { when: ['only some of the matches should change', '只有一部分要改'], instead: ['"planet" would become "tripet"', 'planet 會變成 tripet'] },
  'select-replace': { when: ['only a few lines should change', '只有幾行要改'], instead: [':%s would change those too', '用 :%s 會連最後一行的逗號也改掉'] },
  'select-sort': { when: ['To sort only some of the lines', '只想排其中幾行'], instead: [':sort alone would sort the whole file', '直接 :sort 會排整個檔案'] },
  'indent-line': { when: ['a line has the wrong indent', '這行縮排跑掉了'], instead: ['With >> and << you would have to count the steps', '用 >> 和 << 就要自己數移幾次'] },
  'indent-block': { when: ['the indent of a whole function is a mess', '整個函式的縮排都亂了'], instead: ['== would do them one at a time', '用 == 就要一行一行按'] },
  'clip-paste': { when: ['you copied something in the browser', '想貼在瀏覽器複製的文字'], instead: ['`p` does not paste it', '用 `p` 貼不出來'] },
  'clip-typing': { when: ['you need the clipboard while you are typing', '要貼別的程式複製來的東西時'], instead: ['leave Insert mode', '離開 Insert 模式'] },
  'select-again': { when: ['To replace something else in the same lines', '同樣這幾行還要再改一次'], instead: ['select the five lines a second time', '又要重新選一次'] },
};

/**
 * How a sentence about a situation begins or ends. "`gn` is the next match" is none, and "This is useful" is not either.
 * The list is wide on purpose: when every level opened with "Is it like this?", readers took the texts for a machine's.
 */
const SITUATION = [
  /\?$|^(?:To|When|If|Sometimes|Often|Someone|Oops|After you|You (?:are|were|just|pressed)|This (?:function|table)|Error messages often)\b|\b(?:when|if) (?:you|the|a|only)\b|^Use § (?:when|to)\b/,
  /？$|^(?:要|想|如果|有時候|有人|你剛才|你多按|你選|糟糕|這個函式|這張表|字打到)|常常|時(?:候)?，|的話，|^[^§]{4,}，(?:就|過去|不用|§|(?:先|按|用|輸入) ?§)/,
] as const;

const codeless = (text: string): string => text.replace(/`` .*? ``|`[^`]*`/g, '§');

/** The sentences that name a situation. `language` is 0 for English, 1 for Chinese. */
export const situations = (text: readonly string[], language: 0 | 1): string[] =>
  text
    .flatMap((t) => codeless(t).split(language === 0 ? /(?<=[.?!])\s+/ : /(?<=[。？！])/))
    .filter((s) => SITUATION[language].test(s.trim()));

/** What is missing in one language of a level: nothing when both marks are there. */
export function missingUse(id: string, before: readonly string[], after: string, use: Use | undefined, language: 0 | 1): string[] {
  if (!use) return ['no words marked'];
  const when = use.when[language];
  const instead = use.instead?.[language];
  const missing: string[] = [];
  if (when.includes('`')) missing.push(`"${when}" names a command, not a situation`);
  else if (!situations(before, language).some((s) => s.includes(when))) missing.push(`no sentence about a situation has "${when}"`);
  if (instead === undefined ? !NOTHING_BEFORE.has(id) : ![...before, after].some((t) => t.includes(instead))) missing.push(`the other way is not there: "${instead ?? ''}"`);
  return missing;
}
