# 美術來源

所有美術都是本專案原創，沒有使用外部圖片、字型圖示或素材包。

| 項目 | 檔案 | 做法 |
|---|---|---|
| Modal 修行者（Normal、Insert 兩種架勢） | `src/ui/Monk.tsx` | 16×18 像素，用文字逐格畫出，執行時轉成 SVG 方塊 |
| 道服、腰帶顏色 | `src/styles.css`（Stage 4 段落） | CSS variables |
| 道場背景（夜、黎明、竹林、雪）、榻榻米地板 | `src/styles.css` | 純 CSS 漸層 |
| 編輯器游標顏色 | `src/styles.css` | CSS variables |
| App 圖示 | `scripts/make-icons.mjs` | 程式產生 |

字型使用系統內建的等寬字型（見 `--font-mono`），不隨遊戲散布。
