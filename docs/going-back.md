# 新版出錯時怎麼退回

退回不會弄丟玩家的進度：進度存在玩家的瀏覽器和資料庫裡，退回只換程式。

## 先看是哪裡壞了

打開 [Actions](https://github.com/blameazu/vim-game/actions) 最新的一次。部署後會自動像新玩家一樣玩一次（`live`），壞了就變紅，GitHub 會寄信給 push 的人。

| 看到的 | 玩家看到的 | 怎麼做 |
|---|---|---|
| `check`、`e2e`、`rehearse` 或 `site` 紅 | 還是上一版，一切正常 | 不用退回，修好再 push |
| `server` 紅 | 網站是上一版。伺服器可能沒換，也可能換了但沒有回應：那時同步和排行榜不能用，遊戲照常能玩 | 說「沒有回應」就照下面的「退伺服器」；是 token 過期就換一個（`docs/backend-setup.md`） |
| `deploy` 紅 | 舊網站配新伺服器。排練過，沒有問題 | 重新執行失敗的工作 |
| `live` 紅 | 新版有問題，或網站根本沒換 | 看錯誤寫什麼。玩不了就退網站 |
| 都是綠的，但有玩家說壞了 | | 先照著玩一次，確定壞了再退 |

## 退網站

約 10 分鐘。在 repo 的資料夾，`<commit>` 是上一個好的版本：

```powershell
git pull --ff-only
node scripts/go-back.mjs <commit>
git push
```

- 它做一個新的 commit，內容和那個版本一樣，只留下部署和檢查用的檔案。它自己不會 push。
- 伺服器留在新版。之後的 push 也不會動伺服器，直到把這個 commit 還原，或加上 `--server`。
- **不要用「重新執行以前那次 Actions」退回**：同一個 commit 再部署一次，GitHub 可能顯示成功，網站卻沒變。
- 玩家最晚約 10 分鐘後拿到舊版（瀏覽器的暫存）。開著的分頁，階段 112 以後的版本會自己換；更早的版本要重新整理。

## 退伺服器

只在伺服器壞掉時才做。太舊的伺服器（ac4ede1 以前）不認得無限練習的雲端存檔，只存在雲端的那份會不見。

1. 馬上停住：Cloudflare → Workers & Pages → `vim-game-api` → Deployments → 上一版右邊的選單 → Rollback。資料庫不會動。
2. 下一次 push 會再把壞的送上去，所以接著 push 修好的版本，或執行 `node scripts/go-back.mjs <commit> --server` 再 push。資料表改過時，這個指令會停下來提醒。

資料本身壞掉時，才照 `docs/backend-setup.md` 的「還原資料庫」。

## 修好以後

還原那個退回的 commit，修好，再 push：

```powershell
git revert <退回的 commit>
```

## 只有你能做的

- 同意 push。
- 在 Cloudflare 按 Rollback、還原資料庫、換 token。

其他的（找出哪裡壞、準備退回的 commit、修好、檢查）都可以交給 Claude。
