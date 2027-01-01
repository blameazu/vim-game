import type { Localized } from '../core/types';
import { GUIDES, type Block, type Effect, type Guide, type Row } from './guides';
import { escape, pageHtml, type SitePage } from './pages';

/** The guides (guides.ts) as pages: plain HTML with the game's own styles and no code, written by the build (vite.config.ts). */

export type GuideLanguage = 'en' | 'zh-TW';
const LANGUAGES: readonly GuideLanguage[] = ['en', 'zh-TW'];

export const guidePath = (slug: string, lang: GuideLanguage): string => `guide/${lang === 'en' ? '' : 'zh/'}${slug}`;
/** From a guide back to the site's start. */
const root = (lang: GuideLanguage) => (lang === 'en' ? '../' : '../../');

export const guidePage = (g: Guide, lang: GuideLanguage): SitePage => ({
  path: guidePath(g.slug, lang),
  title: say(g.title, lang),
  description: say(g.description, lang),
  image: 'social.png',
  imageAlt: 'Two replays of one level: 13 keys the long way, 8 keys the recommended way.',
  languages: { en: guidePath(g.slug, 'en'), zh: guidePath(g.slug, 'zh-TW') },
});

export const GUIDE_PAGES: readonly { guide: Guide; lang: GuideLanguage; page: SitePage }[] = GUIDES.flatMap((guide) => LANGUAGES.map((lang) => ({ guide, lang, page: guidePage(guide, lang) })));

function say(text: Localized, lang: GuideLanguage): string {
  const s = text[lang];
  if (s === undefined) throw new Error(`No ${lang} for: ${text.en}`);
  return s;
}

/** `code` in a text becomes a key, and [words](slug) a link to the guide beside this one. */
const rich = (s: string) => escape(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\[([^\]<]+)\]\(([a-z-]+)\)/g, '<a href="$2">$1</a>');

/** A text of an example: its lines, and the letter under the cursor marked. */
function text(s: string, cursor: string): string {
  const at = s.indexOf('¦');
  if (at < 0) return `<pre>${escape(s)}</pre>`;
  const under = s[at + 1];
  const has = under !== undefined && under !== '\n';
  // On an empty line there is no letter: the square stands on a space.
  return `<pre>${escape(s.slice(0, at))}<mark title="${cursor}">${has ? escape(under) : ' '}</mark>${escape(s.slice(at + (has ? 2 : 1)))}</pre>`;
}

function example(e: Effect, lang: GuideLanguage): string {
  const word = lang === 'en' ? { cursor: 'cursor', gives: 'becomes', copies: 'Copies' } : { cursor: '游標', gives: '變成', copies: '複製的內容' };
  const after = e.to !== undefined ? `<span class="guide-arrow" role="img" aria-label="${word.gives}">→</span>${text(e.to, word.cursor)}` : `<span class="guide-copies">${word.copies}</span>${text(e.copies!.replace(/\n$/, ''), word.cursor)}`;
  return `<div class="guide-example">${text(e.from, word.cursor)}${after}</div>`;
}

function rows(list: readonly Row[], lang: GuideLanguage): string {
  const shown = list.some((r) => r.demo);
  const head = lang === 'en' ? ['Keys', 'What it does', 'Example'] : ['按鍵', '作用', '例子'];
  return `<table class="guide-rows${shown ? ' guide-shown' : ''}">
<thead><tr>${head.slice(0, shown ? 3 : 2).map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
<tbody>
${list.map((r) => `<tr><th scope="row"><code>${escape(r.keys)}</code></th><td>${rich(say(r.does, lang))}</td>${shown ? `<td>${r.demo ? example(r.demo, lang) : ''}</td>` : ''}</tr>`).join('\n')}
</tbody>
</table>`;
}

