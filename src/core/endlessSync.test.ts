import { describe, expect, it } from 'vitest';
import { Api } from './cloud';
import { addRound, addSession, type Round } from './endless';
import { SAMPLES, STORAGE_KEY, emptyEndless, parseEndless, type EndlessData } from './endlessData';
import { SYNC_KEY, combine, loadEndless, resetEndless } from './endlessSync';
import { clearEndless, endlessSync, forgetParkedEndless, ownAfter, parkEndless, unparkEndless } from './endlessMerge';
import { rng } from '../levels/kata';
import { emptySave, type SaveData } from './storage';
import { handle } from '../../server/src/app';
import { MemoryStore } from '../../server/src/store';

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}
type Memory = ReturnType<typeof memory>;

function cloud() {
  const db = new MemoryStore();
  const config = { origins: ['https://game.example'], iterations: 1000 };
  const api = new Api('https://api.example', ((url: string, init?: RequestInit) =>
    handle(new Request(url, { ...init, headers: { ...(init?.headers as Record<string, string>), Origin: 'https://game.example' } }), db, config)) as typeof fetch);
  return { api, db };
}

const MOVES = ['h', 'j', 'k', 'l', 'w', 'b'];
let n = 0;
/** One finished round, saved the way the practice screen does it. */
function play(store: Memory, date: string, move = 'w', edit = false) {
  const { own, all } = loadEndless(store);
  const round: Round = { text: ['a b'], start: { line: 0, ch: 0 }, goal: { line: 0, ch: 2 }, best: ['w'], uses: [move], focus: move, ...(edit ? { target: ['a'] } : {}) };
  // Every round takes a different time, so each try can be told apart.
  let next = addRound(all, round, { used: 1 + (n % 3), ms: 300 + ++n }, date).data;
  next = addSession(next, { date, mode: 'endless', rounds: 1, kpm: 100 + n, accuracy: 1, streak: n });
  store.setItem(STORAGE_KEY, JSON.stringify(ownAfter(own, all, next)));
}
async function sync(api: Api, token: string, store: Memory, save: SaveData = emptySave(), joining = false) {
  const e = endlessSync(store);
  const merged = await api.sync(token, save, e, joining);
  e.done();
  return merged;
}
const total = (s: Memory) => loadEndless(s).all.totalRounds;
const day = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
/** Everything that is counted, without what depends on which device looks (the newest tries of the same day). */
const counted = ({ skills: _s, sessions, ...d }: EndlessData) => ({ ...d, sessions: sessions.length });

