import { describe, expect, it, vi } from 'vitest';
import { handle, LIMITS, type Config } from './app';
import { addressKey, BoardCache, BurstLimit } from './limits';
import { MemoryStore, type Store } from './store';
import { verifySecret, hashSecret, normalizeCode } from './crypto';
import { LEVELS } from '../../src/levels';
import { golfForDate } from '../../src/levels/golf';

const ORIGIN = 'https://blameazu.github.io';

function setup(store = new MemoryStore() as Store & MemoryStore, extra: Partial<Config> = {}) {
  let now = Date.UTC(2026, 11, 8);
  const config: Config = { origins: [ORIGIN], iterations: 1000, adminToken: 'admin-secret', now: () => now, ...extra };
  const call = async (method: string, path: string, opts: { body?: unknown; token?: string; ifMatch?: string | number; ip?: string; origin?: string | null; raw?: string } = {}) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', 'CF-Connecting-IP': opts.ip ?? '1.2.3.4' };
    if (opts.origin !== null) headers.Origin = opts.origin ?? ORIGIN;
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    if (opts.ifMatch !== undefined) headers['If-Match'] = `"${opts.ifMatch}"`;
    const res = await handle(
      new Request(`https://api.example${path}`, { method, headers, ...(opts.raw !== undefined ? { body: opts.raw } : opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}) }),
      store,
      config,
    );
    return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, any>, headers: res.headers };
  };
  const signup = async (username = 'ada', password = 'correct horse', ip?: string) => (await call('POST', '/signup', { body: { username, password }, ...(ip ? { ip } : {}) })).body;
  return { store, call, signup, tick: (ms: number) => (now += ms) };
}

describe('crypto', () => {
  it('hashes with a salt and checks without storing the secret', async () => {
    const a = await hashSecret('pw', 1000);
    const b = await hashSecret('pw', 1000);
    expect(a).not.toBe(b);
    expect(a).not.toContain('pw$');
    expect(await verifySecret('pw', a)).toBe(true);
    expect(await verifySecret('pw2', a)).toBe(false);
    expect(await verifySecret('pw', 'junk')).toBe(false);
    expect(normalizeCode('ab12-cd34 ef')).toBe('AB12CD34EF');
  });
});

