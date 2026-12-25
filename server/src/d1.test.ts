import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handle, LIMITS } from './app';
import { D1Store, TIES, type D1Like } from './store';
import { LEVELS } from '../../src/levels';
import { PLAYS_PER_UPLOAD } from '../../src/core/scores';

/** The real SQL, on Node's own SQLite. Node before 22.5 has none (CI, and the PC this is made on): skipped there. */
const sqlite: any = await import(/* @vite-ignore */ ['node', 'sqlite'].join(':')).catch(() => null);

/** The free plan's limit; a batch is one query. */
const QUERIES_PER_REQUEST = 50;

function setup() {
  const db = new sqlite.DatabaseSync(':memory:', { enableForeignKeyConstraints: false }); // Nothing may count on the database to delete the rest.
  db.exec(readFileSync('server/schema.sql', 'utf8'));
  let queries = 0;
  let written = 0;
  const prepare = (sql: string, values: any[] = []): any => {
    const run = () => {
      const changes = Number(db.prepare(sql).run(...values).changes);
      written += changes;
      return { meta: { changes } };
    };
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
  return { call, store, writes: () => written, tick: (ms: number) => (now += ms) };
}

describe.skipIf(!sqlite)('the database queries', () => {
  const plays = (n: number) => LEVELS.slice(0, n).map((l) => ({ level: l.id, version: l.version, keys: l.recommended.keys }));

  it('deleting an account forgets its password tries, and no one else’s', async () => {
    const { store } = setup();
    // Ids 1 and 10 to 12: the start of one key is also the start of another.
    const keys: string[] = [];
    for (let i = 1; i <= 12; i++) {
      const id = (await store.createUser(`player${i}`, 'x', 'x', 0))!;
      await store.hit(`pass|${id}|1.2.3.4`, 5, 0, 10);
      await store.hit(`confirm|${id}`, 5, 0, 10);
      keys.push(`pass|${id}|1.2.3.4`, `confirm|${id}`);
    }
    await store.deleteUser(1);
    const left = [];
    // A key that is still counted once refuses a limit of one.
    for (const key of keys) if (!(await store.hit(key, 6, 0, 1))) left.push(key);
    expect(left).toEqual(keys.slice(2));
  });

  it('sign up, save, limit, and delete', async () => {
    const { call, store, tick } = setup();
    const a = (await call('POST', '/signup', { username: 'ada', password: 'correct horse' })).body;
    expect((await call('POST', '/signup', { username: 'ada', password: 'correct horse' })).body.error).toBe('usernameTaken');
    expect((await call('PUT', '/save', { v: 1 }, a.token, { 'If-Match': '0' })).body.version).toBe(1);
    expect((await call('PUT', '/save', { v: 1 }, a.token, { 'If-Match': '0' })).status).toBe(409);
    expect((await call('PUT', '/save', { v: 2 }, a.token, { 'If-Match': '1' })).body.version).toBe(2);
    // Another device that still has version 1: it must merge first, not write over the newer save.
    expect((await call('PUT', '/save', { v: 'old' }, a.token, { 'If-Match': '1' })).status).toBe(409);
    expect((await call('GET', '/save', undefined, a.token)).body).toEqual({ version: 2, save: { v: 2 } });
    for (let i = 0; i < LIMITS.feedbackPerHour; i++) expect((await call('POST', '/feedback', { kind: 'idea', message: 'hi' }, a.token)).status).toBe(200);
    expect((await call('POST', '/feedback', { kind: 'idea', message: 'hi' }, a.token)).status).toBe(429);
    tick(60 * 60_000 + 1);
    expect((await call('POST', '/feedback', { kind: 'idea', message: 'hi' }, a.token)).status).toBe(200);
    expect((await call('DELETE', '/account', { password: 'correct horse' }, a.token)).status).toBe(200);
    expect(await store.userByName('ada')).toBeNull();
    expect(await store.getSave(1)).toBeNull();
    expect((await call('GET', '/save', undefined, a.token)).status).toBe(401);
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

  it('boards look at a limited number of rows, and still show the first ones in order', async () => {
    const { store } = setup();
    const l = LEVELS[0]!;
    for (let i = 1; i <= TIES * 2; i++) {
      const id = (await store.createUser(`p${i}`, 'x', 'x', 0))!;
      await store.putScores(id, [{ level: l.id, version: l.version, keys: 5, verified: i % 2 === 0, at: i }]);
      await store.setProgress(id, 9, 8, i);
    }
    await store.putScores(TIES * 2, [{ level: l.id, version: l.version, keys: 4, verified: true, at: 999 }]);
    const rows = await store.levelBoard(l.id, l.version, 20);
    expect(rows).toHaveLength(20);
    expect(rows.slice(0, 3).map((r) => r.username)).toEqual([`p${TIES * 2}`, 'p2', 'p4']);
    expect((await store.progressBoard(100)).slice(0, 2).map((r) => r.username)).toEqual(['p1', 'p2']);
    const s = (await store.score(3, l.id))!;
    expect(await store.rankBefore(l.id, l.version, s)).toBe(1);
    expect(await store.score(3, 'nothing')).toBeNull();
    expect(await store.saveBytes(3)).toBe(0);
    await store.putSave(3, '{"x":"字"}', 0, 7);
    expect([await store.saveBytes(3), await store.saveInfo(3)]).toEqual([11, { version: 1, updated: 7 }]);
  });

  it('counts password tries, locks, opens again, and cleans up', async () => {
    const { call, store, tick } = setup();
    const { token } = (await call('POST', '/signup', { username: 'ada', password: 'correct horse' })).body;
    const login = (password: string, ip: string) => call('POST', '/login', { username: 'ada', password }, undefined, { 'CF-Connecting-IP': ip });
    for (let i = 0; i < LIMITS.loginFails; i++) expect((await login('wrong', '6.6.6.6')).body.error).toBe('badLogin');
    expect((await login('correct horse', '6.6.6.6')).body.error).toBe('locked');
    expect((await login('correct horse', '1.1.1.1')).status).toBe(200);
    // The right password started the count over.
    for (let i = 0; i < LIMITS.loginFailsAll; i++) expect((await login('wrong', `10.0.0.${i}`)).body.error).toBe('badLogin');
    expect((await login('correct horse', '1.1.1.1')).body.error).toBe('locked');
    expect((await call('POST', '/password', { password: 'correct horse', newPassword: 'new password' }, token)).status).toBe(200);
    tick(LIMITS.lockMs + 1);
    expect((await login('new password', '1.1.1.1')).status).toBe(200);
    const now = tick(181 * 86_400_000);
    await store.cleanUp(now, now);
    expect((await call('GET', '/save', undefined, token)).status).toBe(401);
    expect(await store.hit('signup|local', now, 0, 1)).toBe(true);
  });

  it('writes the session at most once a day, however often the game asks', async () => {
    const { call, writes, tick } = setup();
    const { token } = (await call('POST', '/signup', { username: 'ada', password: 'correct horse' })).body;
    const before = writes();
    for (let i = 0; i < 60; i++) {
      tick(60_000);
      await call('GET', '/save', undefined, token);
    }
    expect(writes()).toBe(before);
    tick(86_400_000);
    await call('GET', '/save', undefined, token);
    expect(writes()).toBe(before + 1);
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
    // On a level's board, the same number of keys is the same place.
    expect((await call('GET', `/leaderboard/${LEVELS[0]!.id}`, undefined, b.token)).body.me).toMatchObject({ rank: 1 });
  });

  it('the game uploads few enough plays at once for the server that is live now', () => {
    // It made two queries per play and about seven more.
    expect(7 + 2 * PLAYS_PER_UPLOAD).toBeLessThanOrEqual(QUERIES_PER_REQUEST);
  });
});
