/**
 * What each request costs in Cloudflare's own database, run on this computer (never the live server).
 * `npm ci --ignore-scripts` in server/ first, then `npx vite-node scripts/server-load.ts [players]`.
 * Rows are the ones Cloudflare bills; time is the server code without the database, on this computer.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { handle } from '../server/src/app';
import { D1Store, type D1Like } from '../server/src/store';
import { emptySave } from '../src/core/storage';
import { LEVELS } from '../src/levels';

const players = Number(process.argv[2] ?? 1000);
const wrangler = (await import(/* @vite-ignore */ '../server/node_modules/wrangler/wrangler-dist/cli.js' as string)) as {
  getPlatformProxy(o: unknown): Promise<{ env: { DB: any }; dispose(): Promise<void> }>;
};
const dir = mkdtempSync(join(tmpdir(), 'vim-load-'));
const { env, dispose } = await wrangler.getPlatformProxy({ configPath: 'server/wrangler.toml', persist: { path: dir } });
const db = env.DB;

const cost = { read: 0, written: 0, queries: 0, wait: 0 };
const count = async <T>(run: () => Promise<T>): Promise<T> => {
  const from = performance.now();
  const r = await run();
  cost.wait += performance.now() - from;
  cost.queries++;
  for (const x of (Array.isArray(r) ? r : [r]) as { meta: { rows_read: number; rows_written: number } }[]) {
    cost.read += x.meta.rows_read;
    cost.written += x.meta.rows_written;
  }
  return r;
};
const wrap = (s: any): any => ({
  raw: s,
  bind: (...v: unknown[]) => wrap(s.bind(...v)),
  first: async () => (await count<any>(() => s.all())).results[0] ?? null,
  all: () => count(() => s.all()),
  run: () => count(() => s.run()),
});
const store = new D1Store({ prepare: (sql: string) => wrap(db.prepare(sql)), batch: (list: any[]) => count(() => db.batch(list.map((s) => s.raw))) } as unknown as D1Like);

for (const sql of readFileSync('server/schema.sql', 'utf8').replace(/--.*$/gm, '').split(';')) if (sql.trim()) await db.prepare(sql).run();

let now = Date.UTC(2026, 11, 24);
async function call(name: string, method: string, path: string, body?: unknown, token?: string, headers: Record<string, string> = {}) {
  Object.assign(cost, { read: 0, written: 0, queries: 0, wait: 0 });
  const text = body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body);
  const from = performance.now();
  const res = await handle(
    new Request(`http://local${path}`, { method, headers: { ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(text ? { body: text } : {}) }),
    store,
    { origins: [], iterations: 100_000, now: () => now },
  );
  const answer = await res.text();
  const own = performance.now() - from - cost.wait;
  if (name) console.log(`${name.padEnd(46)} ${String(res.status).padStart(3)}  read ${String(cost.read).padStart(6)}  written ${String(cost.written).padStart(3)}  queries ${String(cost.queries).padStart(2)}  ${own.toFixed(1).padStart(6)} ms  ${(answer.length / 1024).toFixed(1).padStart(7)} KB`);
  return { ...(JSON.parse(answer) as any), tag: res.headers.get('ETag')?.replace(/"/g, '') };
}

/** A save with `n` plays of about 40 keys each, as after months of playing. */
function bigSave(n: number) {
  const s = emptySave();
  for (let i = 0; i < n; i++) {
    const l = LEVELS[i % LEVELS.length]!;
    const keys = Array.from({ length: 40 }, (_, k) => ({ key: 'hjkl'[k % 4]!, t: k * 180 }));
    s.records.push({ levelId: l.id, levelVersion: l.version, startedAt: now + i, keys, totalKeys: 40, stars: 2, completed: true } as never);
  }
  return JSON.stringify(s);
}

// A busy database: every player finished every level the best way, so they all tie.
const ids = LEVELS.slice(0, 5);
const chunk = 100;
for (let i = 0; i < players; i += chunk) {
  const rows = Array.from({ length: Math.min(chunk, players - i) }, (_, j) => i + j + 1);
  await db.batch(
    rows.flatMap((n) => [
      db.prepare("INSERT INTO users (id, username, pass, recovery, created) VALUES (?, ?, 'x', 'x', 0)").bind(n, `p${n}`),
      db.prepare('INSERT INTO progress (user_id, done, furthest, updated) VALUES (?, ?, ?, 0)').bind(n, LEVELS.length, LEVELS.length - 1),
      ...ids.map((l) => db.prepare('INSERT INTO scores (user_id, level, version, keys, verified, at) VALUES (?, ?, ?, ?, 1, ?)').bind(n, l.id, l.version, l.recommended.keys.length, n)),
    ]),
  );
}

console.log(`${players} players, all tied on the levels asked for\n`);
const { token } = await call('sign up', 'POST', '/signup', { username: 'ada', password: 'correct horse' });
await call('sign in', 'POST', '/login', { username: 'ada', password: 'correct horse' });
await call('first save, 10 plays', 'PUT', '/save', bigSave(10), token, { 'If-Match': '0' });
await call('get the save, 10 plays', 'GET', '/save', undefined, token);
await call('save again, 1000 plays', 'PUT', '/save', bigSave(1000), token, { 'If-Match': '1' });
const got = await call('get the save, 1000 plays', 'GET', '/save', undefined, token);
await call('get the save, nothing new', 'GET', `/save?have=${got.tag}`, undefined, token);
now += 60_000;
const play = (l: (typeof LEVELS)[number]) => ({ level: l.id, version: l.version, keys: l.recommended.keys });
await call('one new score', 'POST', '/scores', { scores: [play(LEVELS[0]!)], done: [LEVELS[0]!.id] }, token);
await call('20 new scores', 'POST', '/scores', { scores: LEVELS.slice(1, 21).map(play), done: LEVELS.slice(0, 21).map((l) => l.id) }, token);
await call('the board of a level, signed in', 'GET', `/leaderboard/${LEVELS[0]!.id}`, undefined, token);
await call('the board of a level, no account', 'GET', `/leaderboard/${LEVELS[0]!.id}`);
await call('the progress board', 'GET', '/leaderboard', undefined, token);
await call('anonymous stats, 3 events', 'POST', '/stats', { events: ['start', 'finish', 'quit'].map((kind) => ({ kind, level: LEVELS[0]!.id, version: LEVELS[0]!.version, keys: 5 })) });
await dispose();
rmSync(dir, { recursive: true, force: true });
process.exit(0);
