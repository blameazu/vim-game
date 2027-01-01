# Vim 學習遊戲

教 Vim 新手用更少按鍵移動和編輯的網頁遊戲。計畫在 `PLAN.md`，每個階段的範圍和驗收在 `docs/stages/`。

## 工作方式

- 開工前先讀 `PLAN.md`、那個階段的檔案（`docs/stages/<編號>.md`），和會動到的主題的決策（`docs/decisions/<主題>.md`）。只做使用者指定的階段；沒有指定時，做第一個未完成的階段。
- 一次只做一個階段。使用者要求連續做（2026-12-12 起）：每階段驗收、push、CI 通過後直接開始下一階段；需要使用者決定的事寫進 `docs/questions.md`，先做不受影響的部分。專案變大時先整理再加功能。
- 小決定自行判斷，記在 `docs/decisions/` 對應的主題檔案；推翻舊決定時直接改寫那一條。會改變產品方向的決定先問使用者，待決定的事寫進 `docs/questions.md`。
- 驗收項目真的通過後，才在階段檔案裡打勾。沒做到的要直接說明。
- 好幾個階段同時進行時，各用自己的分支、階段檔案和 `E2E_PORT`；不要把進度寫進共用的檔案。
- 每階段驗收後 commit，然後直接 push（使用者要在 GitHub Pages 上測試，不必先問）。push 會部署到 GitHub Pages（`blameazu/vim-game`），push 後確認 CI 的測試和部署都通過。
- 伺服器在 push 後由 CI 自動部署（要先設好兩個 GitHub secret，見 `docs/backend-setup.md`）；push 後看 `server` 那一步是真的部署了還是被略過，略過時提醒使用者手動部署。資料庫結構有變時，push 前先請使用者跑 schema。
- 用繁體中文和使用者溝通。程式碼、註解和 commit 訊息用英文。

## 產品

- **玩家**：會寫一點點程式、沒用過 Vim 的新手。
- **核心**：完成關卡後，「路徑教練」指出哪些按鍵浪費了、更好的走法是什麼，以及為什麼。
- **語言**：簡單的英文和繁體中文，可切換，預設跟瀏覽器語言。指令名稱和關卡裡的程式碼維持英文。文字集中管理。用詞照 `docs/wording.md`。
- **風格**：終端機風。深色背景、等寬字、少量動畫，文字要清楚好讀。
- **平台**：桌面瀏覽器。遊戲本身是純前端，不登入也能完整遊玩；帳號、同步、排行榜和回饋是可選的，用 `server/` 的 Cloudflare Worker。沒有鍵盤的手機和平板說明為什麼要用電腦，並能把網址傳過去（階段 81）。
- **目前狀態**和下一步：`docs/assessment.md`。

## 技術

TypeScript（strict）、React、Vite、CodeMirror 6、`@replit/codemirror-vim`、Vitest、Playwright。伺服器：Cloudflare Workers ＋ D1（`server/`，只用 Web 標準 API）。

- 遊戲邏輯（計分、求解、教練、進度）是純 TypeScript，不依賴 React。
- 關卡是資料，不寫死在元件裡。欄位至少包含：id、版本、章節、教學文字、起始文字、起始游標、目標、開放指令、推薦解、推薦理由。
- 顏色、字型、間距都用 CSS variables，方便以後換主題。
- 每次遊玩都存成紀錄：關卡 id、關卡版本、按鍵與時間、總鍵數、星等、是否完成。
- 紀錄存在 localStorage，資料格式要有版本號。改格式時要能讀取舊資料。讀寫失敗時遊戲仍可玩。

## 遊戲規則

### 計鍵
- 每次按鍵算 1，Esc 和 Enter 也算 1。Shift、Ctrl 本身不算。
- 按錯和復原也要計入。
- 未開放的指令：擋下、給溫和提示、不計鍵。

### 星等
- 1 星：完成。
- 2 星：鍵數 ≤ 推薦解的 1.5 倍。
- 3 星：鍵數 ≤ 推薦解。

### 解答
- **推薦解（recommended）**：新手學得會、實際編輯也好用的走法。星等以它為準。
- **最短解（shortest）**：只有求解器證明過的才能這樣稱呼，而且只限該關開放的指令。
- **已知最佳（best known）**：沒有證明過的最少鍵數解。

