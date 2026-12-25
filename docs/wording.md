# 用詞

玩家看到的每一句話都照這張表。新增或修改文字前先讀；`src/i18n/i18n.test.ts` 會擋下「不要用」那一欄的中文詞。

## 固定的詞

| 意思 | 中文 | 英文 | 不要用 |
|---|---|---|---|
| Vim 的模式 | Normal 模式、Insert 模式、Visual 模式 | Normal mode, Insert mode, Visual mode | 插入模式、一般模式 |
| `d` `c` `y` `>` `gU` `=` | 動詞 | verb | 運算子、operator |
| `w` `f` `}` 這類 | 移動指令 | motion | 單獨用「移動」當名詞 |
| `iw` `i"` `ip` | 文字物件 | text object | |
| `:s` `:g` `:sort` | `:` 指令 | `:` command | Ex 指令（只留在第 20 章的名稱） |
| `.` 重複、`u` 復原的那一次 | 修改 | change | 變更 |
| `u`、`Ctrl-r` | 復原、重做 | undo, redo | 撤銷、還原 |
| `y`、`p`、`dd` 再 `p` | 複製、貼上、剪下 | copy, paste, cut | yank（只在第一次教 `y` 時提一次） |
| `"a`、`"0` | 暫存器（第 16 章解釋） | register | |
| `ma` | 標記 | mark | 記號 |
| `/` 找到的東西 | 搜尋結果；`:s`、`:g` 是「符合的地方」「符合的行」 | match | 匹配 |
| `Ctrl-v` 選的範圍 | 矩形 | block, rectangle（block 只用在這裡） | 區塊選取 |
| `ip` `ap` `{` `}` 的範圍 | 一段 | paragraph | block |
| 只有空白算分隔的 `W` | 大字 | big word | |
| 一個字母或符號 | 字母（密碼長度用「字元」） | letter | 「字」只用來指 word |
| space | 空白 | space | 空格 |
| 沒有字的行 | 空行 | empty line | blank line |
| `~` `g~` | 切換大小寫 | switch case | 互換、turn around |
| `gU` `gu` | 改成大寫、改成小寫 | make upper case, lower case | |
| `(` `[` `{` | 括號（分開說時：小括號、中括號、大括號） | bracket（`{` 可以說 brace） | parenthesis |
| `.` 這個符號 | 句點 | period | full stop |
| `xp` `ddp` | 交換 | swap | 對調 |
| port、log | port、log | port, log | 連接埠、紀錄檔 |
| 遊戲裡的走法 | 推薦解、最短解、已知最佳 | recommended, shortest, best known | |
| 遊戲的項目 | 關卡、實際情境、每日題、每日最短、每週任務 | level, real task, daily puzzle, daily shortest, weekly quest | 每日挑戰（「挑戰」是章節最後一關） |

## 方向

照畫面說：往右、往左、往上、往下。`b` `B` `ge` 可以說「往回」。不要用「往前」「往後」，兩種意思都有人懂。

## 寫法

- 新指令的說明要回答三件事：什麼時候會用到、之前要先做什麼（例如 `gn` 要先搜尋）、按了會發生什麼。只說「它是什麼」的話，玩家不知道從哪裡開始。第一句就寫情況，例如「整行都不要了？」。說出情況的字，和不用它時比較麻煩的做法，要標在 `src/levels/uses.ts`，沒有標測試會失敗。
- 關卡說明先說按什麼、會發生什麼；玩之前要讀的，中文全部加起來約 120 字以內，英文約 60 個字以內。原因和補充放在過關後的說明。
- 中文先想「朋友會怎麼跟你說」，不要照英文的句型翻。游標在哪裡都可以，就說「游標在哪裡都可以」。
- 和真正的 Vim 不同的地方，直接說「在這裡…，真正的 Vim…」。
- 英文用簡單的字、短句、一般現在式。標題只有第一個字大寫。
- 中文引號用「」；英文的程式碼、按鍵和檔名照原樣。
- 英文說游標在哪裡，用 the cursor is 或 you are，不用 stand。文字不可數：some text、a piece of text，不寫 a text。
