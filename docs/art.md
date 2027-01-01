# 美術來源

所有圖都是本專案原創，沒有使用外部圖片、字型圖示或素材包。兩套中文字型是別人的作品，見最後一節。

| 項目 | 檔案 | 做法 |
|---|---|---|
| Modal 修行者（Normal、Insert、歡呼三種姿勢） | `src/ui/Monk.tsx` | 16×18 像素，用文字逐格畫出，執行時由 `src/ui/Pixel.tsx` 轉成 SVG 方塊 |
| 32 個章節徽章 | `src/ui/Emblem.tsx` | 9×9 像素，同上；顏色用主題的 CSS variables |
| 27 個成就徽章、腰帶圖 | `src/ui/Badges.tsx` | 成就 7×7、腰帶 11×7 像素，同上；沒拿到的用邊框色畫剪影 |
| 道服、腰帶顏色 | `src/styles/02-monk.css` | CSS variables |
| 四個道場（夜、黎明、竹林、雪） | `src/ui/scenes.ts` | 用程式逐格畫在 canvas 上（階段 155） |
| 編輯器游標顏色 | `src/styles/02-monk.css` | CSS variables |
| README 和分享預覽的圖 | `scripts/shots.ts` | 遊戲本身的截圖 |
| 首頁的地圖、每一頁上方的天空、地面和海的花紋 | `src/ui/scenery.ts` | 用程式逐格畫在 canvas 上；棕櫚、房子和塔用文字逐格寫出（階段 127、155） |
| 星星 | `src/styles/00-theme.css` | 11×11 像素，寫成 SVG |
| App 圖示 | `scripts/make-icons.mjs` | 程式產生 |

## 字型
| 字型 | 用在 | 授權 |
|---|---|---|
| 俐方體 11 號（Cubic 11） | 標題、按鈕、選單、地圖 | SIL OFL 1.1，`src/fonts/cubic-OFL.txt` |
| 粉圓（Huninn） | 要讀的文字 | SIL OFL 1.1，`src/fonts/huninn-OFL.txt` |

程式碼用電腦裡的等寬字型（`--font-mono`）。授權檔會跟著網站發布（階段 138）。
