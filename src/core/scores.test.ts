import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import { bestPlays, doneChanged, finishedLevels, markSent, unsentPlays } from './scores';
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
    markSent(store, 'ada', plays, done);
    expect(unsentPlays(store, 'ada', plays)).toEqual([]);
    expect(doneChanged(store, 'ada', done)).toBe(false);
    expect(doneChanged(store, 'ada', [...done, LEVELS[2]!.id])).toBe(true);
    expect(doneChanged(store, 'bob', done)).toBe(true);
  });
});
