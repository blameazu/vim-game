# 美術來源

所有美術都是本專案原創，沒有使用外部圖片、字型圖示或素材包。

| 項目 | 檔案 | 做法 |
|---|---|---|
| Modal 修行者（Normal、Insert、歡呼三種姿勢） | `src/ui/Monk.tsx` | 16×18 像素，用文字逐格畫出，執行時由 `src/ui/Pixel.tsx` 轉成 SVG 方塊 |
| 32 個章節徽章 | `src/ui/Emblem.tsx` | 9×9 像素，同上；顏色用主題的 CSS variables |
| 27 個成就徽章、腰帶圖 | `src/ui/Badges.tsx` | 成就 7×7、腰帶 11×7 像素，同上；沒拿到的用邊框色畫剪影 |
| 道服、腰帶顏色 | `src/styles/02-monk.css` | CSS variables |
| 道場背景（夜、黎明、竹林、雪）、榻榻米地板 | `src/styles/02-monk.css` | 純 CSS 漸層 |
| 編輯器游標顏色 | `src/styles/02-monk.css` | CSS variables |
| README 和分享預覽的圖 | `scripts/shots.ts` | 遊戲本身的截圖 |
| App 圖示 | `scripts/make-icons.mjs` | 程式產生 |

字型使用系統內建的等寬字型（見 `--font-mono`），不隨遊戲散布。要用自己的字型時，放進 `src/fonts/`，授權檔會跟著網站發布（階段 138）。