function block(b: Block, lang: GuideLanguage): string {
  if ('h' in b) return `<h2>${rich(say(b.h, lang))}</h2>`;
  if ('p' in b) return `<p>${rich(say(b.p, lang))}</p>`;
  if ('list' in b) return `<ul>\n${b.list.map((t) => `<li>${rich(say(t, lang))}</li>`).join('\n')}\n</ul>`;
  if ('cases' in b) return b.cases.map(([q, a]) => `<h3>${rich(say(q, lang))}</h3>\n<p>${rich(say(a, lang))}</p>`).join('\n');
  return rows(b.rows, lang);
}

/** A heading and what is under it stay together. */
function sections(body: readonly Block[], lang: GuideLanguage): string {
  const parts: string[][] = [[]];
  for (const b of body) {
    if ('h' in b) parts.push([]);
    parts.at(-1)!.push(block(b, lang));
  }
  return parts.filter((p) => p.length).map((p) => `<section>\n${p.join('\n')}\n</section>`).join('\n');
}

/** A new player starts in that chapter (src/core/startLink.ts). */
const levelLink = (g: Guide, lang: GuideLanguage) => `${root(lang)}levels/${g.level}?start=1${lang === 'en' ? '' : '&amp;lang=zh-TW'}`;

export function guideBody(g: Guide, lang: GuideLanguage): string {
  const zh = lang !== 'en';
  const home = `${root(lang)}${zh ? '?lang=zh-TW' : ''}`;
  const other: GuideLanguage = zh ? 'en' : 'zh-TW';
  const others = GUIDES.filter((x) => x !== g).map((x) => `<li><a href="${root(lang)}${guidePath(x.slug, lang)}">${escape(say(x.name, lang))}</a></li>`);
  return `<div class="app about guide guide-${g.slug}">
<nav class="guide-top" aria-label="${zh ? '網站' : 'Site'}"><a class="about-name" href="${home}">Vim Path Coach</a> <a href="${root(lang)}${guidePath(g.slug, other)}" hreflang="${zh ? 'en' : 'zh-Hant'}" lang="${zh ? 'en' : 'zh-Hant-TW'}">${zh ? 'English' : '中文'}</a></nav>
<main>
<h1>${escape(say(g.h1, lang))}</h1>
<div class="guide-lead">
${g.lead.map((t) => `<p>${rich(say(t, lang))}</p>`).join('\n')}
</div>
<div class="guide-body">
${sections(g.body, lang)}
</div>
<section class="guide-play">
<h2>${zh ? '在遊戲裡練習' : 'Practice it in the game'}</h2>
<p>${rich(say(g.practice, lang))}</p>
<p><a class="btn btn-primary" href="${levelLink(g, lang)}">${zh ? '去練習' : 'Practice now'}</a> <span>${zh ? '免費，不用註冊，用電腦的瀏覽器就能玩' : 'Free, no account. Runs in your browser, on a computer.'}</span></p>
</section>
</main>
<nav class="guide-more" aria-label="${zh ? '其他說明' : 'More guides'}">
<h2>${zh ? '其他說明' : 'More guides'}</h2>
<ul>
${others.join('\n')}
<li><a href="${zh ? `${root(lang)}zh` : home}">${zh ? '這個遊戲在做什麼' : 'The game'}</a></li>
</ul>
</nav>
</div>`;
}

export const ABOUT_STYLE = `
.about { max-width: 960px; }
.about-name { margin: 0; font: 400 var(--fs-title) / 1.5 var(--font-title); }
.about h1 { margin: var(--space-5) 0 var(--space-3); font: 400 3rem / var(--lh-tight) var(--font-title); }
.about h2 { margin: var(--space-6) 0 var(--space-3); font: 400 var(--fs-big) / var(--lh-tight) var(--font-title); }
.about h3 { margin: var(--space-4) 0 var(--space-2); font: 400 var(--fs-title) / var(--lh-tight) var(--font-title); }
.about p, .about ul { max-width: 44em; }
.about .btn { display: inline-block; margin: var(--space-2) var(--space-3) var(--space-2) var(--space-1); }
.about code { padding: 1px 6px; background: var(--key-bg); color: var(--key-text); font: var(--fs-code) var(--font-code); font-variant-ligatures: none; white-space: nowrap; }
@media (max-width: 700px) { .about h1 { font-size: var(--fs-big); } }
`;

