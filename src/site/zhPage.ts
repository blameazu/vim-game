import { ZH_LEVELS } from '../i18n/zh-TW-levels';
import { zhTW } from '../i18n/zh-TW';
import { LEVELS, TASKS } from '../levels';
import { escape, pageHtml, ZH_PAGE } from './pages';

/**
 * The page about the game in Chinese, written by the build (vite.config.ts). It is plain HTML with the game's own
 * styles and no code, so it can be read before anything runs. The game must not import this file.
 */

/** The result screen of a level, from shots/. */
export const ZH_PICTURE = 'zh-result.png';

/** `code` in a text becomes a key. */
const rich = (s: string) => escape(s).replace(/`([^`]+)`/g, '<code>$1</code>');

/** `<C-r>` is how Vim writes it; the keyboard says Ctrl. */
const named = (s: string) => s.replace(/<C-(.)>/g, 'Ctrl-$1').replace(/<Esc>/g, 'Esc');

const FAQ: [string, string][] = [
  ['怎麼離開 Vim？', '先按 `Esc`，再輸入 `:q` 按 Enter。改過東西但不想存，輸入 `:q!`；要存檔再離開，輸入 `:wq`。遊戲一開始的幾關就會練到。'],
  ['要先安裝 Vim 嗎？', '不用，打開瀏覽器就能玩。之後想用真正的 Vim，遊戲裡有一頁帶你走過第一天。'],
  ['學到的東西在真正的 Vim 也能用嗎？', '可以，按的鍵是一樣的。遊戲裡的編輯器是模擬的，少數地方和 Vim 不同，那一頁也有列出來。用 Neovim，或在 VS Code、JetBrains 裝 Vim 外掛，也用得到。'],
  ['手機可以玩嗎？', '要用有實體鍵盤的電腦，因為每一關都要真的按鍵。'],
  ['要付錢或註冊嗎？', '都不用。進度存在你的瀏覽器裡，想在別台電腦接著玩，才需要帳號。'],
];

function chapters(): string {
  const all = [...new Set(LEVELS.map((l) => l.chapter))].sort((a, b) => a - b);
  return all
    .map((n) => {
      const commands = LEVELS.filter((l) => l.chapter === n).flatMap((l) => l.newCommands);
      const rows = commands.map((c) => `<dt><code>${escape(named(c.keys))}</code></dt><dd>${rich(named(ZH_LEVELS[c.description.en] ?? c.description.en))}</dd>`);
      return `<section><h3>${n}. ${escape(zhTW.chapters[n]!)}</h3>${rows.length ? `<dl>${rows.join('')}</dl>` : '<p>把前面學的合起來用。</p>'}</section>`;
    })
    .join('\n');
}

const play = '<a class="btn btn-primary" href="./?lang=zh-TW">開始玩</a>';

export const zhBody = (): string => `<div class="app about">
<p class="about-name">Vim Path Coach</p>
<main>
<h1>邊玩邊學 Vim</h1>
<p class="about-lead">一次只學一招。過關後，路徑教練會告訴你哪幾鍵多按了、更好的走法是什麼，以及為什麼。</p>
<p>${play} <span>免費，不用註冊，用電腦的瀏覽器就能玩</span></p>
<img src="./${ZH_PICTURE}" width="1650" height="1350" alt="過關畫面：你用了 13 鍵，推薦解是 8 鍵。教練說，為了到目標 1，你連按了 6 次 l，www 只要 3 鍵。" />
<h2>從不會到用得順</h2>
<ul>
<li>前五關教你打字、刪除、復原、存檔，還有怎麼離開 Vim。沒用過也能開始。</li>
<li>全部 ${LEVELS.length} 關。已經會一些的話，可以從任何一章開始。</li>
<li>${TASKS.length} 個實際情境，例如修 JSON、改變數名稱、排序 import。</li>
<li>無限練習會多出你最弱的招式，練到手指記住。</li>
</ul>
<h2>每一章教的 Vim 指令</h2>
<div class="about-chapters">
${chapters()}
</div>
<h2>常見問題</h2>
${FAQ.map(([q, a]) => `<h3>${escape(q)}</h3>\n<p>${rich(a)}</p>`).join('\n')}
<p>${play}</p>
</main>
</div>`;

const STYLE = `
.about { max-width: 960px; }
.about-name { margin: 0; font: 400 var(--fs-title) / 1.5 var(--font-title); }
.about h1 { margin: var(--space-5) 0 var(--space-3); font: 400 3rem / var(--lh-tight) var(--font-title); }
.about h2 { margin: var(--space-6) 0 var(--space-3); font: 400 var(--fs-big) / var(--lh-tight) var(--font-title); }
.about h3 { margin: var(--space-4) 0 var(--space-2); font: 400 var(--fs-title) / var(--lh-tight) var(--font-title); }
.about p, .about ul { max-width: 44em; }
.about .btn { display: inline-block; margin: var(--space-2) var(--space-3) var(--space-2) var(--space-1); }
.about img { display: block; width: 100%; height: auto; aspect-ratio: 1650 / 1160; object-fit: cover; object-position: top; margin: var(--space-5) 0; border: 4px solid var(--ink); }
.about code { padding: 1px 6px; background: var(--key-bg); color: var(--key-text); font: var(--fs-code) var(--font-code); white-space: nowrap; }
.about-chapters { columns: 2; column-gap: var(--space-6); }
.about-chapters section { break-inside: avoid; margin-bottom: var(--space-5); }
.about-chapters h3 { margin-top: 0; }
.about dl { display: grid; grid-template-columns: max-content 1fr; gap: var(--space-2) var(--space-3); margin: 0; }
.about dd { margin: 0; }
@media (max-width: 700px) { .about-chapters { columns: 1; } .about h1 { font-size: var(--fs-big); } }
`;

/** `built` is the game's index.html after the build: this page keeps its head but none of its code. */
export function zhHtml(built: string, site: string): string {
  const head = pageHtml(built, ZH_PAGE, site)
    .replace(/<html lang="[^"]*"/, '<html lang="zh-Hant-TW"')
    .replace(/\s*<script\b[\s\S]*?<\/script>/g, '')
    .replace(/\s*<link rel="(?:modulepreload|manifest)"[^>]*>/g, '');
  return head
    .replace('</head>', () => `<style>${STYLE}</style>\n  </head>`)
    .replace(/<body>[\s\S]*<\/body>/, () => `<body>\n${zhBody()}\n  </body>`);
}