describe('accounts', () => {
  it('signs up, logs in and out', async () => {
    const { call, signup } = setup();
    const s = await signup('Ada_1');
    expect(s.username).toBe('ada_1');
    expect(s.recovery).toMatch(/^([A-Z0-9]{4}-){4}[A-Z0-9]{4}$/);
    expect((await call('GET', '/save', { token: s.token })).status).toBe(200);
    expect((await call('POST', '/signup', { body: { username: 'ADA_1', password: 'another one' }, ip: '9.9.9.9' })).body.error).toBe('usernameTaken');
    const l = await call('POST', '/login', { body: { username: 'ada_1', password: 'correct horse' } });
    expect(l.status).toBe(200);
    expect((await call('POST', '/logout', { token: l.body.token })).status).toBe(200);
    expect((await call('GET', '/save', { token: l.body.token })).status).toBe(401);
    // The first session still works.
    expect((await call('GET', '/save', { token: s.token })).status).toBe(200);
  });

  it('rejects bad names and short passwords', async () => {
    const { call } = setup();
    expect((await call('POST', '/signup', { body: { username: 'a', password: 'long enough' } })).body.error).toBe('badUsername');
    expect((await call('POST', '/signup', { body: { username: 'no spaces', password: 'long enough' } })).body.error).toBe('badUsername');
    expect((await call('POST', '/signup', { body: { username: 'bob', password: 'short' } })).body.error).toBe('weakPassword');
    expect((await call('POST', '/signup', { raw: 'not json' })).status).toBe(400);
  });

  it('locks a username for a while after many wrong passwords', async () => {
    const { call, signup, tick } = setup();
    await signup();
    for (let i = 0; i < LIMITS.loginFailsAll; i++) {
      expect((await call('POST', '/login', { body: { username: 'ada', password: 'wrong' }, ip: `10.0.0.${i}` })).body.error).toBe('badLogin');
    }
    const locked = await call('POST', '/login', { body: { username: 'ada', password: 'correct horse' }, ip: '10.0.1.1' });
    expect(locked.body.error).toBe('locked');
    tick(LIMITS.lockMs + 1);
    expect((await call('POST', '/login', { body: { username: 'ada', password: 'correct horse' }, ip: '10.0.1.2' })).status).toBe(200);
  });

  it('limits sign-ups and logins per IP', async () => {
    const { call, signup } = setup();
    for (let i = 0; i < LIMITS.signupsPerHour; i++) expect((await signup(`user${i}`)).token).toBeTruthy();
    expect((await call('POST', '/signup', { body: { username: 'one_more', password: 'long enough' } })).body.error).toBe('rateLimited');
    for (let i = 0; i < LIMITS.loginsPer15Min; i++) await call('POST', '/login', { body: { username: 'user0', password: 'correct horse' }, ip: '5.5.5.5' });
    expect((await call('POST', '/login', { body: { username: 'user0', password: 'correct horse' }, ip: '5.5.5.5' })).body.error).toBe('rateLimited');
  });

  it('changes the password and logs out other devices', async () => {
    const { call, signup, store } = setup();
    const s = await signup();
    const other = (await call('POST', '/login', { body: { username: 'ada', password: 'correct horse' } })).body.token;
    expect((await call('POST', '/password', { token: s.token, body: { password: 'wrong', newPassword: 'new password' } })).status).toBe(401);
    expect((await call('POST', '/password', { token: s.token, body: { password: 'correct horse', newPassword: 'new password' } })).status).toBe(200);
    expect((await call('GET', '/save', { token: other })).status).toBe(401);
    expect((await call('GET', '/save', { token: s.token })).status).toBe(200);
    expect(store.sessionCount(1)).toBe(1);
    expect((await call('POST', '/login', { body: { username: 'ada', password: 'new password' } })).status).toBe(200);
  });

  it('resets a forgotten password with the recovery code, which then changes', async () => {
    const { call, signup } = setup();
    const s = await signup();
    const code = s.recovery.toLowerCase().replace(/-/g, ' ');
    expect((await call('POST', '/password', { body: { username: 'ada', recovery: 'AAAA-BBBB', newPassword: 'new password' } })).body.error).toBe('badRecovery');
    const r = await call('POST', '/password', { body: { username: 'ada', recovery: code, newPassword: 'new password' } });
    expect(r.status).toBe(200);
    expect(r.body.recovery).not.toBe(s.recovery);
    expect((await call('GET', '/save', { token: s.token })).status).toBe(401);
    expect((await call('GET', '/save', { token: r.body.token })).status).toBe(200);
    // The old code is used up.
    expect((await call('POST', '/password', { body: { username: 'ada', recovery: s.recovery, newPassword: 'again pass' } })).body.error).toBe('badRecovery');
  });

  it('gives a new recovery code to a signed-in player with the password', async () => {
    const { call, signup } = setup();
    const s = await signup();
    expect((await call('POST', '/password', { body: { password: 'correct horse', newRecovery: true } })).body.error).toBe('unauthorized');
    expect((await call('POST', '/password', { token: s.token, body: { password: 'wrong', newRecovery: true } })).body.error).toBe('badLogin');
    const r = await call('POST', '/password', { token: s.token, body: { password: 'correct horse', newRecovery: true } });
    expect(r.status).toBe(200);
    // The session and the password stay; only the code changed.
    expect((await call('GET', '/save', { token: s.token })).status).toBe(200);
    expect((await call('POST', '/login', { body: { username: 'ada', password: 'correct horse' } })).status).toBe(200);
    expect((await call('POST', '/password', { body: { username: 'ada', recovery: s.recovery, newPassword: 'new password' } })).body.error).toBe('badRecovery');
    expect((await call('POST', '/password', { body: { username: 'ada', recovery: r.body.recovery, newPassword: 'new password' } })).status).toBe(200);
  });

  it('deletes the account and its save with the password', async () => {
    const { call, signup, store } = setup();
    const s = await signup();
    await call('PUT', '/save', { token: s.token, ifMatch: 0, body: { version: 4 } });
    await call('POST', '/feedback', { token: s.token, body: { kind: 'idea', message: 'hi' } });
    expect((await call('DELETE', '/account', { token: s.token, body: { password: 'nope' } })).status).toBe(401);
    expect((await call('DELETE', '/account', { token: s.token, body: { password: 'correct horse' } })).status).toBe(200);
    expect(await store.userByName('ada')).toBeNull();
    expect(await store.getSave(1)).toBeNull();
    expect(store.feedback[0]!.userId).toBeNull();
    expect((await call('POST', '/login', { body: { username: 'ada', password: 'correct horse' } })).body.error).toBe('badLogin');
  });
});

describe('saves', () => {
  it('keeps the endless practice when a game from before stage 71 saves without it', async () => {
    const { call, signup } = setup();
    const { token } = await signup();
    const endless = { v: 1, devices: { a: { rev: 1, data: { v: 1 } } } };
    await call('PUT', '/save', { token, ifMatch: 0, body: { version: 4, endless } });
    expect((await call('PUT', '/save', { token, ifMatch: 1, body: { version: 5 } })).status).toBe(200);
    expect((await call('GET', '/save', { token })).body.save).toEqual({ version: 5, endless });
    // A newer game decides for itself, also about leaving devices out.
    await call('PUT', '/save', { token, ifMatch: 2, body: { version: 5, endless: { v: 1, devices: {} } } });
    expect((await call('GET', '/save', { token })).body.save.endless.devices).toEqual({});
    // No room for both: refused, and nothing is lost.
    const big = { v: 1, devices: { a: { rev: 2, data: 'x'.repeat(1_000_000) } } };
    await call('PUT', '/save', { token, ifMatch: 3, body: { version: 5, endless: big } });
    expect((await call('PUT', '/save', { token, ifMatch: 4, body: { version: 5, records: 'x'.repeat(1_000_000) } })).status).toBe(413);
    expect((await call('GET', '/save', { token })).body).toEqual({ version: 4, save: { version: 5, endless: big } });
  });

  it('stores a save with a version and refuses stale writes', async () => {
    const { call, signup } = setup();
    const { token } = await signup();
    expect((await call('GET', '/save', { token })).body).toEqual({ version: 0, save: null });
    expect((await call('PUT', '/save', { token, body: { a: 1 } })).status).toBe(428);
    const put = await call('PUT', '/save', { token, ifMatch: 0, body: { a: 1 } });
    expect(put.body.version).toBe(1);
    expect(put.headers.get('ETag')).toMatch(/^"1\.\d+"$/);
    // Another device still thinks the version is 0.
    const stale = await call('PUT', '/save', { token, ifMatch: 0, body: { a: 2 } });
    expect(stale.status).toBe(409);
    expect(stale.body).toEqual({ error: 'conflict', version: 1 });
    expect((await call('PUT', '/save', { token, ifMatch: 1, body: { a: 2 } })).body.version).toBe(2);
    expect((await call('GET', '/save', { token })).body).toEqual({ version: 2, save: { a: 2 } });
  });

  it('refuses saves that are too large or not an object', async () => {
    const { call, signup } = setup();
    const { token } = await signup();
    expect((await call('PUT', '/save', { token, ifMatch: 0, raw: '[1,2]' })).status).toBe(400);
    expect((await call('PUT', '/save', { token, ifMatch: 0, raw: JSON.stringify({ x: 'y'.repeat(LIMITS.saveBytes) }) })).status).toBe(413);
  });

  it('keeps sessions alive while the game is used, and ends them after 180 days without use', async () => {
    const { call, signup, tick } = setup();
    const { token } = await signup();
    tick(170 * 86_400_000);
    expect((await call('GET', '/save', { token })).status).toBe(200);
    tick(170 * 86_400_000);
    expect((await call('GET', '/save', { token })).status).toBe(200);
    tick(181 * 86_400_000);
    expect((await call('GET', '/save', { token })).status).toBe(401);
  });
});