const STYLE = `
/* A short list needs half the page. */
@media (min-width: 701px), print {
  .guide-cheat-sheet .guide-body { columns: 2; column-gap: var(--space-6); }
  .guide-cheat-sheet .guide-body section { margin-bottom: var(--space-5); }
  .guide-cheat-sheet .guide-body h2 { margin-top: 0; break-after: avoid; }
  .guide-cheat-sheet tr { break-inside: avoid; }
}
.guide-cheat-sheet .guide-body { margin-top: var(--space-6); }
.guide-cheat-sheet thead { position: absolute; clip-path: inset(50%); }
.about a:not(.btn) { color: inherit; }
.guide-top { display: flex; justify-content: space-between; align-items: baseline; }
.guide p code, .guide li code, .guide h2 code, .guide h3 code { white-space: normal; overflow-wrap: anywhere; }
.guide h3 { font: 700 var(--fs-body) / var(--lh-body) var(--font-ui); }
.guide li { margin: var(--space-2) 0; }
.guide-lead { margin: var(--space-4) 0; padding: var(--space-3) var(--space-4); background: var(--bg-panel); box-shadow: var(--frame); }
.guide-lead p { margin: var(--space-2) 0; }
.guide-rows { width: 100%; border-collapse: collapse; }
.guide-rows th, .guide-rows td { padding: var(--space-2) var(--space-3) var(--space-2) 0; border-bottom: 1px solid var(--ink); text-align: left; vertical-align: top; font-weight: 400; }
.guide-rows tbody th { width: 9em; }
.guide-rows thead th { font-weight: 700; }
.guide-shown td:last-child { width: 50%; }
.guide-example { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
.guide-example pre { margin: 0; padding: 2px 8px; background: var(--bg-panel); font: var(--fs-code) / 1.5 var(--font-code); font-variant-ligatures: none; tab-size: 4; white-space: pre-wrap; overflow-wrap: anywhere; }
.guide-example mark { background: var(--ink); color: var(--bg-panel); }
.guide-play { margin-top: var(--space-6); padding: 1px var(--space-4) var(--space-3); background: var(--bg-panel); box-shadow: var(--frame); }
.guide-play h2 { margin-top: var(--space-4); }
@media (max-width: 700px) {
  .guide-rows thead { display: none; }
  .guide-rows tr { display: block; padding: var(--space-2) 0; border-bottom: 1px solid var(--ink); }
  .guide-rows th, .guide-rows tbody th, .guide-rows td, .guide-shown td:last-child { display: block; width: auto; border: 0; padding: var(--space-1) 0; }
}
@media print {
  .guide-top, .guide-play, .guide-more { display: none; }
  .guide h1 { font-size: 1.5rem; margin: 0; }
  .guide h2 { font-size: 1.1rem; margin: var(--space-3) 0 var(--space-1); break-after: avoid; }
  .guide-rows th, .guide-rows td { padding: 1px var(--space-2) 1px 0; font-size: 0.8rem; }
  .guide-rows tr { break-inside: avoid; }
}
`;

export const guideHtml = (built: string, { guide, lang, page }: (typeof GUIDE_PAGES)[number], site: string): string => plainPage(built, page, site, lang === 'en' ? 'en' : 'zh-Hant-TW', guideBody(guide, lang), ABOUT_STYLE + STYLE);

/** `built` is the game's index.html after the build: a page to read keeps its head but none of its code. */
export function plainPage(built: string, page: SitePage, site: string, lang: string, body: string, style: string): string {
  const head = pageHtml(built, page, site)
    .replace(/<html lang="[^"]*"/, `<html lang="${lang}"`)
    .replace(/\s*<script\b[\s\S]*?<\/script>/g, '')
    .replace(/\s*<link rel="(?:modulepreload|manifest)"[^>]*>/g, '');
  return head.replace('</head>', () => `<style>${style}</style>\n  </head>`).replace(/<body>[\s\S]*<\/body>/, () => `<body>\n${body}\n  </body>`);
}
