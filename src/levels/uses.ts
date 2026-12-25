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
  'survive-insert': { when: ['To write something', '想打字的時候'] },
  'survive-x': { when: ['One letter too many?', '多打了一個？'] },
  'survive-undo': { when: ['Someone deleted most of this line', '有人把這行大部分都刪掉了'], instead: ['Do not type it again', '不要重打一遍'] },
  'survive-wq': { when: ['To save and close a file', '要存檔並關閉檔案'] },
  'move-hjkl': { when: ['To move the cursor', '要移動游標'], instead: ['what the arrow keys do', '和方向鍵一樣'] },
  'move-w-b': { when: ['The place is a few words away?', '要去的地方隔了幾個字？'], instead: ['Moving one letter at a time is slow', '一次走一個字母很慢'] },
  'move-e': { when: ['you need the last letter of a word', '你要到一個字的最後一個字母'], instead: ['`w` goes past it', '用 `w` 會走過頭'] },
  'move-0-dollar': { when: ['A long line', '這行很長'], instead: ['walk to its end', '一格一格走'] },
  'move-caret': { when: ['you want its first letter', '你要到第一個字母'], instead: ['`0` goes to the very start', '`0` 會到一行的最前面'] },
  'find-f': { when: ['You see the letter you want to reach?', '想跳到這行的某個字母？'], instead: ['going word by word', '一個字一個字走'] },
  'till-t': { when: ['You want to stop just before a comma', '想停在逗號的前一格'], instead: ['`f` would land on it', '用 `f` 卻會停在逗號上'] },
  'repeat-find': { when: ['If it stops at the wrong one', '停下來的不是你要的那一個'], instead: ['type the letter again', '再打一次字母'] },
  'counts': { when: ['The place is five lines down?', '要往下五行？'], instead: ['Pressing `j` again and again is slow', '一直按 `j` 很慢'] },
  'file-edges': { when: ['You want the top or the bottom of the file?', '要到檔案的最上面或最下面？'], instead: ['going down line by line', '一行一行走'] },
  'paragraphs': { when: ['A long file', '檔案很長'], instead: ['`j` is too slow', '用 `j` 太慢'] },
  'match-percent': { when: ['Where does this bracket close?', '想知道這個括號到哪裡結束？'], instead: ['look for it', '自己找'] },
  'search': { when: ['The place is far away, but you know what it says there?', '要去的地方很遠，但你知道那裡寫了什麼？'], instead: ['go line by line', '一行一行走'] },
  'append-a': { when: ['Something is missing at the end of a word?', '字尾少了東西？'], instead: ['moving there first', '先走過去'] },
  'open-o': { when: ['You need one more line?', '要多加一行？'], instead: ['go to the end of the line first', '先走到行尾'] },
  'replace-r': { when: ['One wrong letter?', '只錯一個字母？'], instead: ['there is no Esc to press', '不用按 Esc'] },
  'delete-dd': { when: ['The whole line has to go?', '整行都不要了？'], instead: ['letter by letter', '一個字母一個字母刪'] },
  'edit-redo': { when: ['two lines are gone', '剛打好的兩行不見了'], instead: ['type them again', '重打'] },
  'op-delete': { when: ['More than one letter has to go?', '要刪的不只一個字母？'], instead: ['`x` takes one at a time', '`x` 一次只刪一個'] },
  'op-change': { when: ['To replace some text with something else', '想把文字換成別的'], instead: ['the work of `d` and `i`', '先 `d` 再 `i`'] },
  'op-yank': { when: ['the same thing twice?', '同樣的內容還要用一次？'], instead: ['type the same thing', '重打'] },
  'obj-word': { when: ['To replace a word', '要換掉一個字'], instead: ['going to its start', '先走到字的開頭'] },
  'obj-quote': { when: ['The text between quotes has to change?', '引號裡的文字要換掉？'], instead: ['`cw` would take it word by word', '用 `cw` 得一個字一個字改'] },
  'obj-paren': { when: ['The arguments of a function have to change?', '函式的參數要換掉？'], instead: ['go to the first one, or count them', '先走到第一個參數，也不用數有幾個'] },
  'obj-paragraph': { when: ['A whole paragraph has to go', '整段都不要了'], instead: ['With `dd` you would have to count its lines', '用 `dd` 還得先數有幾行'] },
  'dot-repeat': { when: ['The same change again in another place?', '別的地方也要做一樣的修改？'], instead: ['type it again', '整個重打'] },
  'word-W-B': { when: ['A path or a link is in the way?', '要越過一個路徑或網址？'], instead: ['`w` stops at every dot, slash and dash', '`w` 碰到每個點、斜線、連字號都會停'] },
  'word-E': { when: ['You want the end of an email address or a version number?', '要到電子郵件地址或版本號的結尾？'], instead: ['`e` stops at every dot in it', '`e` 會在每個點停下來'] },
  'line-I': { when: ['Something is missing at the start of the line?', '行首少了東西？'], instead: ['With `^` and `i` it takes two keys', '用 `^` 再 `i` 要兩鍵'] },
  'line-D-C': { when: ['The rest of the line has to go?', '這行後面的都不要了？'], instead: ['short for `d$` and `c$`', '`d$` 和 `c$` 的簡寫'] },
  'line-J': { when: ['A sentence is spread over several lines?', '一句話被拆成好幾行？'], instead: ['delete them yourself', '自己刪'] },
  'line-tilde': { when: ['Only the case is wrong?', '只有大小寫打錯？'], instead: ['type the letter again', '重打'] },
  'sub-s': { when: ['A word far along this line has to change?', '這一行很後面有個字要換？'], instead: ['walk to the word', '走到那個字'] },
  'sub-all': { when: ['The same text has to change on many lines?', '很多行都有同樣的文字要換？'], instead: ['go to each one', '一行一行改'] },
  'macro-q': { when: ['Do many lines need the same few changes?', '很多行都要做同樣的一串修改時'], instead: ['`.` repeats only one change', '它只重複一次修改'] },
  'visual-v': { when: ['Hard to say in one motion what to delete?', '要刪的範圍很難用一個移動指令說清楚時'], instead: ['in one motion', '用一個移動指令'] },
  'visual-line': { when: ['You want to copy a few whole lines?', '要複製好幾整行？'], instead: ['have to count', '先數有幾行'] },
  'star': { when: ['Where else is this name used?', '想知道這個名字還用在哪裡？'], instead: ['type it', '自己打字'] },
  'hash': { when: ['Want to see where a name was set, further up?', '想往上找這個名字是在哪裡設定的？'], instead: ['scrolling', '捲動畫面'] },
  'inner-brackets': { when: ['An object or a list has to be emptied or filled again?', '物件或清單要清空，或換成別的內容？'], instead: ['look for the start or the end', '去找開頭和結尾'] },
  'shift-lines': { when: ['The indent is too small or too big?', '縮排太少或太多？'], instead: ['going to the line start and leaving Insert mode', '要先到行首，打完還要離開 Insert 模式'] },
  'shift-motion': { when: ['Are several lines indented too far, or not far enough?', '好幾行都縮排太多或太少？'], instead: ['`<<` takes one line at a time', '`<<` 一次只移一行'] },
  'case-word': { when: ['A name has to be all capitals, like a constant?', '名稱要全部大寫，像常數那樣？'], instead: ['type the word again', '把字重打一遍'] },
  'case-line': { when: ['A whole line in the wrong case?', '整行的大小寫都不對？'], instead: ['For `~` you would have to count the letters', '用 `~` 還得數有幾個字母'] },
  'mark-delete': { when: ['To delete many lines', '要刪很長的一段'], instead: ['counting them', '數行數'] },
  'register-zero': { when: ['Did you paste over a selection', '貼上去蓋掉了選取的文字'], instead: ['the next `p` pastes that, not your copy', '下一次 `p` 貼出的是它，不是你複製的'] },
  'global-delete': { when: ['The lines to delete are all over the file?', '要刪的行散在檔案各處時'], instead: ['look for them one by one', '一行一行找'] },
  'quick-cc': { when: ['When the whole line has to be written again', '整行都要重寫時'], instead: ['which `0` and `C` would delete', '用 `0` 再 `C` 就會不見'] },
  'search-back': { when: ['What you want is above the cursor?', '要找的文字在游標上面？'], instead: ['`/` would go down first', '`/` 會先往下找'] },
  'cgn-dot': { when: ['when the same word needs the same change in several places', '同一個字要在好幾個地方改成一樣的內容時'], instead: ['With `cw` you need `n` and `.` every time', '用 `cw` 的話，每次都要按 `n` 再按 `.`'] },
  'obj-around': { when: ['The whole string has to go, quotes too?', '整個字串連引號都不要？'], instead: ['`di"` would leave the quotes behind', '用 `di"` 會留下引號'] },
  'obj-brackets': { when: ['the brackets have to go too', '連括號也要拿掉'], instead: ['di( would leave an empty pair behind', 'di( 會留下一對空括號'] },
  'obj-ap': { when: ['To move a whole function', '要搬動整個函式時'], instead: ['`dip` would leave it behind', '用 `dip` 會把它留下'] },
  'obj-tick': { when: ['The text between backticks has to change', '反引號裡的文字要換掉'], instead: ['go there first', '先走過去'] },
  'obj-angle': { when: ['To change the types', '想換掉'], instead: ['change the types one by one', '一個一個改'] },
  'ex-norm': { when: ['When every line needs the same small edit', '每一行都要做同樣的小修改時'], instead: ['press `.` on each', '一行一行按 `.`'] },
  'ex-sort': { when: ['A list should go from A to Z?', '清單要照順序排？'], instead: ['move lines one by one', '一行一行搬'] },
  'move-ge': { when: ['Gone one word too far?', '多走了一個字？'], instead: ['With `b` and `e` it takes three', '用 `b` 和 `e` 要三次'] },
  'move-plus-minus': { when: ['To start at the first letter of the next line', '要到下一行的第一個字母'], instead: ['With `j` and `^` it takes two keys', '用 `j` 再 `^` 要兩鍵'] },
  'move-column': { when: ['An error message gives a line and a column?', '錯誤訊息給了行和欄？'], instead: ['count letters', '自己數'] },
  'tool-x-s': { when: ['land on the letter after a typo?', '停在錯字的後面？'], instead: ['go back with `h` first', '先按 `h` 走回去'] },
  'tool-y': { when: ['You need the same line in more places?', '同一行在別的地方還要用？'], instead: ['`yy` takes two', '`yy` 要兩鍵'] },
  'tool-g-tilde': { when: ['You typed with Caps Lock on?', '忘了關大寫鎖定就打字？'], instead: ['With `~` you would have to count the letters', '用 `~` 的話，還得數有幾個字母'] },
  'again-at-colon': { when: ['Another line needs', '別的行也要用？'], instead: ['`.` does not repeat those', '`.` 不會重複它'] },
  'again-count-dot': { when: ['If the next place needs more of the same change', '下一個地方要改得更多時'], instead: ['start over', '重做'] },
  'ctrl-number': { when: ['A number has to go up by one?', '有個數字要加 1？'], instead: ['go there', '先走過去'] },
  'ctrl-block': { when: ['Do many lines have something to remove in the same place?', '好幾行的同一個位置都有要刪的東西？'], instead: ['line by line', '一行一行刪'] },
  'ctrl-half-screen': { when: ['You want to read down a file that is longer than the window?', '檔案比視窗長，想往下看？'], instead: ['`j` is slow', '用 `j` 太慢'] },
  'jump-back': { when: ['you leave a line only to look at something, and then want to go back', '只是去看一眼別的地方，看完就想回來'], instead: ['search for your place again', '再找自己剛才在哪裡'] },
  'jump-forward': { when: ['Gone back too far?', '退過頭了？'], instead: ['Type a line number once', '行號只要打一次'] },
  'go-definition': { when: ['Where is this value set?', '想知道這個值是在哪裡設定的？'], instead: ['`#` would stop at every use on the way', '用 `#` 會停在每個用到的地方'] },
  'jump-typing': { when: ['You were typing on line 3', '你剛才在第 3 行打字'], instead: ['<C-o> only knows jumps', '<C-o> 只記得跳躍'] },
  'jump-changes': { when: ['You just changed three numbers', '你剛才照順序改了三個數字'], instead: ['look for it', '自己找'] },
  'tag-inside': { when: ['The text of a heading or a link has to change?', '標題或連結的文字要換掉？'], instead: ['go to its start first', '先走到開頭'] },
  'tag-around': { when: ['A whole link, button or list item has to go?', '整個連結、按鈕或清單項目都不要了？'], instead: ['`dit` would leave the tags behind', '用 `dit` 會留下標籤'] },
  'insert-paste': { when: ['the next word is one you copied?', '接下來要用剛才複製的字？'], instead: ['Esc and `p`', '按 Esc 再 `p`'] },
  'insert-wrap': { when: ['To put something around a piece of text', '想在一段文字外面包一層時'], instead: ['type it again', '重打'] },
  'insert-restart': { when: ['the line goes wrong', '發現這行整個不對'], instead: ['No Esc, and no Backspace held down', '不用按 Esc，也不用一直按 Backspace'] },
  'replace-ask': { when: ['Only some of the matches should change?', '只有一部分要改？'], instead: ['would also turn "planet" into "tripet"', '會連 planet 都改成 tripet'] },
  'select-replace': { when: ['Only a few lines should change?', '只有幾行要改？'], instead: ['`:%s` would change them all', '用 `:%s` 會全部改掉'] },
  'select-sort': { when: ['Only a part of the file has to be sorted?', '只有一部分要排序？'], instead: ['`:sort` alone sorts all of it', '單獨的 `:sort` 會排整個檔案'] },
  'indent-line': { when: ['One line has the wrong indent?', '有一行的縮排不對？'], instead: ['With `>>` you have to count the steps', '用 `>>` 得自己數要按幾次'] },
  'indent-block': { when: ['Several lines have the wrong indent', '好幾行都歪了'], instead: ['`==` would do one line at a time', '用 `==` 得一行一行來'] },
  'clip-paste': { when: ['copy something in another program?', '想貼上在別的程式複製的文字？'], instead: ['`p` does not paste it', '用 `p` 貼不出來'] },
  'clip-typing': { when: ['you need what you copied in another program?', '想貼上從別的程式複製來的文字？'], instead: ['leave Insert mode', '離開 Insert 模式'] },
  'select-again': { when: ['Another command for the same lines?', '同樣的幾行還要再下一個指令？'], instead: ['You picked the five lines once', '五行只要選一次'] },
};

/** How a sentence about a situation begins or ends. "`gn` is the next match" is none, and "This is useful" is not either. */
const SITUATION = [
  /\?$|^(?:To|When|If|Sometimes|Often|Someone|You (?:are|were|just|pressed))\b|^Use § (?:when|to)\b/,
  /？$|^(?:要|想|如果|有時候|有人|你剛才|你多按|你常常|字打到)|時(?:候)?，/,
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