describe('feedback', () => {
  it('takes feedback without an account, links a signed-in player, and only the admin can read it', async () => {
    const { call, signup, store } = setup();
    expect((await call('POST', '/feedback', { body: { kind: 'bug', message: '  letters vanish in Firefox ', level: 'append-a', lang: 'zh-TW' } })).status).toBe(200);
    const { token } = await signup();
    expect((await call('POST', '/feedback', { token, body: { kind: 'idea', message: 'more levels' } })).status).toBe(200);
    expect(store.feedback.map((f) => [f.kind, f.message, f.level, f.userId])).toEqual([
      ['bug', 'letters vanish in Firefox', 'append-a', null],
      ['idea', 'more levels', null, 1],
    ]);
    expect((await call('GET', '/feedback', { token })).status).toBe(401);
    const list = await call('GET', '/feedback', { token: 'admin-secret', origin: null });
    expect(list.body.feedback.map((f: { message: string }) => f.message)).toEqual(['more levels', 'letters vanish in Firefox']);
  });

  it('checks the message and limits how often one IP sends', async () => {
    const { call } = setup();
    expect((await call('POST', '/feedback', { body: { kind: 'spam', message: 'x' } })).status).toBe(400);
    expect((await call('POST', '/feedback', { body: { kind: 'bug', message: '   ' } })).status).toBe(400);
    expect((await call('POST', '/feedback', { body: { kind: 'bug', message: 'x'.repeat(LIMITS.feedbackChars + 1) } })).body.error).toBe('tooLong');
    for (let i = 0; i < LIMITS.feedbackPerHour - 0; i++) await call('POST', '/feedback', { body: { kind: 'other', message: `hi ${i}` }, ip: '7.7.7.7' });
    expect((await call('POST', '/feedback', { body: { kind: 'other', message: 'one more' }, ip: '7.7.7.7' })).body.error).toBe('rateLimited');
  });
});

describe('CORS', () => {
  it('answers the game and refuses other sites', async () => {
    const { call } = setup();
    const pre = await call('OPTIONS', '/save');
    expect(pre.status).toBe(204);
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect((await call('GET', '/', { origin: 'https://evil.example' })).status).toBe(403);
    expect((await call('GET', '/nope')).status).toBe(404);
  });
});

