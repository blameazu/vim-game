import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handle, type Config } from './app';
import { BoardCache } from './limits';
import { isCommonPassword } from './passwords';
import { MemoryStore } from './store';
import { LEVELS } from '../../src/levels';

/** Stage 82: what one player, or a stranger, must not be able to do to another. */

const ORIGIN = 'https://blameazu.github.io';

function setup() {
  const store = new MemoryStore();
  const now = Date.UTC(2026, 11, 24);
  const config: Config = { origins: [ORIGIN], iterations: 1000, now: () => now, boards: new BoardCache() };
  const call = async (method: string, path: string, body?: unknown, token?: string, headers: Record<string, string> = {}) => {
    const res = await handle(
      new Request(`https://api.example${path}`, {
        method,
        headers: { Origin: ORIGIN, 'CF-Connecting-IP': '1.2.3.4', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      }),
      store,
      config,
    );
    return { status: res.status, body: (await res.json()) as any, headers: res.headers };
  };
  const signup = async (username: string) => (await call('POST', '/signup', { username, password: `${username} likes vim` })).body as { token: string; recovery: string };
  return { store, call, signup };
}

const play = { level: LEVELS[0]!.id, version: LEVELS[0]!.version, keys: LEVELS[0]!.recommended.keys };

describe('one player and another', () => {
  it('a request only ever reaches the save of its own session, whatever else it names', async () => {
    const { call, signup, store } = setup();
    const ada = await signup('ada');
    const bob = await signup('bob');
    await call('PUT', '/save', { of: 'ada' }, ada.token, { 'If-Match': '0' });
    await call('PUT', '/save', { of: 'bob', user_id: 1, username: 'ada' }, bob.token, { 'If-Match': '0' });
    expect((await call('GET', '/save?user=ada&user_id=1&userId=1', undefined, bob.token)).body.save.of).toBe('bob');
    expect((await call('GET', '/save', undefined, ada.token)).body.save.of).toBe('ada');
    // Bob knows his own password only.
    expect((await call('DELETE', '/account', { password: 'bob likes vim', username: 'ada', userId: 1 }, bob.token)).status).toBe(200);
    expect(await store.userByName('ada')).not.toBeNull();
    expect((await call('GET', '/save', undefined, ada.token)).body.save.of).toBe('ada');
  });

  it('without a session, or with a made-up one, nothing personal answers', async () => {
    const { call, signup, store } = setup();
    await signup('ada');
    const stored = (store as unknown as { sessions: Map<string, unknown> }).sessions.keys().next().value as string;
    // The last one: what the database holds is not enough to sign in.
    for (const token of [undefined, 'x', '1', "' OR 1=1 --", stored]) {
      for (const [method, path, body] of [
        ['GET', '/save'],
        ['PUT', '/save', { v: 1 }],
        ['POST', '/scores', { scores: [play] }],
        ['POST', '/logout'],
        ['DELETE', '/account', { password: 'ada likes vim' }],
        ['POST', '/password', { password: 'ada likes vim', newPassword: 'another long one' }],
        ['POST', '/password', { password: 'ada likes vim', newRecovery: true }],
        ['GET', '/feedback'],
        ['GET', '/stats'],
      ] as const) {
        const r = await call(method, path, body, token, { 'If-Match': '0' });
        expect([method, path, token, r.status]).toEqual([method, path, token, 401]);
        expect(Object.keys(r.body)).toEqual(['error']);
      }
    }
  });

  it('boards show names and results, never ids, secrets or saves', async () => {
    const { call, signup } = setup();
    const ada = await signup('ada');
    await call('POST', '/scores', { scores: [play] }, ada.token);
    expect(Object.keys((await call('GET', `/leaderboard/${play.level}`)).body.rows[0]).sort()).toEqual(['at', 'keys', 'username', 'verified']);
    expect(Object.keys((await call('GET', '/leaderboard')).body.rows[0]).sort()).toEqual(['done', 'furthest', 'username']);
  });

  it('a deleted player is off the boards at once, and no address stays with the account', async () => {
    const { call, signup, store } = setup();
    const ada = await signup('ada');
    await call('POST', '/scores', { scores: [play] }, ada.token);
    expect((await call('GET', '/leaderboard')).body.rows).toHaveLength(1);
    expect((await call('GET', `/leaderboard/${play.level}`)).body.rows).toHaveLength(1);
    await call('POST', '/login', { username: 'ada', password: 'wrong one' });
    const before = store.hitCount();
    expect((await call('DELETE', '/account', { password: 'ada likes vim' }, ada.token)).status).toBe(200);
    expect((await call('GET', '/leaderboard')).body.rows).toHaveLength(0);
    expect((await call('GET', `/leaderboard/${play.level}`)).body.rows).toHaveLength(0);
    expect(store.hitCount()).toBe(before - 1);
    expect((await call('GET', '/save', undefined, ada.token)).status).toBe(401);
  });
});

describe('passwords', () => {
  it('refuses the ones that are guessed first', () => {
    for (const p of ['password', 'Password1', '12345678', '1234567890', '87654321', 'abcdefgh', 'aaaaaaaa', 'abababab', 'qwertyuiop', 'bluemoon', 'bluemoon1', 'bluemoon2026']) expect([p, isCommonPassword(p, 'bluemoon')]).toEqual([p, true]);
    for (const p of ['correct horse', 'long password', 'bluemoon over the hill', '我喜歡用鍵盤寫字', 'k3-vv0-plum']) expect([p, isCommonPassword(p, 'bluemoon')]).toEqual([p, false]);
  });

  it('at sign-up, when changing it, and with the recovery code', async () => {
    const { call, signup } = setup();
    expect((await call('POST', '/signup', { username: 'bob', password: '12345678' })).body.error).toBe('commonPassword');
    const ada = await signup('ada_lovelace');
    expect((await call('POST', '/password', { password: 'ada_lovelace likes vim', newPassword: 'ada_lovelace1' }, ada.token)).body.error).toBe('commonPassword');
    expect((await call('POST', '/password', { username: 'ada_lovelace', recovery: ada.recovery, newPassword: 'password' })).body.error).toBe('commonPassword');
    // A refused password does not use up the code.
    expect((await call('POST', '/password', { username: 'ada_lovelace', recovery: ada.recovery, newPassword: 'a fine new one' })).status).toBe(200);
  });
});

describe('feedback', () => {
  it('is kept without characters that could act on the terminal it is read in', async () => {
    const { call, store } = setup();
    await call('POST', '/feedback', { kind: 'bug', message: 'a\u001b[2Jb\u0007\u202ec\r\nd\te', level: 'x\u001b]0;y', lang: 'en' });
    expect(store.feedback[0]).toMatchObject({ message: 'a[2Jbc\nd\te', level: 'x]0;y' });
    expect((await call('POST', '/feedback', { kind: 'bug', message: '\u001b\u0000' })).status).toBe(400);
  });
});

describe('the deployment', () => {
  it('leaves no earlier version open and logs no requests', () => {
    const toml = readFileSync('server/wrangler.toml', 'utf8');
    expect(toml).toMatch(/^preview_urls = false$/m);
    expect(toml).toMatch(/^\[observability\]\nenabled = false$/m);
  });

  it('lets the site in', () => {
    // Otherwise the browser throws every answer away, and accounts and boards look as if there were no connection.
    const origins = /^ORIGINS = "(.*)"$/m.exec(readFileSync('server/wrangler.toml', 'utf8'))![1]!.split(',');
    const site = /https:\/\/[a-z]+\.github\.io/.exec(readFileSync('README.md', 'utf8'))![0];
    expect(origins).toContain(site);
  });
});
