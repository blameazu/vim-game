# 等你決定的事

## 待決定

- **真人試玩（兩分鐘）**：把 `docs/playtest-kit.md` 的那則訊息貼給三個沒學過 Vim 的朋友，再把回答原封不動貼給我。不用陪他們玩，也不用記錄。等新外觀上線後再傳，才不用請同一個人玩兩次。
- **換一個權限更小的 Cloudflare token（建議，不急）**：如果現在的 token 是用「Edit Cloudflare Workers」範本建立的，它可以改你帳號裡所有的 Worker。可以換成只能改 `vim-game-api` 的 token，步驟在 `docs/backend-setup.md`「自動部署伺服器」。換好、確認部署成功後，刪掉舊的。
- **GitHub 頁面右上角的說明（1 分鐘，使用者已同意，Claude 沒有改設定的權限）**：repo 首頁 About 的齒輪 → Website 填 `https://blameazu.github.io/vim-game/`，Topics 加 `vim`、`learn-vim`、`game`、`education`。現在沒有網址，找到 repo 的人要讀 README 才知道去哪裡玩。
- **讓 Google 找得到（階段 152，使用者已同意）**：在 [Google Search Console](https://search.google.com/search-console) 選「網址前置字元」，輸入 `https://blameazu.github.io/vim-game/`，驗證方式選「HTML 標記」，把那一行貼給我。我加進網站、上線後，你按「驗證」，再到 Sitemap 提交 `sitemap.xml`。
- **授權條款**：repo 是公開的，但沒有 LICENSE，別人依法不能使用或修改程式。想開放的話告訴我選哪一種（常見的是 MIT）；想保留就維持現狀。

## 已決定

- 2026-12-13：伺服器已跑 schema 並重新部署（每日最短排行、匿名統計上線）。
- 2026-12-12：做完直接 push（在 GitHub Pages 上測試）；連續做下去，問題先堆在這裡；美術不要 AI 味；排行放到各關旁；不顯示驗證。

- 2026-12-08：階段 4 選 B（Modal 修行者）；加繁體中文；每日題加天數與補玩；加 axe 檢查。
- 2026-12-08：帳號與同步放 Cloudflare 免費方案；排行榜公開使用者名稱；編輯關成績標「未驗證」。
- 2026-12-12：做匿名統計（預設不收，玩家同意才收）；方向 A、B、C 都做，D（社群）先不做。
- 2026-12-08：push 階段 10、11 和文件整理（網站已更新）。
- 2026-12-08：網址用真的路徑；拿掉匯入／匯出；介面精簡成三頁。
