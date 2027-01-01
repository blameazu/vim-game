# 決策紀錄

只留**目前仍有效**的決定，依主題放在 `docs/decisions/`，一個主題一個檔案。動某個部分之前，先讀那個主題。

| 主題 | 內容 |
|---|---|
| [environment](decisions/environment.md) | 工具版本、測試怎麼跑 |
| [editor](decisions/editor.md) | `codemirror-vim` 的修補，和真正 Vim 的差異 |
| [input](decisions/input.md) | 計鍵、被擋下的鍵、提示、Ctrl 指令 |
| [solver](decisions/solver.md) | 求解器 |
| [coach](decisions/coach.md) | 路徑教練 |
| [levels](decisions/levels.md) | 關卡和實際情境的內容 |
| [practice](decisions/practice.md) | 每日題、複習、型、自由練習、每日最短 |
| [endless](decisions/endless.md) | 無限練習、今日一組 |
| [before-dark](decisions/before-dark.md) | 趕在天黑前（`/before-dark`） |
| [growth](decisions/growth.md) | 修行者、等級、成就、每週任務、美術 |
| [storage](decisions/storage.md) | 存檔和設定 |
| [interface](decisions/interface.md) | 首頁、導覽、網址、各頁面、分割視窗、分享預覽 |
| [feel](decisions/feel.md) | 音效、火花、動畫 |
| [language](decisions/language.md) | 中英文 |
| [server](decisions/server.md) | 帳號、同步、排行榜、統計、回饋 |
| [deploy](decisions/deploy.md) | 載入大小、CI、部署、離線 |

## 怎麼寫

- 一條一行：`- 決定（階段 N）｜理由`，加在主題檔案的最後。
- 推翻舊決定時直接改寫那一條，不另外加一條。
- 會改變產品方向的決定先問使用者，並標「使用者決定」。
- 只剩歷史價值的（一次性的測量、已經被取代的做法）搬到 `docs/archive/decisions-history.md`。
- 兩個分支都在同一個檔案加了新的一條時，git 會兩條都留（`.gitattributes` 的 `merge=union`）。兩邊改寫**同一條**時也會兩條都留，所以合併後看一下 `git diff` 有沒有重複的，刪掉舊的那條。
