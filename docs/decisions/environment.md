# 決策：環境與工具

- Vite 6、Vitest 3、plugin-react 4｜本機 Node 20.12，Vite 8 需要 Node ≥ 20.19。
- Playwright 最多 4 個 worker、單測 60 秒；CI 上 2 個 worker、重試 1 次｜8 個以上平行瀏覽器時，這台 Windows 機器關閉 context 會逾時。
- 同一台電腦同時跑好幾份程式時，e2e 用 `E2E_PORT` 指定不同的埠（預設 5199，正式版預覽是它減 1000）｜否則會測到別份程式的伺服器。
- 需要使用者決定的事集中在 `docs/questions.md`｜使用者要求自主工作，決策留到醒來再問。
- 階段 68：偶爾失敗的測試先用 `E2E_SLOW=6 npx playwright test … --timeout 240000` 重現，再決定是測試錯還是遊戲錯。讀編輯器的文字用一次 `page.evaluate`，不用 `evaluateAll`（分兩步，中間重畫的那行會讀成空的）。