### 輸入
- 關卡中停用滑鼠移動游標和方向鍵。
- 偵測輸入法（`isComposing`、`key` 為 `Process` 或 `keyCode` 為 229），提示切換成英文輸入，不計鍵。
- 教的 Ctrl 指令用真正的鍵，不用替代鍵（使用者決定，2026-12-22）。只在編輯器裡、而且那一關有開放 Ctrl 指令時才攔下。一般分頁攔不到的 Ctrl-W 只在選修的「分割視窗」頁教（`/windows`，全螢幕加鎖定鍵盤；階段 50），不放進主線；Ctrl-N、Ctrl-T 不教。
- 重來：按鈕和 F2。

### 無障礙
- 提示不能只靠顏色。
- 支援 `prefers-reduced-motion`。

## 測試

- `codemirror-vim` 是模擬，不是真正的 Vim。每關的推薦解，以及最短解或已知最佳解，都要用 Playwright 在真正的編輯器中輸入，確認能過關、只用開放指令、鍵數正確。
- 求解器的移動結果要和 `codemirror-vim` 一致，用多組文字和游標位置比對，包含空行、短行、標點、行首行尾。
- 每階段結束前，型別檢查、所有測試和 build 都要通過。另外要實際開啟遊戲玩過，檢查截圖和 console 錯誤。

## 常用指令

- 安裝：`npm install`，第一次跑 e2e 前 `npx playwright install chromium`
- 開發：`npm run dev`（http://localhost:5173）
- 型別檢查：`npm run typecheck`
- 單元測試（含關卡資料、求解器比對）：`npm test`
- e2e（每關實際輸入、動作比對）：`npm run test:e2e`
- 全部：`npm run test:all`；build：`npm run build`
- 列出所有移動關的求解結果：`npx vite-node scripts/solve.ts [關卡 id]`
- 改求解器或移動時，新舊答案要完全一樣：改之前和之後各跑 `npx vite-node scripts/solver-check.ts <檔名> [每招回合數]`，再用 `--diff 舊 新` 比對
- 只搬程式時，證明玩家看到的都沒變：改之前和之後各跑 `npx vite-node scripts/same-check.ts <檔名>`，再用 `--diff 舊 新` 比對
- 比較幾個 build 好的版本，新玩家在慢網路和慢電腦上要等多久：`npx vite-node scripts/load-time.ts [次數] 名稱=資料夾/dist …`
- 重拍 README 和分享預覽的圖：`npx vite-node scripts/shots.ts`（先 build 再開 preview，見檔案開頭）
- 換網站的字型（`src/fonts/faces.ts`）或新玩家的首頁以後，更新先載入哪些字（先開 `npm run dev`）：`npx vite-node scripts/fonts.ts`
- 重新產生型和每日最短的題庫（慢，數分鐘）：`npx vite-node scripts/kata-pool.ts`、`npx vite-node scripts/golf-pool.ts [題數]`
- 和真正的 Vim 9.1 比對（電腦要有 `vim`）：`npx vite-node scripts/compare-vim.ts`、`npx vite-node scripts/windows-vim.ts`
- 改了給搜尋的人看的說明（`src/site/guides.ts`）以後，用真正的 Vim 檢查每個指令：`npx vite-node scripts/guides-vim.ts [頁面]`
- 照 CI 的方式跑瀏覽器測試：`CI=1 npm run test:e2e`
- 量伺服器每種請求的資料庫用量（在本機，先在 `server/` 執行 `npm ci --ignore-scripts`）：`npx vite-node scripts/server-load.ts [人數]`
- 伺服器部署（CI 自動，或使用者手動）：見 `docs/backend-setup.md`
- 新版出錯，退回舊版：見 `docs/going-back.md`（`node scripts/go-back.mjs <commit>`，只做 commit，不 push）
- 用某一版的進度排練更新（CI 部署前會自動跑，紀錄在 `rehearsals/`）：`npx vite-node scripts/rehearse.ts <線上那一版的 commit>`
- 像新玩家一樣檢查一個網站（CI 部署前後會自動跑）：`npx vite-node scripts/live-check.ts <網址> [伺服器網址]`

## 決策紀錄

每個主題一個檔案，在 `docs/decisions/`；目錄和寫法在 `docs/decisions.md`。
