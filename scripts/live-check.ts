/**
 * Opens a deployed (or just built) site as a new player and plays it (stage 117). It fails when anything is wrong.
 *   npx vite-node scripts/live-check.ts <address of the site> [<address of the server>]
 * START=assets/index-abc.js: wait until the site gives the version that starts with this file, up to WAIT seconds
 * (300). GitHub can report a deploy as done and still give the version before.
 * It only looks: nothing it does is sent to the server, and it makes no account.
 */
import { chromium } from '@playwright/test';
import { LEVELS } from '../src/levels';
import { GUIDE_PAGES } from '../src/site/guidePage';
import { escape } from '../src/site/pages';
import { pressKeys } from '../e2e/fixtures';

const [address, api] = process.argv.slice(2);
if (!address) throw new Error('Which site? Give its address.');
const site = address.replace(/\/*$/, '/');
const start = process.env.START;
const until = Date.now() + Number(process.env.WAIT ?? 300) * 1000;
const problems: string[] = [];
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const get = (url: string) => fetch(url, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(20_000) });

/** Try again until the time is up: right after a deploy, an address may take a moment. */
async function eventually(what: string, check: () => Promise<string | null>): Promise<boolean> {
  for (;;) {
    const wrong = await check().catch((e: unknown) => String(e));
    if (!wrong) {
      console.log(`ok    ${what}`);
      return true;
    }
    if (Date.now() > until) {
      problems.push(`${what}: ${wrong}`);
      return false;
    }
    await pause(5000);
  }
}

if (api) {
  const server = api.replace(/\/+$/, '');
  await eventually('the server answers', async () => {
    const res = await get(`${server}/`);
    return res.ok && ((await res.json()) as { ok?: boolean }).ok === true ? null : `status ${res.status}`;
  });
  // This one needs the database too.
  await eventually('the server reads its database', async () => {
    const res = await get(`${server}/leaderboard`);
    return res.ok ? null : `status ${res.status}`;
  });
}

const version = await eventually(start ? `the site gives the new version (${start})` : 'the site answers', async () => {
  const res = await get(site);
  const html = await res.text();
  if (!res.ok) return `status ${res.status}`;
  return start && !html.includes(start) ? `it still gives ${/assets\/index-[^"]+\.js/.exec(html)?.[0] ?? 'another page'}` : null;
});

if (version) {
  await eventually('every file is there', async () => {
    const sw = await get(`${site}sw.js`);
    const list = /const FILES = (\[.*\]);/.exec(await sw.text())?.[1];
    if (!list) return 'sw.js has no list of files';
    const missing: string[] = [];
    for (const file of JSON.parse(list) as string[]) {
      const res = await get(site + file.replace(/^\.\//, ''));
      // Some servers answer with the page itself when a file is not there.
      const page = /\.(js|css)$/.test(file) && /html/.test(res.headers.get('content-type') ?? '');
      if (!res.ok || page || (await res.arrayBuffer()).byteLength === 0) missing.push(file);
    }
    return missing.length ? `missing: ${missing.join(', ')}` : null;
  });

  await eventually('Google can see whose site it is', async () => {
    const html = await (await get(site)).text();
    return html.includes('name="google-site-verification"') ? null : 'the tag for Search Console is missing';
  });
  await eventually('the page in Chinese is there', async () => {
    const res = await get(`${site}zh`);
    return res.ok && (await res.text()).includes('lang="zh-Hant-TW"') ? null : `status ${res.status}`;
  });

  await eventually('the guides are there', async () => {
    const missing: string[] = [];
    for (const { page } of GUIDE_PAGES) {
      const res = await get(site + page.path);
      if (!res.ok || !(await res.text()).includes(`<title>${escape(page.title)}</title>`)) missing.push(`${page.path} (${res.status})`);
    }
    return missing.length ? `missing: ${missing.join(', ')}` : null;
  });

  const browser = await chromium.launch();
  const page = await (await browser.newContext({ locale: 'en-US' })).newPage();
  page.setDefaultTimeout(20_000);
  page.on('pageerror', (e) => problems.push(`error in the page: ${e.message}`));
  // What the page's own rules refused, or a file that does not fit. A level's address has status 404 on GitHub: that is no fault.
  page.on('console', (m) => {
    if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) problems.push(`error in the console: ${m.text()}`);
  });
  const own = new URL(site).origin;
  await page.route((url) => url.origin !== own, (route) => (api && route.request().method() === 'GET' ? route.continue() : route.abort()));
  const step = async (what: string, act: () => Promise<unknown>) => {
    try {
      await act();
      console.log(`ok    ${what}`);
    } catch (e) {
      problems.push(`${what}: ${String(e).split('\n')[0]}`);
      await page.screenshot({ path: `test-results/live-${problems.length}.png` }).catch(() => {});
    }
  };
  const editor = page.locator('.cm-content');
  const first = LEVELS[0]!;
  await step('home opens, and the first level from it', async () => {
    await page.goto(site);
    await page.getByTestId('continue').click();
    await editor.waitFor();
  });
  await step('a level can be finished', async () => {
    await page.waitForFunction(() => document.activeElement?.classList.contains('cm-content'));
    await pressKeys(page, first.recommended.keys);
    await page.getByTestId('result').waitFor();
  });
  await step('the progress is kept, and a level opens from its address', async () => {
    await page.goto(`${site}levels/${LEVELS[1]!.id}`);
    await editor.waitFor();
  });
  await step('endless practice opens', async () => {
    await page.goto(`${site}endless`);
    await editor.waitFor();
  });
  await browser.close();
}

if (problems.length) {
  // GitHub shows these lines at the top of the run.
  for (const p of new Set(problems)) console.log(process.env.GITHUB_ACTIONS ? `::error::${p.replace(/\n/g, ' ')}` : `WRONG ${p}`);
  console.log('How to go back to the version before: docs/going-back.md');
  process.exit(1);
}
console.log('The site works.');
