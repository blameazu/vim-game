# 決策：環境與工具

- Vite 6、Vitest 3、plugin-react 4｜本機 Node 20.12，Vite 8 需要 Node ≥ 20.19。
- Playwright 最多 4 個 worker、單測 60 秒；CI 上 2 個 worker、重試 1 次｜8 個以上平行瀏覽器時，這台 Windows 機器關閉 context 會逾時。
- 同一台電腦同時跑好幾份程式時，e2e 用 `E2E_PORT` 指定不同的埠（預設 5199，正式版預覽是它減 1000）｜否則會測到別份程式的伺服器。
- 需要使用者決定的事集中在 `docs/questions.md`｜使用者要求自主工作，決策留到醒來再問。
- 階段 68：偶爾失敗的測試先用 `E2E_SLOW=6 npx playwright test … --timeout 240000` 重現，再決定是測試錯還是遊戲錯。讀編輯器的文字用一次 `page.evaluate`，不用 `evaluateAll`（分兩步，中間重畫的那行會讀成空的）。
- 階段 67：把每一關玩爛的程式要跑十幾分鐘，所以不進 CI，平常只跑 `e2e/clumsy.spec.ts`｜改提示、擋鍵規則或加新章節時再跑一次：`CLUMSY=1 npx playwright test clumsy-all --project=chromium`。
- Firefox 的測試（階段 73）：CI 只跑 `typing` 和 `leaving`；改到按鍵、網址或載入時，用 `FIREFOX_ALL=1 npx playwright test --project=firefox` 跑大部分的測試。雲端連不到 Playwright 的下載網址時，用 `scripts/get-firefox.sh <專案> <瀏覽器資料夾>` 從微軟的 Playwright 映像檔取得同一版，再設定 `PLAYWRIGHT_BROWSERS_PATH`｜CI 全跑會多一倍時間。Playwright 的「離線」在 Firefox 連 service worker 的頁面也擋，離線要把伺服器關掉來試。
- 階段 74：改存檔、同步、登入或重設以後，跑一次長的隨機測試（`docs/stages/74.md`）｜固定的測試只測想得到的順序，這四個錯都是隨機測試找到的。
- 階段 85：改畫面、換頁或按鍵處理以後，跑一次長的亂用測試（`docs/stages/85.md`）｜固定的測試只測想得到的操作。
- 只搬程式、不改行為的整理，改之前和之後各跑一次 `scripts/same-check.ts` 再用 `--diff` 比對（階段 94）｜測試只看想得到的地方，這個每按一鍵就比對整個畫面、聲音和存檔。舊版和自己比，關卡結束那一刻的焦點也會不同（時間先後），那種差別可以不管。
- 階段 94 也漏掉一個錯：新玩家的首頁打不開。比對腳本當時只玩有編輯器的頁面，所以後來加上沒有編輯器的頁面，四種進度各看一次｜整理程式時，全新的玩家也要看。
- 瀏覽器測試（階段 106）：整個題庫的檢查放在 `harness.html`（`problemWith`、`pathsOf`），真的畫面只抽幾題；要玩很多關時一關接一關玩（`saveWith`、`typePath`、`skipFinishPause`，都在 `e2e/fixtures.ts`）｜一題開一次網站，大部分時間花在載入，不是檢查。
- 套件只更新發布一週以上的版本（`npm update --before=<日期>`），留著不更新的和原因寫在階段檔案（階段 106）｜剛發布的版本出錯或被動手腳時，通常幾天內會被發現。
- 瀏覽器測試照時間分給八台，不照檔案順序（階段 147，`scripts/e2e-share.ts`）｜以前最慢的一台要 125 秒，最快的 55 秒。時間表 `e2e/times.json` 舊了也只是分得不平均；用 `npx vite-node scripts/e2e-share.ts times <紀錄檔>…` 更新。
- 第二次才過的測試要讓人看到；第一次是頁面自己出錯就算失敗（階段 147，`e2e/reporter.ts`）｜一個真的錯誤因此藏了三次上線。
- 測試都用台北時間跑（階段 147）｜遊戲用 UTC 算日期，在 UTC 的機器上看不出用錯時區。
- 用 `vite-node` 執行 build 時要把 `NODE_ENV` 拿掉或設成 `production`（階段 147）｜它會設成 `development`，做出來的網站沒有離線功能。