describe('leaderboard', () => {
  const move = LEVELS.find((l) => l.kind === 'move' && l.best.keys.length < l.recommended.keys.length)!;
  const edit = LEVELS.find((l) => l.kind === 'edit')!;
  const play = (l: (typeof LEVELS)[number], keys: readonly string[]) => ({ level: l.id, version: l.version, keys });

  it('replays movement plays, keeps each player’s best, and ranks them', async () => {
    const { call, signup, tick } = setup();
    const a = await signup('ada');
    const b = await signup('bob', 'correct horse', '5.6.7.8');
    const r = await call('POST', '/scores', { token: a.token, body: { scores: [play(move, move.recommended.keys), play(edit, edit.recommended.keys)] } });
    expect(r.body).toEqual({ verified: [move.id], unverified: [edit.id], rejected: [], old: [] });
    tick(1000);
    await call('POST', '/scores', { token: b.token, body: { scores: [play(move, move.best.keys)] } });
    // A worse play later does not replace the best one.
    await call('POST', '/scores', { token: b.token, body: { scores: [play(move, move.recommended.keys)] } });

    const board = await call('GET', `/leaderboard/${move.id}`, { token: a.token });
    expect(board.body.rows.map((x: any) => [x.username, x.keys, x.verified])).toEqual([
      ['bob', move.best.keys.length, true],
      ['ada', move.recommended.keys.length, true],
    ]);
    expect(board.body.me).toMatchObject({ keys: move.recommended.keys.length, rank: 2 });
    // Without an account the board is still public.
    expect((await call('GET', `/leaderboard/${move.id}`)).body.me).toBeNull();
    // As few keys as the first player, only later: the same place.
    await call('POST', '/scores', { token: a.token, body: { scores: [play(move, move.best.keys)] } });
    expect((await call('GET', `/leaderboard/${move.id}`, { token: a.token })).body.me).toMatchObject({ keys: move.best.keys.length, rank: 1 });
    expect((await call('GET', `/leaderboard/${edit.id}`)).body.rows[0]).toMatchObject({ username: 'ada', verified: false });
    expect((await call('GET', '/leaderboard/no-such-level')).status).toBe(404);

    const progress = await call('GET', '/leaderboard', { token: b.token });
    expect(progress.body.me).toBe('bob');
    expect(progress.body.rows.map((x: any) => [x.username, x.done])).toEqual([
      ['ada', 2],
      ['bob', 1],
    ]);
    expect(progress.body.rows[0].furthest).toBe(LEVELS.indexOf(edit) > LEVELS.indexOf(move) ? edit.id : move.id);
  });

  it('keeps the furthest level right when levels are added between the levels', async () => {
    const { call, signup, store } = setup();
    const a = await signup('ada');
    // Stored before the first stop was added: the place in the path of 141 levels.
    await store.setProgress((await store.userByName('ada'))!.id, 141, 140, 1);
    expect((await call('GET', '/leaderboard')).body.rows[0].furthest).toBe('select-challenge');
    // A stop is never the furthest level itself: older games do not know it.
    const stop = LEVELS.findIndex((l) => l.stop);
    await call('POST', '/scores', { token: a.token, body: { scores: [], done: LEVELS.slice(0, stop + 1).map((l) => l.id) } });
    expect((await call('GET', '/leaderboard')).body.rows[0]).toMatchObject({ done: stop + 1, furthest: LEVELS[stop - 1]!.id });
    // The same for a teaching level that was added between older ones.
    const added = LEVELS.findIndex((l) => l.id === 'jump-typing');
    await call('POST', '/scores', { token: a.token, body: { scores: [], done: LEVELS.slice(0, added + 1).map((l) => l.id) } });
    expect((await call('GET', '/leaderboard')).body.rows[0]).toMatchObject({ done: added + 1, furthest: LEVELS[added - 1]!.id });
  });

  it('counts levels the game lists as finished (any version) on the progress board only', async () => {
    const { call, signup } = setup();
    const a = await signup('ada');
    const done = [LEVELS[0]!.id, LEVELS[1]!.id, LEVELS[5]!.id, 'not-a-level'];
    const r = await call('POST', '/scores', { token: a.token, body: { scores: [play(move, move.recommended.keys)], done } });
    expect(r.status).toBe(200);
    const progress = await call('GET', '/leaderboard');
    const expected = new Set([move.id, ...done.slice(0, 3)]);
    expect(progress.body.rows[0]).toMatchObject({ username: 'ada', done: expected.size });
    expect(progress.body.rows[0].furthest).toBe(LEVELS[Math.max(5, LEVELS.indexOf(move))]!.id);
    // The list alone ranks nothing on the fewest-keys boards.
    expect((await call('GET', `/leaderboard/${LEVELS[5]!.id}`)).body.rows).toEqual(LEVELS[5]!.id === move.id ? expect.any(Array) : []);
    // A list without plays is fine; a bad list is not.
    expect((await call('POST', '/scores', { token: a.token, body: { scores: [], done: [LEVELS[0]!.id] } })).status).toBe(200);
    expect((await call('POST', '/scores', { token: a.token, body: { scores: [], done: 'x' } })).status).toBe(400);
  });

  it('rejects forged movement plays and plays of other levels', async () => {
    const { call, signup } = setup();
    const a = await signup('ada');
    const forged = [
      play(move, move.best.keys.slice(0, -1)), // stops before the last goal
      play(move, [...move.best.keys, 'h']), // keys after the end
      play(move, ['G', ...move.best.keys]), // a command the level does not allow
      { level: 'daily-1', version: 1, keys: ['j'] }, // not a main level
      { level: move.id, version: 1, keys: 'jj' }, // not a key list
    ];
    const r = await call('POST', '/scores', { token: a.token, body: { scores: forged } });
    expect(r.body.verified).toEqual([]);
    expect(r.body.rejected).toHaveLength(5);
    expect((await call('GET', `/leaderboard/${move.id}`)).body.rows).toEqual([]);
    // An older version of a level is not ranked.
    expect((await call('POST', '/scores', { token: a.token, body: { scores: [{ ...play(move, move.best.keys), version: move.version + 1 }] } })).body.old).toEqual([move.id]);
    expect((await call('POST', '/scores', { body: { scores: [] } })).status).toBe(401);
    expect((await call('POST', '/scores', { token: a.token, body: { scores: Array(LIMITS.scoresPerRequest + 1).fill(play(move, move.best.keys)) } })).body.error).toBe('tooMany');
  });

  it('forgets a deleted player', async () => {
    const { call, signup } = setup();
    const a = await signup('ada');
    await call('POST', '/scores', { token: a.token, body: { scores: [play(move, move.best.keys)] } });
    await call('DELETE', '/account', { token: a.token, body: { password: 'correct horse' } });
    expect((await call('GET', `/leaderboard/${move.id}`)).body.rows).toEqual([]);
    expect((await call('GET', '/leaderboard')).body.rows).toEqual([]);
  });
});