describe('endless practice in the account', () => {
  it('without another device nothing changes in what this one keeps', () => {
    const s = memory();
    play(s, day(0));
    const raw = parseEndless(s.getItem(STORAGE_KEY));
    expect(loadEndless(s).all).toEqual(raw);
    expect(s.getItem(SYNC_KEY)).toBeNull();
  });

  it('adds up rounds from before the account, on both devices, and says it once', async () => {
    const { api, db } = cloud();
    const { token } = await api.signup('ada', 'correct horse');
    const [a, b] = [memory(), memory()];
    for (let i = 0; i < 5; i++) play(a, day(0), 'w');
    for (let i = 0; i < 4; i++) play(b, day(0), 'w');
    await sync(api, token, a);
    await sync(api, token, b);
    await sync(api, token, a);
    for (const s of [a, b]) {
      expect(loadEndless(s).all).toMatchObject({ totalRounds: 9, days: { [day(0)]: 9 }, asked: { w: 9 } });
      expect(loadEndless(s).all.skills.w).toHaveLength(9);
      expect(loadEndless(s).all.log[day(0)]!.m!.r).toBe(9);
    }
    // Syncing again changes nothing, not even on the server.
    const version = (await db.getSave(1))!.version;
    for (const s of [a, b, a, b]) await sync(api, token, s);
    expect((await db.getSave(1))!.version).toBe(version);
    expect(total(a)).toBe(9);
  });

  it('three devices in any order, offline for days, with lost answers: every round counts once', async () => {
    for (let seed = 1; seed <= 25; seed++) {
      const random = rng(seed);
      const { api, db } = cloud();
      const { token } = await api.signup('ada', 'correct horse');
      const devices = [memory(), memory(), memory()];
      const realPut = db.putSave.bind(db);
      const played: Record<string, number> = {};
      for (let step = 0; step < 120; step++) {
        const s = devices[Math.floor(random() * 3)]!;
        if (random() < 0.6) {
          const date = day(Math.floor(step / 8));
          play(s, date, MOVES[Math.floor(random() * MOVES.length)], random() < 0.3);
          played[date] = (played[date] ?? 0) + 1;
        } else {
          const kind = random();
          const e = endlessSync(s);
          if (kind < 0.2) {
            // The upload arrived, the answer did not: the device does not know.
            await api.sync(token, emptySave(), e);
          } else if (kind < 0.4) {
            // Another device uploads between this one's download and upload.
            const other = devices[Math.floor(random() * 3)]!;
            db.putSave = async (...x) => {
              db.putSave = realPut;
              if (other !== s) await sync(api, token, other);
              return realPut(...x);
            };
            await api.sync(token, emptySave(), e);
            db.putSave = realPut;
            // A round finished while the request ran.
            play(s, day(Math.floor(step / 8)));
            played[day(Math.floor(step / 8))] = (played[day(Math.floor(step / 8))] ?? 0) + 1;
            e.done();
          } else await sync(api, token, s);
        }
      }
      for (const s of [...devices, ...devices]) await sync(api, token, s);
      const all = devices.map((s) => loadEndless(s).all);
      const sum = Object.values(played).reduce((x, y) => x + y, 0);
      expect(all[0]!.days).toEqual(played);
      expect(all[0]!.totalRounds).toBe(sum);
      expect(Object.values(all[0]!.log).reduce((x, l) => x + (l.m?.r ?? 0) + (l.e?.r ?? 0), 0)).toBe(sum);
      expect(Object.values(all[0]!.asked).reduce((x, y) => x + y, 0)).toBe(sum);
      // The weeks of the profile's speed chart (stage 125): each round once, whatever the order of syncs.
      const weekRounds = (d: EndlessData) => Object.values(d.weeks).reduce((x, w) => x + [...Object.values(w.m ?? {}), ...Object.values(w.e ?? {})].reduce((y, [, r]) => y + r, 0), 0);
      expect(weekRounds(all[0]!)).toBe(sum);
      expect(all[1]!.weeks).toEqual(all[0]!.weeks);
      expect(counted(all[1]!)).toEqual(counted(all[0]!));
      expect(counted(all[2]!)).toEqual(counted(all[0]!));
    }
  });

  it('the newest tries decide, also when the other device practiced the move the same day', async () => {
    const { api } = cloud();
    const { token } = await api.signup('ada', 'correct horse');
    const [a, b] = [memory(), memory()];
    for (let i = 0; i < SAMPLES; i++) play(a, day(0));
    for (let i = 0; i < SAMPLES; i++) play(b, day(9));
    await sync(api, token, b);
    await sync(api, token, a);
    const seen = loadEndless(a).all.skills.w!;
    expect(seen).toEqual(loadEndless(b).own.skills.w);
    play(a, day(9));
    // One new try pushes out one old try, and the same on the other device after a sync the next day.
    expect(loadEndless(a).all.skills.w!.slice(0, -1)).toEqual(seen.slice(1));
    play(a, day(10));
    await sync(api, token, a);
    await sync(api, token, b);
    expect(loadEndless(b).all.skills.w).toEqual(loadEndless(a).all.skills.w);
  });

  it('a game from before this stage does not wipe the practice in the account', async () => {
    const { api } = cloud();
    const { token } = await api.signup('ada', 'correct horse');
    const [a, b] = [memory(), memory()];
    play(a, day(0));
    await sync(api, token, a);
    // The old game drops the field and uploads its own save.
    const got = await api.request('GET', '/save', { token });
    await api.request('PUT', '/save', { token, body: emptySave(), ifMatch: got.version });
    await sync(api, token, b);
    expect(total(b)).toBe(1);
  });

  it('a reset empties every device, keeps what was practiced on later days, and does not bring old rounds back', async () => {
    const { api } = cloud();
    const { token } = await api.signup('ada', 'correct horse');
    const [a, b] = [memory(), memory()];
    play(a, day(0));
    play(b, day(0));
    for (const s of [a, b, a]) await sync(api, token, s);
    expect(total(a)).toBe(2);
    const at = `${day(1)}T10:00:00.000Z`;
    resetEndless(a, at);
    expect(total(a)).toBe(0);
    play(a, day(1));
    const reset = await sync(api, token, a, { ...emptySave(), reset: { at, by: 'ada' } });
    // The other device was offline and played on, then an older copy of its data is still around.
    play(b, day(2));
    await sync(api, token, b);
    for (const s of [a, b, a, b]) await sync(api, token, s, s === a ? reset : emptySave());
    expect(loadEndless(a).all.days).toEqual({ [day(1)]: 1, [day(2)]: 1 });
    expect(counted(loadEndless(b).all)).toEqual(counted(loadEndless(a).all));
    // The week of the reset goes with it (stage 125): nothing from before it, and nothing counted twice.
    const week = Object.values(loadEndless(a).all.weeks).flatMap((w) => Object.values(w.m ?? {}));
    expect(week.reduce((x, [, r]) => x + r, 0)).toBeLessThanOrEqual(2);
  });

  it('practice from before the account survives a reset the account had earlier', async () => {
    const { api } = cloud();
    const { token } = await api.signup('ada', 'correct horse');
    const [a, b] = [memory(), memory()];
    const at = `${day(1)}T10:00:00.000Z`;
    resetEndless(a, at);
    await sync(api, token, a, { ...emptySave(), reset: { at, by: 'ada' } });
    play(b, day(0));
    play(b, day(1));
    await sync(api, token, b, emptySave(), true);
    for (const s of [a, b, a, b]) await sync(api, token, s);
    expect([total(a), total(b)]).toEqual([2, 2]);
  });

  it('a reset while signed out does not empty the account', async () => {
    const { api } = cloud();
    const { token } = await api.signup('ada', 'correct horse');
    const a = memory();
    for (let i = 0; i < 3; i++) play(a, day(0));
    await sync(api, token, a);
    resetEndless(a, `${day(1)}T10:00:00.000Z`);
    play(a, day(1));
    await sync(api, token, a);
    expect(total(a)).toBe(4);
  });

  it('two players in one browser: put aside and taken back, once', async () => {
    const { api } = cloud();
    const ada = (await api.signup('ada', 'correct horse')).token;
    const bob = (await api.signup('bob', 'correct horse')).token;
    const [s, phone] = [memory(), memory()];
    for (let i = 0; i < 3; i++) play(s, day(0));
    play(phone, day(0));
    await sync(api, ada, phone);
    await sync(api, ada, s);
    play(s, day(1)); // not uploaded yet
    expect(parkEndless(s, 'ada')).toBe(true);
    clearEndless(s);
    unparkEndless(s, 'bob');
    expect(total(s)).toBe(0);
    play(s, day(2));
    await sync(api, bob, s);
    forgetParkedEndless(s, 'bob');
    expect(total(s)).toBe(1);
    // Ada again. Taken back twice (the first sync failed), still once.
    parkEndless(s, 'bob');
    clearEndless(s);
    unparkEndless(s, 'ada');
    unparkEndless(s, 'ada');
    expect(total(s)).toBe(5);
    await sync(api, ada, s);
    forgetParkedEndless(s, 'ada');
    await sync(api, ada, phone);
    expect(total(phone)).toBe(5);
    // Bob's own copy is untouched.
    const other = memory();
    await sync(api, bob, other);
    expect(total(other)).toBe(1);
  });

  it('taking back into a browser that already has rounds keeps both', () => {
    const s = memory();
    play(s, day(0));
    parkEndless(s, 'ada');
    clearEndless(s);
    play(s, day(1));
    unparkEndless(s, 'ada');
    unparkEndless(s, 'ada');
    expect(total(s)).toBe(2);
    parkEndless(s, 'ada');
    clearEndless(s);
    unparkEndless(s, 'ada');
    expect(total(s)).toBe(2);
  });

  it('a full browser halfway through taking practice back loses nothing', () => {
    const s = memory();
    for (let i = 0; i < 3; i++) play(s, day(0));
    parkEndless(s, 'ada');
    clearEndless(s);
    const full = { ...s, setItem: (k: string, v: string) => { if (k === STORAGE_KEY) throw new Error('full'); s.setItem(k, v); } };
    expect(unparkEndless(full, 'ada')).toBe(false);
    expect(total(s)).toBe(0);
    expect(unparkEndless(s, 'ada')).toBe(true);
    expect(total(s)).toBe(3);
  });

  it('a browser that lost its practice but not its name gets it back', async () => {
    const { api } = cloud();
    const { token } = await api.signup('ada', 'correct horse');
    const s = memory();
    for (let i = 0; i < 3; i++) play(s, day(0));
    await sync(api, token, s);
    s.removeItem(STORAGE_KEY);
    await sync(api, token, s);
    expect(total(s)).toBe(3);
  });

  it('a browser that cannot save uploads nothing, so nothing counts again later', async () => {
    const { api } = cloud();
    const { token } = await api.signup('ada', 'correct horse');
    const full = memory();
    play(full, day(0));
    await sync(api, token, { ...full, setItem: () => undefined });
    await api.sync(token, emptySave(), endlessSync({ ...full, setItem: () => { throw new Error('full'); } }));
    const other = memory();
    await sync(api, token, other);
    expect(total(other)).toBe(0);
  });

  it('stays small after years: five devices every day, and forty browsers left behind', async () => {
    const { api, db } = cloud();
    const { token } = await api.signup('ada', 'correct horse');
    const heavy = (from: number, days: number, id: number): EndlessData => {
      const skill = (k: number) => Array.from({ length: SAMPLES }, (_, i) => ({ e: (i + 1) / 13 + k / 1e6, t: 400 + 20 * id + i }));
      const dates = Array.from({ length: days }, (_, i) => day(from + i));
      const names = Array.from({ length: 49 }, (_, i) => `ci${i}`);
      const log = { r: 100, k: 400, u: 480, ms: 412_345.678 };
      return parseEndless(
        JSON.stringify({
          ...emptyEndless(),
          totalRounds: days * 200,
          skills: Object.fromEntries(names.map((c, i) => [c, skill(i)])),
          asked: Object.fromEntries(names.map((c) => [c, 4000])),
          last: Object.fromEntries(names.map((c) => [c, dates.at(-1)])),
          days: Object.fromEntries(dates.map((d) => [d, 200])),
          log: Object.fromEntries(dates.map((d) => [d, { m: log, e: log }])),
          dailySets: Object.fromEntries(dates.map((d) => [d, { kpm: 123, ms: 81_234, perfect: 21 }])),
          sessions: Array.from({ length: 30 }, () => ({ date: dates.at(-1), mode: 'sprint', track: 'edit', rounds: 40, kpm: 123, accuracy: 0.9123456789012345, streak: 31 })),
        }),
      );
    };
    let sum = 0;
    const put = async (d: EndlessData) => {
      const s = memory();
      s.setItem(STORAGE_KEY, JSON.stringify(d));
      sum += d.totalRounds;
      await sync(api, token, s);
      return s;
    };
    for (let i = 0; i < 40; i++) await put(heavy(i * 10, 130, i));
    const active: Memory[] = [];
    for (let i = 0; i < 5; i++) active.push(await put(heavy(700, 365, 50 + i)));
    const size = (await db.getSave(1))!.data.length;
    // Next to it: 1000 plays (MAX_RECORDS) of 40 keys, about 1.1 MB.
    expect(size).toBeLessThan(500_000);
    expect(total(active[4]!)).toBe(sum);
    // An old browser opened again: its rounds are not counted twice, and the uploads settle.
    for (const s of [...active, ...active]) await sync(api, token, s);
    const version = (await db.getSave(1))!.version;
    for (const s of active) await sync(api, token, s);
    expect((await db.getSave(1))!.version).toBe(version);
    expect(total(active[0]!)).toBe(sum);
  });

  it('the save goes up even when the practice does not fit', async () => {
    const { api, db } = cloud();
    const { token } = await api.signup('ada', 'correct horse');
    const s = memory();
    play(s, day(0));
    const realRequest = api.request.bind(api);
    api.request = async (method, path, opts = {}) => {
      const r = method === 'PUT' && (opts.body as { endless?: unknown }).endless;
      if (r) throw Object.assign(new (await import('./cloud')).ApiError(413, 'tooLarge'));
      return realRequest(method, path, opts);
    };
    await sync(api, token, s, { ...emptySave(), start: { chapter: 3, at: '2026-12-01T00:00:00.000Z' } });
    expect((await db.getSave(1))!.data).toContain('"chapter":3');
    expect(total(s)).toBe(1);
  });

  it('combine takes the best of bests and adds counts', () => {
    const one = { ...emptyEndless(), totalRounds: 2, open: 9, bestStreak: 5, bestSprint: 80, bestSet: { m: 90 }, dailySets: { [day(0)]: { kpm: 50, ms: 1, perfect: 1 } } };
    const two = { ...emptyEndless(), totalRounds: 3, open: 7, bestStreak: 8, bestSprint: 70, bestSet: { m: 60, e: 40 }, dailySets: { [day(0)]: { kpm: 60, ms: 1, perfect: 1 } } };
    expect(combine([one, two])).toMatchObject({ totalRounds: 5, open: 9, bestStreak: 8, bestSprint: 80, bestSet: { m: 90, e: 40 }, dailySets: { [day(0)]: { kpm: 60 } } });
  });
});
