import { describe, expect, it } from 'vitest';
import { Api, ApiError, sameSave } from './cloud';
import { addRecord, emptySave, type SaveData } from './storage';
import { handle } from '../../server/src/app';
import { MemoryStore } from '../../server/src/store';
import { LEVELS } from '../levels';

/** Two devices talking to the real server code, kept in memory. */
function devices() {
  const store = new MemoryStore();
  const config = { origins: ['https://game.example'], iterations: 1000 };
  const fetchFn = ((url: string, init?: RequestInit) =>
    handle(new Request(url, { ...init, headers: { ...(init?.headers as Record<string, string>), Origin: 'https://game.example' } }), store, config)) as typeof fetch;
  return { api: new Api('https://api.example', fetchFn), store };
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
    store.putSave = async (id: number, data: string, expected: number) => {
      if (once) {
        once = false;
        await realPut(id, JSON.stringify(finished(emptySave(), 2, '2026-12-03T10:00:00.000Z')), expected);
      }
      return realPut(id, data, expected);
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
});