describe('daily shortest', () => {
  const play = (id: string, keys: readonly string[]) => ({ level: id, version: 1, keys });

  it('ranks replayed plays of today and yesterday, and refuses older days and forged plays', async () => {
    const { call, signup, tick } = setup();
    const a = await signup('ada');
    const today = golfForDate('2026-12-08');
    const yesterday = golfForDate('2026-12-07');
    const old = golfForDate('2026-12-06');
    const r = await call('POST', '/scores', {
      token: a.token,
      body: {
        scores: [
          play(today.id, today.best.keys),
          play(yesterday.id, yesterday.best.keys),
          play(old.id, old.best.keys),
          play(today.id, today.best.keys.slice(0, -1)),
          play('golf-nope', ['j']),
        ],
      },
    });
    expect(r.body.verified).toEqual([today.id, yesterday.id]);
    expect(r.body.rejected).toEqual([old.id, today.id, 'golf-nope']);
    const board = await call('GET', `/leaderboard/${today.id}`, { token: a.token });
    expect(board.body.rows).toEqual([expect.objectContaining({ username: 'ada', keys: today.best.keys.length, verified: true })]);
    expect((await call('GET', `/leaderboard/${old.id}`)).status).toBe(404);
    // The daily shortest is not a main level: it never counts on the progress board.
    expect((await call('GET', '/leaderboard')).body.rows).toEqual([]);
    // Two days later the puzzle is closed.
    tick(2 * 86_400_000);
    expect((await call('GET', `/leaderboard/${today.id}`)).status).toBe(404);
  });
});

describe('anonymous stats', () => {
  it('adds totals per main level version, ignores the rest, and only the admin reads them', async () => {
    const { call } = setup();
    const [a, b] = [LEVELS[0]!, LEVELS[1]!];
    const events = [
      { level: a.id, version: a.version, kind: 'start' },
      { level: a.id, version: a.version, kind: 'start' },
      { level: a.id, version: a.version, kind: 'finish', keys: 5, stars: 3 },
      { level: a.id, version: a.version, kind: 'quit' },
      { level: b.id, version: b.version, kind: 'finish', keys: 9, stars: 2, hint: true },
      { level: 'daily-1', version: 1, kind: 'start' }, // not a main level
      { level: a.id, version: a.version + 1, kind: 'start' }, // a version that does not exist
      { level: a.id, version: a.version, kind: 'finish' }, // no keys
      { level: a.id, version: a.version, kind: 'other' },
    ];
    const r = await call('POST', '/stats', { body: { events } });
    expect(r.status).toBe(200);
    expect(r.body.counted).toBe(5);
    expect((await call('GET', '/stats')).status).toBe(401);
    const s = await call('GET', '/stats', { token: 'admin-secret' });
    expect(s.body.levels).toEqual([
      { level: a.id, version: a.version, starts: 2, finishes: 1, quits: 1, keys: 5, hints: 0, stars3: 1, finishRate: 50, avgKeys: 5 },
      { level: b.id, version: b.version, starts: 0, finishes: 1, quits: 0, keys: 9, hints: 1, stars3: 0, finishRate: null, avgKeys: 9 },
    ]);
    expect((await call('POST', '/stats', { body: { events: 'x' } })).status).toBe(400);
    expect((await call('POST', '/stats', { body: { events: Array(101).fill(events[0]) } })).status).toBe(400);
  });

  it('limits uploads per IP', async () => {
    const { call } = setup();
    for (let i = 0; i < LIMITS.statsPerHour; i++) expect((await call('POST', '/stats', { body: { events: [] }, ip: '9.9.9.9' })).status).toBe(200);
    expect((await call('POST', '/stats', { body: { events: [] }, ip: '9.9.9.9' })).status).toBe(429);
  });
});

describe('rate limits', () => {
  it('lets a client that keeps trying back in once the counted uploads are an hour old', async () => {
    const { call, signup, tick } = setup(undefined, { burst: new BurstLimit() });
    const { token } = await signup();
    for (let i = 0; i < LIMITS.scoresPerHour; i++) expect((await call('POST', '/scores', { token, body: { scores: [] } })).status).toBe(200);
    // The game retries every 15 seconds. Refused tries used to count too, so it never got through again.
    for (let i = 0; i < 239; i++) {
      tick(15_000);
      expect((await call('POST', '/scores', { token, body: { scores: [] } })).status).toBe(429);
    }
    tick(16_000);
    expect((await call('POST', '/scores', { token, body: { scores: [] } })).status).toBe(200);
  });

  it('trying names that are taken or not allowed does not use up the sign-ups', async () => {
    const { call, signup } = setup();
    await signup('ada');
    for (let i = 0; i < LIMITS.signupsPerHour + 1; i++) expect((await call('POST', '/signup', { body: { username: 'ada', password: 'long enough' } })).body.error).toBe('usernameTaken');
    for (let i = 0; i < LIMITS.signupsPerHour + 1; i++) expect((await call('POST', '/signup', { body: { username: 'a', password: 'long enough' } })).body.error).toBe('badUsername');
    expect((await signup('ada_2')).token).toBeTruthy();
  });
});

describe('progress board', () => {
  it('ranks whoever got there first, also after they play on without new levels', async () => {
    const { call, signup, tick } = setup();
    const a = await signup('ada');
    const b = await signup('bob', 'correct horse', '5.6.7.8');
    const done = [LEVELS[0]!.id];
    await call('POST', '/scores', { token: a.token, body: { scores: [], done } });
    tick(1000);
    await call('POST', '/scores', { token: b.token, body: { scores: [], done } });
    tick(1000);
    await call('POST', '/scores', { token: a.token, body: { scores: [], done } });
    expect((await call('GET', '/leaderboard')).body.rows.map((r: any) => r.username)).toEqual(['ada', 'bob']);
  });
});

