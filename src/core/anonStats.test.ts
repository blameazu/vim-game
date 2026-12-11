import { describe, expect, it } from 'vitest';
import { MAX_QUEUE, clearStats, dropStats, queueStat, queuedStats } from './anonStats';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('anonymous stats queue', () => {
  it('queues, drops what was sent, keeps the newest when full, and clears', () => {
    const s = mem();
    queueStat(s, { level: 'a', version: 1, kind: 'start' });
    queueStat(s, { level: 'a', version: 1, kind: 'finish', keys: 5, stars: 3, hint: false });
    queueStat(s, { level: 'b', version: 1, kind: 'start' });
    dropStats(s, 2);
    expect(queuedStats(s)).toEqual([{ level: 'b', version: 1, kind: 'start' }]);
    for (let i = 0; i < MAX_QUEUE + 10; i++) queueStat(s, { level: `l${i}`, version: 1, kind: 'quit' });
    expect(queuedStats(s)).toHaveLength(MAX_QUEUE);
    expect(queuedStats(s).at(-1)).toMatchObject({ level: `l${MAX_QUEUE + 9}` });
    clearStats(s);
    expect(queuedStats(s)).toEqual([]);
  });

  it('never throws on broken or missing storage', () => {
    expect(queuedStats(null)).toEqual([]);
    const broken = { getItem: () => '{nope', setItem: () => { throw new Error('full'); } };
    expect(queuedStats(broken)).toEqual([]);
    expect(() => queueStat(broken, { level: 'a', version: 1, kind: 'start' })).not.toThrow();
  });
});
