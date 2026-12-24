# 架設帳號與回饋伺服器（Cloudflare 免費方案）

伺服器程式在 `server/`，已經寫好並測試過。下面的步驟需要你的 Cloudflare 帳號，只要做一次。全程免費，不用綁信用卡。

## 1. 註冊 Cloudflare

到 <https://dash.cloudflare.com/sign-up> 註冊（只要 email 和密碼）。

## 2. 在這台電腦登入

在專案資料夾執行。第一次會下載 wrangler（Cloudflare 的工具），並開瀏覽器讓你按「允許」：

```powershell
cd server; npx wrangler login
```

## 3. 建立資料庫

```powershell
npx wrangler d1 create vim-game
```

把輸出裡的 `database_id` 貼到 `server/wrangler.toml` 的 `REPLACE_WITH_DATABASE_ID`。然後建立資料表：

```powershell
npx wrangler d1 execute vim-game --remote --file=schema.sql
```

## 4. 設定讀取回饋用的密鑰

自己想一串長的亂碼（例如用密碼管理器產生），輸入：

```powershell
npx wrangler secret put ADMIN_TOKEN
```

這串密鑰只有你知道，用來讀取玩家的回饋。不要放進 repo。

## 5. 部署

```powershell
npx wrangler deploy
```

會印出網址，例如 `https://vim-game-api.<你的子網域>.workers.dev`。打開它應該看到 `{"ok":true}`。

## 6. 讓遊戲使用這個伺服器

GitHub repo → Settings → Secrets and variables → Actions → **Variables** → New repository variable：

- Name：`API_URL`
- Value：上一步的網址（結尾不要加 `/`）

然後到 Actions 重新執行最新一次的「Test and deploy」，或 push 任何一個 commit。之後遊戲上方會出現「排行榜」，「個人」頁會有帳號和回饋。

## 讀取回饋

```powershell
$h = @{ Authorization = "Bearer <你的 ADMIN_TOKEN>" }
(Invoke-RestMethod -Uri "https://vim-game-api.<你的子網域>.workers.dev/feedback" -Headers $h).feedback | Format-List
```

最新的在最前面，一次最多 200 則。每則有時間（毫秒）、類型、內容、當時的關卡、語言和瀏覽器。

## 讀取匿名統計

只有在結果畫面按「好，送出」（或在設定打開）的玩家才會送。每關一列，依主線順序：

```powershell
$h = @{ Authorization = "Bearer <你的 ADMIN_TOKEN>" }
(Invoke-RestMethod -Uri "https://vim-game-api.<你的子網域>.workers.dev/stats" -Headers $h).levels | Format-Table level, starts, finishes, quits, finishRate, avgKeys, hints, stars3
```

- `finishRate`：完成數 ÷ 開始數（%）。重來也算一次開始，所以會比「有多少人過關」低。找特別低的關卡。
- `quits`：玩到一半離開的次數。
- `avgKeys`：完成時的平均鍵數，和推薦解比較。
- `hints`：看過提示才完成的次數。

## 自動部署伺服器

設定一次後，每次 push 到 `master`，測試全部通過就會先部署伺服器、再更新網站。沒設定時這一步會略過，網站照常更新。

1. 在 <https://dash.cloudflare.com/profile/api-tokens> 按 Create Token。伺服器已經部署過一次時，權限只要給 `vim-game-api` 這一個 Worker 的 **Editor**（[說明](https://developers.cloudflare.com/workers/authorization/workers/)），不需要資料庫、網域或其他 Worker 的權限。找不到單一 Worker 的選項時，再用「Edit Cloudflare Workers」範本，Account Resources 只選自己的帳號。
2. GitHub repo → Settings → Secrets and variables → Actions → **Secrets** → New repository secret，新增兩個：
   - `CLOUDFLARE_API_TOKEN`：上一步的 token。
   - `CLOUDFLARE_ACCOUNT_ID`：帳號 ID，在 Cloudflare 的 Workers 頁面可以看到。

token 只放在 GitHub 的 Secrets，不要放進 repo 或聊天。token 過期或被撤銷時，伺服器部署會失敗，網站也會停在上一版：換一個新的 token，再重新執行那次 Actions。

## 更新伺服器

