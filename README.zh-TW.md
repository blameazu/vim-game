# Vim Path Coach

[English](README.md)

邊玩邊學 Vim。關卡很短，一次只學一招。每關結束，路徑教練會告訴你哪幾鍵多按了、更好的走法是什麼，以及為什麼。

**現在就玩：https://blameazu.github.io/vim-game/**（免費、不用註冊，用電腦的瀏覽器和實體鍵盤）

![過關畫面：教練說，為了到第一個目標連按了 6 次 l，其實 www 只要 3 鍵](shots/zh-TW-result.png)

## 有什麼

- **從零開始。** 前五關教你打字、刪除、復原、存檔，還有怎麼離開 Vim。
- **32 章、161 關**，從 `h j k l` 到文字物件、巨集、Visual 模式、暫存器和 Ctrl 指令。已經會一些了？可以從任何一章開始。
- **真的按那些鍵。** 按的鍵和 Vim 一樣，`:wq` 和 `Ctrl-v` 都要自己按。
- **無限練習。** 目標一個接一個，專挑你最弱的招式。「今日一組」每個人都是同樣的 25 回合，可以用連結找朋友比速度。
- **47 個實際情境**：修 JSON、改變數名稱、排序 import、改 commit 訊息。
- **每天兩題加一題「每日最短」**，每個人都一樣。
- **帶你走到真正的 Vim**：怎麼打開和離開、哪裡不一樣，還有你學過的指令小抄。
- 繁體中文和英文。可以離線玩，也可以安裝。進度存在你的瀏覽器；帳號可有可無，只用來在裝置之間同步。

| 關卡 | 今日一組 |
|---|---|
| ![關卡：用字為單位跳到三個有編號的目標](shots/zh-TW-level.png) | ![今日一組：速度、省鍵率，以及比朋友快多少](shots/zh-TW-daily.png) |

想查指令：[指令表](https://blameazu.github.io/vim-game/guide/zh/cheat-sheet)、[離開 Vim](https://blameazu.github.io/vim-game/guide/zh/exit-vim)、[刪除](https://blameazu.github.io/vim-game/guide/zh/delete)、[複製貼上](https://blameazu.github.io/vim-game/guide/zh/copy-paste)、[搜尋與取代](https://blameazu.github.io/vim-game/guide/zh/search-replace)、[文字物件](https://blameazu.github.io/vim-game/guide/zh/text-objects)。

哪裡怪怪的、或看不懂？用每一關最下面的「回報這一關的問題」，或[開一個 issue](https://github.com/blameazu/vim-game/issues)。

## 開發

需要 Node 20 以上。

```sh
npm install
npm run dev          # http://localhost:5173
npx playwright install chromium   # 第一次跑瀏覽器測試之前
npm run test:all     # 型別檢查、單元測試、瀏覽器測試
npm run build        # 產生 dist/，任何靜態網站空間都能放
```

部署、伺服器和存了哪些資料，見[英文版](README.md#deploy)和 [`docs/backend-setup.md`](docs/backend-setup.md)。專案的規則、進度和決策在 `CLAUDE.md`、`PLAN.md` 和 `docs/decisions.md`。
