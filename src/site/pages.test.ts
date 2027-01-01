import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEVELS, TASKS } from '../levels';
import { pathOf, screenOf } from '../ui/routes';
import { headTags, pageHtml, SITE_PAGES, sitemap, ZH_PAGE } from './pages';
import { GUIDE_PAGES, guideHtml } from './guidePage';
import { GUIDES } from './guides';
import { zhBody, zhHtml } from './zhPage';

const SITE = 'https://example.test/game/';

describe('pages for link previews and search', () => {
  it.each(SITE_PAGES.map((p) => [p.path || 'home', p] as const))('%s is a page of the game, with a preview that fits', (_, p) => {
    const screen = screenOf(p.path, '');
    expect(screen.name === 'select').toBe(p.path === '');
    expect(pathOf(screen).split('?')[0]).toBe(p.path);
    // Longer text is cut off in search results and chat apps.
    expect(p.title.length).toBeLessThanOrEqual(65);
    expect(p.description.length).toBeLessThanOrEqual(160);
    const png = readFileSync(`public/${p.image}`);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    // Some chat apps ignore larger pictures.
    expect(png.length).toBeLessThan(300_000);
  });

  it('writes full addresses and escapes the text', () => {
    const tags = headTags({ path: 'a', title: 'x < "y" & z', description: 'd', image: 'i.png', imageAlt: 'alt' }, SITE);
    expect(tags).toContain('<title>x &lt; &quot;y&quot; &amp; z</title>');
    expect(tags).toContain(`rel="canonical" href="${SITE}a"`);
    expect(tags).toContain(`og:image" content="${SITE}i.png"`);
  });

  it('replaces only the marked part of index.html, also a second time', () => {
    const html = readFileSync('index.html', 'utf8');
    const home = pageHtml(html, SITE_PAGES[0]!, SITE);
    const other = pageHtml(home, SITE_PAGES[1]!, SITE);
    expect(other).toBe(pageHtml(html, SITE_PAGES[1]!, SITE));
    expect(other.match(/<title>/g)).toHaveLength(1);
    expect(other).toContain('id="root"');
  });

  it('lists every page in the sitemap', () => {
    expect(sitemap(SITE).match(/<loc>/g)).toHaveLength(SITE_PAGES.length + 1);
  });
});

describe('the page in Chinese', () => {
  const body = zhBody();

  it('has a title and description that fit', () => {
    // A Chinese character is as wide as two letters, and search results cut by width.
    expect(ZH_PAGE.title.length).toBeLessThanOrEqual(32);
    expect(ZH_PAGE.description.length).toBeLessThanOrEqual(80);
  });

  it('and the game name each other as the same page in another language', () => {
    const [game, zh] = [headTags(SITE_PAGES[0]!, SITE), headTags(ZH_PAGE, SITE)];
    const links = (tags: string) => tags.match(/<link rel="alternate".*/g);
    expect(links(zh)).toHaveLength(3);
    expect(links(game)).toEqual(links(zh));
    expect(headTags(SITE_PAGES[1]!, SITE)).not.toContain('hreflang');
  });

  it('lists every chapter and the commands it teaches', () => {
    expect(body.match(/<section>/g)).toHaveLength(new Set(LEVELS.map((l) => l.chapter)).size);
    expect(body).toContain('<dt><code>Ctrl-r</code></dt>');
    expect(body).toContain(`${LEVELS.length} 關`);
    expect(body).toContain(`${TASKS.length} 個實際情境`);
    expect(body).not.toContain('undefined');
  });

  it('is the built page without the game', () => {
    const built = '<html lang="en"><head><!-- page --><title>x</title><!-- /page --><script type="module" src="/a.js"></script><link rel="modulepreload" href="/b.js"><link rel="stylesheet" href="/c.css"><script>go()</script></head><body><div id="root"></div></body></html>';
    const page = zhHtml(built, SITE);
    expect(page).toContain('<html lang="zh-Hant-TW">');
    expect(page).toContain('/c.css');
    expect(page).toContain(ZH_PAGE.title);
    expect(page).not.toMatch(/<script|modulepreload|id="root"/);
  });
});

describe('guides for people who search', () => {
  const BUILT = '<html lang="en"><head><!-- page --><title>x</title><!-- /page --><script type="module" src="/a.js"></script></head><body><div id="root"></div></body></html>';
  /** As wide as it looks: a Chinese character counts for two letters. */
  const width = (s: string) => [...s].reduce((n, c) => n + (c > '\u2e80' ? 2 : 1), 0);

  it.each(GUIDE_PAGES.map((g) => [g.page.path, g] as const))('%s is complete, and its links lead somewhere', (path, g) => {
    expect(width(g.page.title)).toBeLessThanOrEqual(65);
    expect(width(g.page.description)).toBeLessThanOrEqual(160);
    const html = guideHtml(BUILT, g, SITE);
    expect(html).toContain(g.lang === 'en' ? '<html lang="en">' : '<html lang="zh-Hant-TW">');
    expect(html).not.toMatch(/<script|undefined/);
    const pages = new Set(['', 'zh', ...GUIDE_PAGES.map((p) => p.page.path)]);
    const links = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => new URL(m[1]!.replaceAll('&amp;', '&'), SITE + path));
    expect(links.length).toBeGreaterThan(GUIDES.length);
    for (const l of links) {
      const to = l.href.slice(SITE.length).split('?')[0]!;
      expect(pages.has(to) || to === `levels/${g.guide.level}`, l.href).toBe(true);
    }
  });

  it('name each other in the two languages, and are in the sitemap', () => {
    for (const { guide, page } of GUIDE_PAGES) {
      const tags = headTags(page, SITE);
      expect(tags).toContain(`hreflang="en" href="${SITE}guide/${guide.slug}"`);
      expect(tags).toContain(`hreflang="zh-Hant" href="${SITE}guide/zh/${guide.slug}"`);
      expect(sitemap(SITE, GUIDE_PAGES.map((g) => g.page))).toContain(`<loc>${SITE}${page.path}</loc>`);
    }
  });

  it('lead to the first level of a chapter, the one a new player can start with', () => {
    for (const g of GUIDES) {
      const level = LEVELS.find((l) => l.id === g.level)!;
      expect(LEVELS.find((l) => l.chapter === level.chapter)!.id, g.slug).toBe(g.level);
    }
  });

  it('have something to check in a real Vim in every row (scripts/guides-vim.ts)', () => {
    for (const g of GUIDES)
      for (const b of g.body)
        if ('rows' in b)
          for (const r of b.rows) {
            const e = r.demo ?? r.check;
            expect(r.leaving || (e?.from.split('¦').length === 2 && (e.to ?? e.copies) !== undefined), `${g.slug} ${r.keys}`).toBeTruthy();
          }
  });
});

describe('README', () => {
  it.each(['README.md', 'README.zh-TW.md'])('%s has the right numbers and pictures that exist', (file) => {
    const text = readFileSync(file, 'utf8');
    const chapters = new Set(LEVELS.map((l) => l.chapter)).size;
    const [numbers, tasks] = file === 'README.md' ? [`${LEVELS.length} levels in ${chapters} chapters`, `${TASKS.length} real tasks`] : [`${chapters} 章、${LEVELS.length} 關`, `${TASKS.length} 個實際情境`];
    expect(text).toContain(numbers);
    expect(text).toContain(tasks);
    const local = [...text.matchAll(/\]\((?!http)([^)#]+)/g)].map((m) => m[1]!);
    expect(local.length).toBeGreaterThan(3);
    expect(local.filter((f) => !existsSync(f))).toEqual([]);
  });
});
