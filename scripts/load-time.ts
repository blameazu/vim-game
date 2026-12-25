/**
 * How long a new player on a slow connection and a slow computer waits (stage 100). Give it built versions to compare:
 *   npx vite-node scripts/load-time.ts [runs] name=folder/dist [name=folder/dist ...]
 * The connection is slowed down in this script's own server, not in the browser, so that the files the service
 * worker fetches take their share of it too, as on a real line. Each run is a first visit, versions take turns, and
 * the numbers are the middle and the longest of the runs, in milliseconds.
 * For a version with typefaces of its own (src/fonts) it also says when the last of their files that the screen needs
 * was there, counted from opening the page. "moved" is how far things jumped on the way (layout shift: 0.1 is the usual limit).
 * Settings: KBPS=1600, DELAY=150 (ms), SLOW=4 (times slower computer), ONLY=text in the name of a case.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, type Browser } from '@playwright/test';

const KBPS = Number(process.env.KBPS ?? 1600);
const DELAY = Number(process.env.DELAY ?? 150);
const SLOW = Number(process.env.SLOW ?? 4);
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

/** One line that every open download shares, a packet at a time in turn. */
function slowLine() {
  const waiting: { res: ServerResponse; body: Buffer; at: number }[] = [];
  let sent = 0;
  let last = performance.now();
  let room = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    room = waiting.length ? Math.min(room + ((now - last) * KBPS) / 8, 20_000) : 0;
    last = now;
    while (room >= 1400 && waiting.length) {
      const item = waiting.shift()!;
      const part = item.body.subarray(item.at, item.at + 1400);
      item.at += part.length;
      room -= part.length;
      sent += part.length;
      if (item.at >= item.body.length) item.res.end(part);
      else {
        item.res.write(part);
        waiting.push(item);
      }
    }
  }, 5);
  return { add: (res: ServerResponse, body: Buffer) => void waiting.push({ res, body, at: 0 }), sent: () => sent, stop: () => clearInterval(timer) };
}