有設定自動部署時，push 就會更新。沒有設定時，先 `git pull`，再到 `server/` 執行 `npx wrangler deploy`（Node 要 22.19 以上）。

資料表有變動時，兩種情況都要先手動執行第 3 步的 `d1 execute`（`schema.sql` 只會建立還不存在的表），再 push 或部署。

更新後出錯，要退回上一版時，看 `docs/going-back.md`。

## 看錯誤

玩家遇到「伺服器錯誤」時，在 `server/` 執行 `npx wrangler tail`，會即時印出哪個功能出錯和錯誤訊息。裡面沒有密碼、token、IP 或使用者名稱。

## 能撐多少人

免費方案大約每天 700 個認真玩的玩家（怎麼量的在 `docs/stages/80.md`）。超過時當天不能同步和看排行榜，遊戲照常能玩，進度留在玩家的裝置上，台灣時間早上 8 點額度恢復後會自己送出。資料庫的讀寫額度用完時 Cloudflare 會寄信給你；想自己看，到 Cloudflare 的 Workers & Pages → `vim-game-api`（請求）和 D1 → `vim-game`（讀寫和大小，上限 500 MB）。

## 還原資料庫

資料被弄壞或刪錯時，可以把**整個資料庫**倒回過去 7 天內的任何時間，不用事先備份。在 `server/` 執行：

```powershell
npx wrangler d1 time-travel info vim-game --timestamp="2026-12-24T08:00:00+08:00"
npx wrangler d1 time-travel restore vim-game --timestamp="2026-12-24T08:00:00+08:00"
```

- 時間選出錯之前一點點，`+08:00` 是台灣時間。第二行會先問你確定嗎。
- 它會印出還原**之前**的 bookmark，先記下來：選錯時間的話，用 `--bookmark=那一串` 可以回到還原前。
- 那個時間之後的進度，玩家下次打開遊戲時會從自己的裝置補回去。那之後才註冊的帳號會不見，要重新註冊，進度會跟著帶進去；那之後改的密碼會變回舊的。

想留超過 7 天，偶爾匯出一份放在自己的電腦（不要放進 repo，裡面有玩家的資料）。匯出時伺服器會停一下：

```powershell
npx wrangler d1 export vim-game --remote --output="$HOME\vim-game-backup.sql"
```

匯出檔裡超過約 100 KB 的存檔，`wrangler` 不能直接匯入，要另外寫程式放回去。平常用上面的還原就好。

## 刪除搗亂的名字

排行榜出現難看的名字或假成績時，先看是哪個帳號：

```powershell
npx wrangler d1 execute vim-game --remote --command "SELECT id, username FROM users WHERE username = '名字'"
```

只拿掉排行榜上的成績，把 `編號` 換成查到的 id：

```powershell
npx wrangler d1 execute vim-game --remote --command "DELETE FROM scores WHERE user_id = 編號; DELETE FROM progress WHERE user_id = 編號"
```

對方再玩，新成績還是會出現。要連帳號一起刪掉，再執行：

```powershell
npx wrangler d1 execute vim-game --remote --command "DELETE FROM sessions WHERE user_id = 編號; DELETE FROM saves WHERE user_id = 編號; UPDATE feedback SET user_id = NULL WHERE user_id = 編號; DELETE FROM users WHERE id = 編號"
```

## 存了哪些資料

- 帳號：使用者名稱、密碼的雜湊、復原碼的雜湊、登入工作階段的雜湊。沒有 email。
- 進度：和瀏覽器裡的存檔相同的 JSON。
- 回饋：內容、類型、時間、關卡、語言、瀏覽器；登入時會連到帳號。
- 排行榜：每關最佳成績（鍵數、是否驗證、時間）和破關進度，連同使用者名稱公開顯示。
- 防濫用：IP（IPv6 只記前半段）和時間，每天清掉一天以前的，最多保留約兩天。
- 請求記錄：不留（`wrangler.toml` 關掉了）。

遊戲的帳號那一區也這樣告訴玩家，改了要一起改。

玩家刪除帳號時，帳號、進度、排行榜成績、工作階段和猜密碼次數都會馬上刪除，Cloudflare 的還原點在 7 天後也不再有。回饋不會刪除，但不再連到任何帳號。
