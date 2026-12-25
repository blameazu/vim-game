import { describe, expect, it } from 'vitest';
import { Api, ApiError, equal, sameSave } from './cloud';
import { addRecord, emptySave, type SaveData } from './storage';
import { handle } from '../../server/src/app';
import { MemoryStore } from '../../server/src/store';
import { LEVELS } from '../levels';

/** Two devices talking to the real server code, kept in memory. */
function devices() {
  const store = new MemoryStore();
  const config = { origins: ['https://game.example'], iterations: 1000 };
  const asked: string[] = [];
  const fetchFn = ((url: string, init?: RequestInit) => {
    asked.push(`${init?.method} ${url.replace('https://api.example', '')}`);
    return handle(new Request(url, { ...init, headers: { ...(init?.headers as Record<string, string>), Origin: 'https://game.example' } }), store, config);
  }) as typeof fetch;
  return { api: new Api('https://api.example', fetchFn), store, asked };
}

const finished = (s: SaveData, i: number, at: string) =>
  addRecord(s, { levelId: LEVELS[i]!.id, levelVersion: LEVELS[i]!.version, startedAt: at, keys: [], totalKeys: 9, stars: 2, completed: true, hintsUsed: 0 });

describe('cloud sync', () => {
  it('merges two devices through the server', async () => {
    const { api } = devices();
    const { token } = await api.signup('ada', 'correct horse');
    const phone = finished(emptySave(), 0, '2026-12-01T10:00:00.000Z');
    const laptop = finished(emptySave(), 1, '2026-12-02T10:00:00.000Z');
    const afterPhone = await api.sync(token, phone);
    expect(sameSave(afterPhone, phone)).toBe(true);
    const afterLaptop = await api.sync(token, laptop);
    expect(Object.keys(afterLaptop.best).sort()).toEqual([LEVELS[0]!.id, LEVELS[1]!.id].sort());
    // The phone gets the laptop's level on its next sync.
    const phoneAgain = await api.sync(token, afterPhone);
    expect(sameSave(phoneAgain, afterLaptop)).toBe(true);
  });

  it('retries when another device wrote in between', async () => {
    const { api, store } = devices();
    const { token } = await api.signup('ada', 'correct horse');
    await api.sync(token, finished(emptySave(), 0, '2026-12-01T10:00:00.000Z'));
    // Simulate a write that lands between this device's download and upload.
    const realPut = store.putSave.bind(store);
    let once = true;
    store.putSave = async (id: number, data: string, expected: number, now: number) => {
      if (once) {
        once = false;
        await realPut(id, JSON.stringify(finished(emptySave(), 2, '2026-12-03T10:00:00.000Z')), expected, now);
      }
      return realPut(id, data, expected, now);
    };
    const merged = await api.sync(token, finished(emptySave(), 1, '2026-12-02T10:00:00.000Z'));
    // The other device's level is merged in on the second try.
    expect(merged.best[LEVELS[2]!.id]).toBeDefined();
    expect(merged.best[LEVELS[1]!.id]).toBeDefined();
  });

  it('a reset on one device holds on every device, and later plays there are kept', async () => {
    const { api } = devices();
    const { token } = await api.signup('ada', 'correct horse');
    const old = finished(emptySave(), 0, '2026-12-01T10:00:00.000Z');
    await api.sync(token, old);
    const reset = await api.sync(token, { ...emptySave(), reset: { at: '2026-12-02T10:00:00.000Z', by: 'ada' } });
    expect(reset.best).toEqual({});
    // The other device still has the old level, and played another one after the reset.
    const other = await api.sync(token, finished(old, 1, '2026-12-03T10:00:00.000Z'));
    expect(Object.keys(other.best)).toEqual([LEVELS[1]!.id]);
    expect(other.records).toHaveLength(1);
    expect(sameSave(await api.sync(token, reset), other)).toBe(true);
  });

  it('reports server errors and an unreachable server', async () => {
    const { api } = devices();
    await expect(api.login('nobody', 'whatever1')).rejects.toMatchObject({ code: 'badLogin', status: 401 });
    const down = new Api('https://api.example', (() => Promise.reject(new TypeError('network'))) as typeof fetch);
    const e = await down.login('a', 'b').catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.code).toBe('offline');
  });

  it('treats an answer that breaks off halfway as no connection', async () => {
    const cut = new Api('https://api.example', (() => Promise.resolve(new Response('{"rows":[', { status: 200 }))) as typeof fetch);
    await expect(cut.levelBoard('hjkl')).rejects.toMatchObject({ code: 'offline' });
    const failed = new Api('https://api.example', (() => Promise.resolve(new Response('', { status: 502 }))) as typeof fetch);
    await expect(failed.levelBoard('hjkl')).rejects.toMatchObject({ code: 'server', status: 502 });
  });

  it('asks for little: one small request when nothing is new, and one upload for a finished level', async () => {
    const { api, store, asked } = devices();
    const { token } = await api.signup('ada', 'correct horse');
    const first = finished(emptySave(), 0, '2026-12-01T10:00:00.000Z');
    await api.sync(token, first);
    asked.length = 0;
    await api.sync(token, first);
    expect(asked).toEqual([expect.stringMatching(/^GET \/save\?have=1\.\d+$/)]);
    asked.length = 0;
    const second = finished(first, 1, '2026-12-02T10:00:00.000Z');
    expect(sameSave(await api.sync(token, second), second)).toBe(true);
    expect(asked).toEqual(['PUT /save']);
    // Another device: found by the small question, and by an upload that comes too late.
    const cur = (await store.getSave(1))!;
    await store.putSave(1, JSON.stringify(finished(second, 2, '2026-12-03T10:00:00.000Z')), cur.version, 5);
    const third = await api.sync(token, second);
    expect(Object.keys(third.best)).toHaveLength(3);
    await store.putSave(1, JSON.stringify(finished(third, 3, '2026-12-04T10:00:00.000Z')), cur.version + 1, 6);
    asked.length = 0;
    const all = await api.sync(token, finished(third, 4, '2026-12-05T10:00:00.000Z'));
    expect(Object.keys(all.best)).toHaveLength(5);
    expect(asked).toEqual(['PUT /save', 'GET /save', 'PUT /save']);
  });

  it('a restored backup loses nothing the player still has on a device', async () => {
    const { api, store } = devices();
    const { token } = await api.signup('ada', 'correct horse');
    let save = await api.sync(token, finished(emptySave(), 0, '2026-12-01T10:00:00.000Z'));
    const backup = await store.getSave(1);
    for (let i = 1; i < 4; i++) save = await api.sync(token, finished(save, i, `2026-12-0${i + 1}T10:00:00.000Z`));
    // Back to the old copy, while this tab still remembers the newer one.
    store.restore(1, backup!);
    await api.sync(token, save);
    expect(Object.keys(JSON.parse((await store.getSave(1))!.data).best)).toHaveLength(4);
    // The save is gone altogether.
    store.restore(1, null);
    await api.sync(token, save);
    expect(Object.keys(JSON.parse((await store.getSave(1))!.data).best)).toHaveLength(4);
  });

  it('asks for the same board only once in a while', async () => {
    const { api, asked } = devices();
    await api.levelBoard(LEVELS[0]!.id);
    await api.levelBoard(LEVELS[0]!.id);
    await api.levelBoard(LEVELS[1]!.id);
    expect(asked).toHaveLength(2);
  });
});

