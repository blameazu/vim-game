/**
 * What the site says about itself to those who do not run it: link previews in chat apps and search
 * engines. They read the HTML file as it is sent, and most ignore an address that answers "404 not found",
 * which GitHub Pages does for every page of a single-page game. So the build writes a real file, with its
 * own title and text, for each page worth sharing (vite.config.ts). The text is bilingual where friends
 * share links: one address has one preview, whatever the reader's language.
 */

export interface SitePage {
  /** Relative to the site, as in `pathOf` (src/ui/routes.ts). '' is the home page. */
  path: string;
  title: string;
  description: string;
  /** A 1200x630 picture in public/, made by scripts/shots.ts. */
  image: string;
  imageAlt: string;
  /**
   * Its links carry more after the `?` (a date, a friend's speed). Such a page names no address of its own:
   * some apps open that one instead of the link that was shared.
   */
  openLinks?: true;
  /** The same thing in the other language is at this address (`ZH_PAGE`). Search engines show each reader their own. */
  inBothLanguages?: true;
}

const HOME_IMAGE = { image: 'social.png', imageAlt: 'Two replays of one level: 13 keys the long way, 8 keys the recommended way.' };

export const SITE_PAGES: readonly SitePage[] = [
  {
    path: '',
    title: 'Vim Path Coach: learn Vim by playing',
    description: 'Short levels, one new command at a time, and a coach that shows which keys you wasted. Free, no account. 邊玩邊學 Vim，教練告訴你哪幾鍵多按了。',
    ...HOME_IMAGE,
    inBothLanguages: true,
  },
  {
    path: 'endless/daily',
    title: 'Can you beat this? The Vim daily set · 今日一組',
    description: 'The same 25 short rounds for everyone today. Play them and compare your speed. 每個人同樣的 25 回合，來比誰快。',
    image: 'social-daily.png',
    imageAlt: 'A round of the daily set: a text with one target to reach.',
    openLinks: true,
  },
  {
    path: 'endless',
    title: 'Endless Vim practice · Vim Path Coach',
    description: 'One target after another. It drills your weakest Vim moves and opens new ones as you get faster. 專練最弱的招式，練熟就開新招。',
    image: 'social-daily.png',
    imageAlt: 'A practice round: a text with one target to reach.',
  },
  {
    path: 'before-dark',
    title: 'Before dark: a Vim game against the night · Vim Path Coach',
    description: 'The night follows you along the path, and every extra key lets it closer. How far can you get with the Vim you know? 用學過的指令趕路，你能走多遠？',
    ...HOME_IMAGE,
  },
  {
    path: 'chapters',
    title: 'All chapters and Vim commands · Vim Path Coach',
    description: 'Every chapter of the game and the Vim commands it teaches, from i and Esc to macros and registers. Find a command and start there.',
    ...HOME_IMAGE,
  },
  {
    path: 'real-vim',
    title: 'Your first day in real Vim · Vim Path Coach',
    description: 'How to open a file, save and get out of Vim, what differs from the game, and a cheat sheet of the commands you know.',
    ...HOME_IMAGE,
  },
  {
    path: 'windows',
    title: 'Practice Vim split windows with the real Ctrl-W · Vim Path Coach',
    description: 'Split, move between and close Vim windows with the real keys, in full screen in your browser.',
    ...HOME_IMAGE,
  },
];

/**
 * A page about the game in Chinese, for people who search in Chinese (stage 152). The game itself has one address for
 * both languages, and a search engine reads that one in English. This page is not a screen of the game: src/site/zhPage.ts.
 */
export const ZH_PAGE: SitePage = {
  path: 'zh',
  title: 'Vim 教學遊戲：邊玩邊學，免安裝的中文練習',
  description: '從怎麼離開 Vim 開始，一次只學一招。過關後，教練會指出哪幾鍵多按了、怎麼走更好。免費，不用註冊，打開瀏覽器就能練習。',
  ...HOME_IMAGE,
  inBothLanguages: true,
};

export const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The part of index.html between these marks is about one page. */
const BLOCK = /<!-- page -->[\s\S]*?<!-- \/page -->/;

/** Both pages have to name both, themselves too. The game follows the browser's language, so it is also for everyone else. */
const languageLinks = (site: string): string[] =>
  [['en', ''], ['zh-Hant', ZH_PAGE.path], ['x-default', '']].map(([lang, path]) => `<link rel="alternate" hreflang="${lang}" href="${escape(site + path)}" />`);

/** The page's head tags. `site` is the full address of the site, with a slash at the end. */
export function headTags(page: SitePage, site: string): string {
  const url = escape(site + page.path);
  const title = escape(page.title);
  const description = escape(page.description);
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    ...(page.openLinks ? [] : [`<link rel="canonical" href="${url}" />`, `<meta property="og:url" content="${url}" />`]),
    ...(page.inBothLanguages && !page.openLinks ? languageLinks(site) : []),
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Vim Path Coach" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:image" content="${escape(site + page.image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escape(page.imageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join('\n    ');
}

/** index.html as the file of this page. Pages without the marks (the test harness) stay as they are. */
export const pageHtml = (html: string, page: SitePage, site: string): string => html.replace(BLOCK, () => `<!-- page -->\n    ${headTags(page, site)}\n    <!-- /page -->`);

/** For search engines: hand its address to them once (docs/questions.md). */
export const sitemap = (site: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...SITE_PAGES, ZH_PAGE].map((p) => `  <url><loc>${escape(site + p.path)}</loc></url>`).join('\n')}\n</urlset>\n`;
