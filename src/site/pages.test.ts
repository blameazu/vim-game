import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEVELS, TASKS } from '../levels';
import { pathOf, screenOf } from '../ui/routes';
import { headTags, pageHtml, SITE_PAGES, sitemap, ZH_PAGE } from './pages';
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