it('a broken address is a bad request, not a server error', async () => {
  const { call } = setup();
  expect((await call('GET', '/leaderboard/%E4%A')).status).toBe(400);
});

describe('guessing passwords', () => {
  const login = (password: string, ip: string) => ({ body: { username: 'ada', password }, ip });

  it('one address runs out of tries without locking the player out', async () => {
    const { call, signup, tick } = setup();
    await signup();
    for (let i = 0; i < LIMITS.loginFails; i++) expect((await call('POST', '/login', login('wrong', '6.6.6.6'))).body.error).toBe('badLogin');
    // Not even the right password works from there now.
    expect((await call('POST', '/login', login('correct horse', '6.6.6.6'))).body.error).toBe('locked');
    expect((await call('POST', '/login', login('correct horse', '1.1.1.1'))).status).toBe(200);
    tick(LIMITS.failWindowMs + 1);
    expect((await call('POST', '/login', login('correct horse', '6.6.6.6'))).status).toBe(200);
  });

  it('counts tries that arrive at the same moment', async () => {
    const { call, signup } = setup();
    await signup();
    const answers = await Promise.all(Array.from({ length: LIMITS.loginFailsAll * 2 }, (_, i) => call('POST', '/login', login('wrong', `10.0.0.${i}`))));
    expect(answers.filter((a) => a.body.error === 'badLogin').length).toBeLessThanOrEqual(LIMITS.loginFailsAll);
    expect((await call('POST', '/login', login('correct horse', '1.1.1.1'))).body.error).toBe('locked');
  });

  it('a signed-in player can change the password while strangers have locked the login', async () => {
    const { call, signup } = setup();
    const { token } = await signup();
    for (let i = 0; i < LIMITS.loginFailsAll; i++) await call('POST', '/login', login('wrong', `10.0.0.${i}`));
    expect((await call('POST', '/login', login('correct horse', '1.1.1.1'))).body.error).toBe('locked');
    expect((await call('POST', '/password', { token, body: { password: 'correct horse', newPassword: 'new password' } })).status).toBe(200);
  });

  it('limits guesses with a session, for the password and for deleting the account', async () => {
    const { call, signup, store } = setup();
    const { token } = await signup();
    for (let i = 0; i < LIMITS.loginFails; i++) {
      const r = i % 2 ? await call('DELETE', '/account', { token, body: { password: 'wrong' } }) : await call('POST', '/password', { token, body: { password: 'wrong', newPassword: 'new password' } });
      expect(r.body.error).toBe('badLogin');
    }
    expect((await call('DELETE', '/account', { token, body: { password: 'correct horse' } })).body.error).toBe('locked');
    expect(await store.userByName('ada')).not.toBeNull();
  });
});

