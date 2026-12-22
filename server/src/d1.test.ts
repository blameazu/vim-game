import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handle, LIMITS } from './app';
import { D1Store, type D1Like } from './store';
import { LEVELS } from '../../src/levels';
import { PLAYS_PER_UPLOAD } from '../../src/core/scores';

/** The real SQL, on Node's own SQLite. Node before 22.5 has none (CI, and the PC this is made on): skipped there. */
const sqlite: any = await import(/* @vite-ignore */ ['node', 'sqlite'].join(':')).catch(() => null);

/** The free plan's limit; a batch is one query. */
const QUERIES_PER_REQUEST = 50;

function setup() {
  const db = new sqlite.DatabaseSync(':memory:');
  db.exec(readFileSync('server/schema.sql', 'utf8'));
  let queries = 0;
  const prepare = (sql: string, values: any[] = []): any => {
    const run = () => ({ meta: { changes: Number(db.prepare(sql).run(...values).changes) } });
    return {
      bind: (...v: any[]) => prepare(sql, v),
      first: async () => (queries++, db.prepare(sql).get(...values) ?? null),
      all: async () => (queries++, { results: db.prepare(sql).all(...values) }),
      run: async () => (queries++, run()),
      now: run,
    };
  };
  const d1 = { prepare, batch: async (list: any[]) => (queries++, list.map((s) => s.now())) } as unknown as D1Like;
  const store = new D1Store(d1);
  let now = Date.UTC(2026, 11, 8);
  const call = async (method: string, path: string, body?: unknown, token?: string, headers: Record<string, string> = {}) => {
    queries = 0;
    const res = await handle(
      new Request(`https://api.example${path}`, { method, headers: { ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }),
      store,
      { origins: [], iterations: 1000, adminToken: 'admin', now: () => now },
    );
    return { status: res.status, body: (await res.json()) as any, queries };
  };
  return { call, store, tick: (ms: number) => (now += ms) };
}

describe.skipIf(!sqlite)('the database queries', () => {
  const plays = (n: number) => LEVELS.slice(0, n).map((l) => ({ level: l.id, version: l.version, keys: l.recommended.keys }));

  it('sign up, save, limit, and delete', async () => {
    const { call, store, tick } = setup();
    const a = (await call('POST', '/signup', { username: 'ada', password: 'correct horse' })).body;
    expect((await call('POST', '/signup', { username: 'ada', password: 'correct horse' })).body.error).toBe('usernameTaken');
    expect((await call('PUT', '/save', { v: 1 }, a.token, { 'If-Match': '0' })).body.version).toBe(1);
    expect((await call('PUT', '/save', { v: 1 }, a.token, { 'If-Match': '0' })).status).toBe(409);
    expect((await call('PUT', '/save', { v: 2 }, a.token, { 'If-Match': '1' })).body.version).toBe(2);
    expect((await call('GET', '/save', undefined, a.token)).body).toEqual({ version: 2, save: { v: 2 } });
    for (let i = 0; i < LIMITS.feedbackPerHour; i++) expect((await call('POST', '/feedback', { kind: 'idea', message: 'hi' }, a.token)).status).toBe(200);
    expect((await call('POST', '/feedback', { kind: 'idea', message: 'hi' }, a.token)).status).toBe(429);
    tick(60 * 60_000 + 1);
    expect((await call('POST', '/feedback', { kind: 'idea', message: 'hi' }, a.token)).status).toBe(200);
    expect((await call('DELETE', '/account', { password: 'correct horse' }, a.token)).status).toBe(200);
    expect(await store.userByName('ada')).toBeNull();
  });

  it('keeps the best play per level, within the queries one request may make', async () => {
    const { call, store, tick } = setup();
    const { token } = (await call('POST', '/signup', { username: 'ada', password: 'correct horse' })).body;
    const r = await call('POST', '/scores', { scores: plays(LIMITS.scoresPerRequest) }, token);
    expect(r.status).toBe(200);
    expect(r.body.rejected).toEqual([]);
    expect(r.queries).toBeLessThanOrEqual(QUERIES_PER_REQUEST);
    const before = (await store.scores(1)).find((s) => s.level === LEVELS[0]!.id)!;
    tick(1000);
    await store.putScores(1, [{ ...before, keys: before.keys + 1, at: 5 }, { ...before, at: 6 }]);
    expect((await store.scores(1)).find((s) => s.level === before.level)).toEqual(before);
    await store.putScores(1, [{ ...before, keys: before.keys - 1, at: 7 }]);
    expect((await store.scores(1)).find((s) => s.level === before.level)).toMatchObject({ keys: before.keys - 1, at: 7 });
    expect((await call('GET', `/leaderboard/${before.level}`, undefined, token)).body.me).toMatchObject({ rank: 1 });
  });

  it('ranks whoever got to a level first', async () => {
    const { call, tick } = setup();
    const a = (await call('POST', '/signup', { username: 'ada', password: 'correct horse' })).body;
    const b = (await call('POST', '/signup', { username: 'bob', password: 'correct horse' })).body;
    for (const t of [a, b, a]) {
      await call('POST', '/scores', { scores: plays(1) }, t.token);
      tick(1000);
    }
    expect((await call('GET', '/leaderboard')).body.rows.map((x: any) => x.username)).toEqual(['ada', 'bob']);
  });

  it('the game uploads few enough plays at once for the server that is live now', () => {
    // It made two queries per play and about seven more.
    expect(7 + 2 * PLAYS_PER_UPLOAD).toBeLessThanOrEqual(QUERIES_PER_REQUEST);
  });
});