async function serve(dist: string) {
  const line = slowLine();
  const packed = new Map<string, Buffer>();
  const server: Server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url!, 'http://x').pathname);
    let file = join(dist, path === '/' ? 'index.html' : path);
    let status = 200;
    if (!existsSync(file) || statSync(file).isDirectory()) {
      if (existsSync(`${file}.html`)) file += '.html';
      else [file, status] = [join(dist, '404.html'), 404];
    }
    if (!packed.has(file)) packed.set(file, gzipSync(readFileSync(file)));
    const body = packed.get(file)!;
    setTimeout(() => {
      // As GitHub Pages does: ten minutes in the browser's cache.
      res.writeHead(status, {
        'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-encoding': 'gzip', 'content-length': body.length,
        'cache-control': 'max-age=600',
      });
      line.add(res, body);
    }, DELAY);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${port}`, sent: line.sent, close: () => (line.stop(), server.closeAllConnections(), server.close()) };
}

interface Case {
  name: string;
  from: string;
  /** What to press, how long the player looks first, and what has to be there afterwards. */
  press?: string;
  look?: number;
  ready: string;
  /** Everything is stored for offline play already, and the player comes back. */
  stored?: boolean;
}

const EDITOR = '.cm-editor.cm-focused';
const CONTINUE = '[data-testid=continue]';
const ENDLESS = '[data-testid=intro-endless]';
const CASES: Case[] = [
  { name: 'home shows', from: '/', ready: CONTINUE },
  { name: 'home, press start at once: level', from: '/', press: CONTINUE, look: 0, ready: EDITOR },
  { name: 'home, press start after 1 s: level', from: '/', press: CONTINUE, look: 1000, ready: EDITOR },
  { name: 'home, press start after 3 s: level', from: '/', press: CONTINUE, look: 3000, ready: EDITOR },
  { name: 'home, press start after 10 s: level', from: '/', press: CONTINUE, look: 10_000, ready: EDITOR },
  { name: 'home, press endless at once', from: '/', press: ENDLESS, look: 0, ready: EDITOR },
  { name: 'home, press endless after 1 s', from: '/', press: ENDLESS, look: 1000, ready: EDITOR },
  { name: 'home, press endless after 3 s', from: '/', press: ENDLESS, look: 3000, ready: EDITOR },
  { name: 'link to a level', from: '/levels/survive-insert', ready: EDITOR },
  { name: 'link to endless', from: '/endless', ready: EDITOR },
  { name: 'stored: home shows', from: '/', ready: CONTINUE, stored: true },
  { name: 'stored: level', from: '/', press: CONTINUE, look: 1000, ready: EDITOR, stored: true },
  { name: 'stored: endless', from: '/', press: ENDLESS, look: 1000, ready: EDITOR, stored: true },
];

/** In the page, so that waiting for it costs the slow computer next to nothing. Times count from the press, or from the start. */
function watch(c: { press?: string; look?: number; ready: string }) {
  const w = window as unknown as { took?: number };
  let from = 0;
  let pressed = !c.press;
  let seen = 0;
  const look = () => {
    const now = performance.now();
    if (!pressed) {
      const button = document.querySelector<HTMLElement>(c.press!);
      if (button) seen ||= now;
      if (button && now - seen >= (c.look ?? 0)) {
        pressed = true;
        from = now;
        button.click();
      }
    } else if (document.querySelector(c.ready)) {
      w.took = now - from;
      return;
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

interface Took {
  ms: number;
  /** 0 without typefaces of the site's own. */
  letters: number;
  moved: number;
}

function watchMoves() {
  const w = window as unknown as { moved: number };
  w.moved = 0;
  new PerformanceObserver((list) => list.getEntries().forEach((e) => (w.moved += (e as unknown as { value: number }).value))).observe({ type: 'layout-shift', buffered: true });
}

async function once(browser: Browser, url: string, c: Case, locale: string): Promise<Took> {
  const context = await browser.newContext({ locale, viewport: { width: 1280, height: 800 } });
  try {
    const page = await context.newPage();
    if (c.stored) {
      await page.goto(url);
      await page.evaluate(async () => void (await navigator.serviceWorker.ready));
      await page.waitForFunction(() => navigator.serviceWorker.controller);
    }
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW });
    await page.addInitScript(watch, { press: c.press, look: c.look, ready: c.ready });
    await page.addInitScript(watchMoves);
    await page.goto(url + c.from, { waitUntil: 'commit' });
    const took = await page.waitForFunction(() => (window as unknown as { took?: number }).took, null, { timeout: 60_000, polling: 250 });
    const [letters, moved] = await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((done) => setTimeout(done, 200));
      const files = performance.getEntriesByType('resource').filter((e) => e.name.endsWith('.woff2') && e.name.startsWith(location.origin));
      return [Math.max(0, ...files.map((e) => (e as PerformanceResourceTiming).responseEnd)), (window as unknown as { moved: number }).moved] as const;
    });
    return { ms: Number(await took.jsonValue()), letters, moved };
  } finally {
    await context.close();
  }
}

const [first, ...rest] = process.argv.slice(2);
const runs = /^\d+$/.test(first ?? '') ? Number(first) : 5;
const versions = (/^\d+$/.test(first ?? '') ? rest : process.argv.slice(2)).map((v) => v.split('=') as [string, string]);
const servers = await Promise.all(versions.map(async ([name, dist]) => ({ name, ...(await serve(dist)) })));
const browser = await chromium.launch();
for (const locale of (process.env.LOCALES ?? 'zh-TW,en-US').split(',')) {
  for (const c of CASES.filter((x) => x.name.includes(process.env.ONLY ?? ''))) {
    const times = servers.map(() => [] as Took[]);
    for (let i = 0; i < runs; i++) for (const [n, s] of servers.entries()) times[n]!.push(await once(browser, s.url, c, locale));
    const text = times.map((t, n) => {
      const sorted = (of: keyof Took) => t.map((x) => x[of]).sort((a, b) => a - b);
      const middle = (of: keyof Took) => sorted(of)[Math.floor(t.length / 2)]!;
      const letters = `${middle('letters') ? `letters ${Math.round(middle('letters'))}, ` : ''}moved ${sorted('moved').at(-1)!.toFixed(3)}`;
      return `${servers[n]!.name} ${Math.round(middle('ms'))} (${Math.round(sorted('ms').at(-1)!)}) [${letters}]`;
    });
    console.log(`${locale}  ${c.name.padEnd(38)} ${text.join('   ')}`);
  }
}
await browser.close();
for (const s of servers) s.close();