describe('request limits', () => {
  it('counts an IPv6 network as one visitor', async () => {
    expect(addressKey('1.2.3.4')).toBe('1.2.3.4');
    expect(addressKey('::ffff:1.2.3.4')).toBe('1.2.3.4');
    expect(addressKey('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2::/64');
    expect(addressKey('2001:0db8:0001:0002:ffff:1:2:3')).toBe('2001:db8:1:2::/64');
    expect(addressKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(addressKey('2001:db8:1:3::1')).not.toBe(addressKey('2001:db8:1:2::1'));
    const { call, signup } = setup();
    for (let i = 0; i < LIMITS.signupsPerHour; i++) expect((await signup(`user${i}`, 'correct horse', `2001:db8:1:2::${i + 1}`)).token).toBeTruthy();
    expect((await call('POST', '/signup', { body: { username: 'one_more', password: 'long enough' }, ip: '2001:db8:1:2:9:9:9:9' })).body.error).toBe('rateLimited');
  });

  it('brakes a flood before it reaches the database, and lets go after a minute', async () => {
    const { call, signup, tick } = setup(undefined, { burst: new BurstLimit() });
    const { token } = await signup();
    for (let i = 0; i < LIMITS.savesPerMinute; i++) expect((await call('PUT', '/save', { token, ifMatch: i, body: { i }, ip: `10.0.0.${i}` })).status).toBe(200);
    expect((await call('PUT', '/save', { token, ifMatch: LIMITS.savesPerMinute, body: {} })).body.error).toBe('rateLimited');
    for (let i = 0; i < LIMITS.requestsPerMinute; i++) expect((await call('GET', '/', { ip: '8.8.8.8' })).status).toBe(200);
    const refused = await call('GET', '/leaderboard', { ip: '8.8.8.8' });
    expect(refused.status).toBe(429);
    // The game can read the answer.
    expect(refused.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect((await call('GET', '/leaderboard', { ip: '8.8.4.4' })).status).toBe(200);
    tick(60_000);
    expect((await call('GET', '/leaderboard', { ip: '8.8.8.8' })).status).toBe(200);
    expect((await call('PUT', '/save', { token, ifMatch: LIMITS.savesPerMinute, body: {} })).status).toBe(200);
  });

  it('measures a save in bytes and stops reading a body that is too large', async () => {
    const { call, signup, store } = setup();
    const { token } = await signup();
    // Under the limit in characters, over it in bytes: the database would refuse it.
    expect((await call('PUT', '/save', { token, ifMatch: 0, raw: JSON.stringify({ x: '字'.repeat(LIMITS.saveBytes / 2) }) })).status).toBe(413);
    expect((await call('PUT', '/save', { token, ifMatch: 0, body: { x: '字' } })).status).toBe(200);
    expect((await call('GET', '/save', { token })).body.save).toEqual({ x: '字' });
    // No length header and no end.
    let sent = 0;
    const endless = new ReadableStream({ pull: (c) => (sent++, c.enqueue(new Uint8Array(10_000).fill(32))) });
    const res = await handle(new Request('https://api.example/login', { method: 'POST', body: endless, duplex: 'half' } as RequestInit), store, { origins: [], iterations: 1000 });
    expect(res.status).toBe(413);
    expect(sent).toBeLessThan(10);
  });

  it('daily clean-up forgets old addresses and ended sessions only', async () => {
    const { call, signup, store, tick } = setup();
    const { token } = await signup();
    expect(store.hitCount()).toBeGreaterThan(0);
    const now = tick(181 * 86_400_000);
    await call('POST', '/login', { body: { username: 'ada', password: 'correct horse' } });
    await store.cleanUp(now - 60 * 60_000, now);
    expect(store.sessionCount(1)).toBe(1);
    expect((await call('GET', '/save', { token })).status).toBe(401);
    tick(60 * 60_000 + 1);
    await store.cleanUp(now + 1, now);
    expect(store.hitCount()).toBe(0);
  });
});

describe('a busy or broken server', () => {
  it('answers in a few bytes when the game already has the newest save, and in full after a restored backup', async () => {
    const { call, signup, store, tick } = setup();
    const { token } = await signup();
    const tagOf = (r: { headers: Headers }) => r.headers.get('ETag')!.slice(1, -1);
    const first = tagOf(await call('PUT', '/save', { token, ifMatch: 0, body: { a: 1 } }));
    expect((await call('GET', `/save?have=${first}`, { token })).body).toEqual({ version: 1, same: true });
    const backup = (await store.getSave(1))!;
    tick(1000);
    const second = tagOf(await call('PUT', '/save', { token, ifMatch: 1, body: { a: 2 } }));
    const got = await call('GET', `/save?have=${first}`, { token });
    expect([got.body, tagOf(got)]).toEqual([{ version: 2, save: { a: 2 } }, second]);
    // The backup comes back, and another device saves: version 2 again, but not the same save.
    store.getSave = async () => ({ ...backup, version: 2, updated: backup.updated + 5000, data: '{"a":3}' });
    store.saveInfo = async () => ({ version: 2, updated: backup.updated + 5000 });
    expect((await call('GET', `/save?have=${second}`, { token })).body).toEqual({ version: 2, save: { a: 3 } });
  });

  it('still hands out the save when the database takes no more writes today', async () => {
    const { call, signup, store, tick } = setup();
    const { token } = await signup();
    await call('PUT', '/save', { token, ifMatch: 0, body: { a: 1 } });
    tick(2 * 86_400_000);
    store.extendSession = () => Promise.reject(new Error('D1_ERROR: exceeded daily row write limit'));
    expect((await call('GET', '/save', { token })).body.save).toEqual({ a: 1 });
  });

  it('one account cannot save without end, and gets more room every day', async () => {
    const { call, signup, store, tick } = setup();
    const { token } = await signup();
    const realPut = store.putSave.bind(store);
    for (let i = 0; i < LIMITS.savesAtFirst; i++) await realPut(1, '{}', i, 0);
    expect((await call('PUT', '/save', { token, ifMatch: LIMITS.savesAtFirst, body: {} })).body.error).toBe('rateLimited');
    tick(2 * 60_000);
    expect((await call('PUT', '/save', { token, ifMatch: LIMITS.savesAtFirst, body: {} })).status).toBe(200);
    expect((await call('PUT', '/save', { token, ifMatch: LIMITS.savesAtFirst + 1, body: {} })).status).toBe(429);
  });

  it('in a nearly full database large saves stop growing, and everything else goes on', async () => {
    const { call, signup, store } = setup();
    const { token } = await signup();
    const save = (n: number) => ({ x: 'x'.repeat(n) });
    expect((await call('PUT', '/save', { token, ifMatch: 0, body: save(500_000) })).status).toBe(200);
    store.bytes = LIMITS.tightBytes + 1;
    expect((await call('PUT', '/save', { token, ifMatch: 1, body: save(500_000 + LIMITS.tightGrowth - 100) })).status).toBe(200);
    expect((await call('PUT', '/save', { token, ifMatch: 2, body: save(900_000) })).body.error).toBe('tooLarge');
    const bob = await signup('bob');
    expect((await call('PUT', '/save', { token: bob.token, ifMatch: 0, body: save(LIMITS.tightSaveBytes + 1) })).status).toBe(413);
    expect((await call('PUT', '/save', { token: bob.token, ifMatch: 0, body: save(LIMITS.tightSaveBytes - 100) })).status).toBe(200);
  });

  it('one address makes a limited number of accounts a day', async () => {
    const { signup, tick } = setup();
    let made = 0;
    for (let h = 0; h < 23; h++) {
      for (let i = 0; i < LIMITS.signupsPerHour; i++) if ((await signup(`p${h}_${i}`)).token) made++;
      tick(60 * 60_000 + 1);
    }
    expect(made).toBe(LIMITS.signupsPerDay);
    expect((await signup('elsewhere', 'correct horse', '5.6.7.8')).token).toBeTruthy();
    tick(24 * 60 * 60_000);
    expect((await signup('next_day')).token).toBeTruthy();
  });

  it('keeps a board for a moment, but shows a new score here at once', async () => {
    const { call, signup, store, tick } = setup(undefined, { boards: new BoardCache() });
    const ada = await signup('ada');
    const l = LEVELS[0]!;
    const looks = vi.spyOn(store, 'levelBoard');
    const board = async () => (await call('GET', `/leaderboard/${l.id}`)).body.rows.map((r: any) => r.username);
    expect([await board(), await board()]).toEqual([[], []]);
    expect(looks).toHaveBeenCalledTimes(1);
    await call('POST', '/scores', { token: ada.token, body: { scores: [{ level: l.id, version: l.version, keys: l.recommended.keys }] } });
    expect(await board()).toEqual(['ada']);
    tick(30_001);
    await board();
    expect(looks).toHaveBeenCalledTimes(3);
    // A failure is not kept.
    tick(30_001);
    looks.mockRejectedValueOnce(new Error('down'));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await call('GET', `/leaderboard/${l.id}`)).status).toBe(500);
    logged.mockRestore();
    expect(await board()).toEqual(['ada']);
  });
});

describe('one player and another', () => {
  it('a session only reaches its own save, scores and account', async () => {
    const { call, signup, store } = setup();
    const a = await signup('ada');
    const b = await signup('bob', 'battery staple', '5.6.7.8');
    await call('PUT', '/save', { token: a.token, ifMatch: 0, body: { owner: 'ada' } });
    // Naming someone else in the request changes nothing.
    const other = { username: 'ada', userId: 1, user_id: 1 };
    expect((await call('GET', '/save?user=1&username=ada', { token: b.token })).body).toEqual({ version: 0, save: null });
    expect((await call('PUT', '/save', { token: b.token, ifMatch: 1, body: { ...other } })).status).toBe(409);
    expect((await call('PUT', '/save', { token: b.token, ifMatch: 0, body: { ...other } })).status).toBe(200);
    expect((await call('GET', '/save', { token: a.token })).body.save).toEqual({ owner: 'ada' });
    await call('POST', '/scores', { token: b.token, body: { ...other, scores: [], done: [LEVELS[0]!.id] } });
    expect((await call('GET', '/leaderboard')).body.rows.map((r: any) => r.username)).toEqual(['bob']);
    expect((await call('POST', '/password', { token: b.token, body: { ...other, password: 'battery staple', newPassword: 'new password' } })).status).toBe(200);
    expect((await call('POST', '/login', { body: { username: 'ada', password: 'correct horse' } })).status).toBe(200);
    expect((await call('DELETE', '/account', { token: b.token, body: { ...other, password: 'new password' } })).status).toBe(200);
    expect(await store.userByName('ada')).not.toBeNull();
    // Every private route needs a session.
    for (const [m, p] of [['GET', '/save'], ['PUT', '/save'], ['POST', '/scores'], ['POST', '/logout'], ['DELETE', '/account'], ['GET', '/feedback'], ['GET', '/stats']] as const) {
      for (const token of [undefined, b.token, 'undefined', '1']) expect((await call(m, p, { ...(token ? { token } : {}), ...(m === 'GET' ? {} : { body: { password: 'x' } }) })).status, `${m} ${p}`).toBe(401);
    }
  });

  it('answers never hold password hashes, addresses or the text of an error', async () => {
    const { call, signup, store } = setup();
    const { token } = await signup();
    await call('POST', '/scores', { token, body: { scores: [], done: [LEVELS[0]!.id] } });
    const answers = await Promise.all([call('GET', '/save', { token }), call('GET', '/leaderboard', { token }), call('GET', `/leaderboard/${LEVELS[0]!.id}`, { token }), call('POST', '/login', { body: { username: 'ada', password: 'correct horse' } })]);
    for (const a of answers) expect(JSON.stringify(a.body)).not.toMatch(/pbkdf2|1\.2\.3\.4|recovery/);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    store.getSave = () => Promise.reject(new Error('D1_ERROR: no such table'));
    const broken = await call('GET', '/save', { token });
    expect([broken.status, broken.body]).toEqual([500, { error: 'server' }]);
    expect(logged.mock.calls).toEqual([['request failed', 'GET /save', 'Error: D1_ERROR: no such table']]);
    logged.mockRestore();
  });
});

it('an editing play with impossibly few keys is not ranked', async () => {
  const { call, signup } = setup();
  const { token } = await signup();
  const level = LEVELS.find((l) => l.kind === 'edit' && l.best.keys.length >= 10 && l.allowed.includes('x'))!;
  const send = async (keys: readonly string[]) => (await call('POST', '/scores', { token, body: { scores: [{ level: level.id, version: level.version, keys }] } })).body;
  expect((await send(['x'])).rejected).toEqual([level.id]);
  // Better than the best one known is possible, but not by this much.
  const n = level.best.keys.length;
  expect((await send(Array(n - Math.floor(n / 4) - 1).fill('x'))).rejected).toEqual([level.id]);
  expect((await send(level.best.keys)).unverified).toEqual([level.id]);
});
