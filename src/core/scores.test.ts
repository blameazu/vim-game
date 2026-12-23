import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import { SENT_KEY, bestPlays, doneChanged, finishedLevels, markSent, unsentPlays } from './scores';
import type { KeyValueStore, SaveData } from './storage';

function memory(): KeyValueStore {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

const [a, b] = [LEVELS[0]!, LEVELS[1]!];
const record = (id: string, version: number, keys: string[]) => ({
  levelId: id,
  levelVersion: version,
  startedAt: '2026-12-01T00:00:00.000Z',
  keys: keys.map((key, t) => ({ key, t })),
  totalKeys: keys.length,
  stars: 3,
  completed: true,
});

describe('leaderboard uploads', () => {
  // Level b was finished on an old version, and its record is gone: it only shows in `best`.
  const save = {
    version: 4,
    records: [record(a.id, a.version, [...a.recommended.keys, 'x']), record(a.id, a.version, [...a.recommended.keys])],
    best: { [a.id]: { levelVersion: a.version, stars: 3, keys: 5 }, [b.id]: { levelVersion: b.version - 1, stars: 1, keys: 99 } },
  } as unknown as SaveData;

  it('sends the best current-version play, and every finished level for progress', () => {
    expect(bestPlays(save, LEVELS)).toEqual([{ level: a.id, version: a.version, keys: [...a.recommended.keys] }]);
    expect(finishedLevels(save, LEVELS)).toEqual([a.id, b.id]);
  });

  it('remembers what was sent, per account', () => {
    const store = memory();
    const plays = bestPlays(save, LEVELS);
    const done = finishedLevels(save, LEVELS);
    expect(doneChanged(store, 'ada', done)).toBe(true);
    markSent(store, 'ada', plays, new Set([a.id]), '2026-12-23', done);
    expect(unsentPlays(store, 'ada', plays, '2026-12-23')).toEqual([]);
    expect(unsentPlays(store, 'ada', plays, '2026-12-24')).toEqual([]);
    expect(doneChanged(store, 'ada', done)).toBe(false);
    expect(doneChanged(store, 'ada', [...done, LEVELS[2]!.id])).toBe(true);
    expect(doneChanged(store, 'bob', done)).toBe(true);
  });

  it('offers a refused play again the next day: the server may not know a new level yet', () => {
    const store = memory();
    const plays = bestPlays(save, LEVELS);
    markSent(store, 'ada', plays, new Set(), '2026-12-23');
    expect(unsentPlays(store, 'ada', plays, '2026-12-23')).toEqual([]);
    expect(unsentPlays(store, 'ada', plays, '2026-12-24')).toEqual(plays);
    markSent(store, 'ada', plays, new Set([a.id]), '2026-12-24');
    expect(unsentPlays(store, 'ada', plays, '2026-12-25')).toEqual([]);
  });

  it('sends plays once more that an older game marked without knowing the answer', () => {
    const store = memory();
    const plays = bestPlays(save, LEVELS);
    store.setItem(SENT_KEY, JSON.stringify({ ada: { [a.id]: `${a.version}:${a.recommended.keys.length}` } }));
    expect(unsentPlays(store, 'ada', plays, '2026-12-23')).toEqual(plays);
  });
});