describe('comparing saves', () => {
  it('equal says what comparing the JSON with sorted fields says', () => {
    const json = (v: unknown): string =>
      Array.isArray(v) ? `[${v.map(json).join()}]`
      : v && typeof v === 'object' ? `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${json(x)}`).join()}}`
      : JSON.stringify(v);
    let seed = 7;
    const below = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const leaves = [0, 1, '1', '', 'a', true, false, null, undefined];
    const make = (depth: number): unknown => {
      const kind = below(depth > 0 ? 4 : 2);
      if (kind < 2) return leaves[below(leaves.length)];
      if (kind === 2) return Array.from({ length: below(3) }, () => make(depth - 1) ?? null);
      return Object.fromEntries(['a', 'b', 'c'].filter(() => below(2)).sort(() => below(3) - 1).map((k) => [k, make(depth - 1)]));
    };
    let same = 0;
    for (let i = 0; i < 20_000; i++) {
      const [a, b] = [make(3), make(3)];
      if (equal(a, b) !== (json(a) === json(b))) expect([a, b, equal(a, b)]).toEqual('the same answer as the JSON');
      if (equal(a, b)) same++;
      expect(equal(a, structuredClone(a))).toBe(true);
    }
    expect(same).toBeGreaterThan(500);
  });

  it('the order of growth lists does not matter, what is in them does', () => {
    const s = emptySave();
    const save = (dailies: string[], uses: string[]): SaveData => ({ ...s, growth: { ...s.growth, dailies, uses: { w: uses } } });
    expect(sameSave(save(['a', 'b'], ['x', 'y']), save(['b', 'a'], ['y', 'x']))).toBe(true);
    expect(sameSave(save(['a', 'b'], ['x', 'y']), save(['a', 'b'], ['x', 'z']))).toBe(false);
    expect(sameSave(save(['a'], []), save(['a', 'b'], []))).toBe(false);
  });
});
