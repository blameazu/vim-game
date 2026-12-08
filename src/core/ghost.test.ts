import { describe, expect, it } from 'vitest';
import { ghostAt, ghostFor } from './ghost';
import { emptySave, type SaveData } from './storage';
import type { MoveLevel, PlayRecord } from './types';
import { LEVELS } from '../levels';
import { goalProgress } from './goals';
import { simulate } from './motions';

const move = LEVELS.find((l): l is MoveLevel => l.kind === 'move' && l.goals.length >= 2)!;
const edit = LEVELS.find((l) => l.kind === 'edit')!;

const rec = (keys: string[], over: Partial<PlayRecord> = {}): PlayRecord => ({
  levelId: move.id,
  levelVersion: move.version,
  startedAt: '2026-12-01T10:00:00.000Z',
  keys: keys.map((key, t) => ({ key, t })),
  totalKeys: keys.length,
  stars: 1,
  completed: true,
  hintsUsed: 0,
  ...over,
});
const withRecords = (records: PlayRecord[]): SaveData => ({ ...emptySave(), records });

describe('ghost', () => {
  it('is the fewest-key finished play of the same level version', () => {
    const long = [...move.recommended.keys, 'h', 'l'];
    const save = withRecords([
      rec(long),
      rec(move.recommended.keys),
      rec(['j'], { completed: false }),
      rec(['k'], { levelVersion: move.version + 1 }),
      rec(['l'], { levelId: 'other' }),
    ]);
    const g = ghostFor(save, move)!;
    expect(g.keys).toEqual(move.recommended.keys);
    expect(g.positions).toHaveLength(move.recommended.keys.length + 1);
    expect(g.positions[0]).toEqual(move.start);
  });

  it('takes the earliest of equal plays', () => {
    const a = rec(move.recommended.keys);
    const b = rec([...move.recommended.keys]);
    const g = ghostFor(withRecords([a, b]), move)!;
    expect(g.keys).toEqual(a.keys.map((k) => k.key));
  });

  it('has no ghost without a finish, or on an edit level', () => {
    expect(ghostFor(emptySave(), move)).toBeNull();
    expect(ghostFor(withRecords([rec(['j'], { levelId: edit.id, levelVersion: edit.version })]), edit)).toBeNull();
  });

  it('walks the recorded path and waits at its end', () => {
    const g = ghostFor(withRecords([rec(move.recommended.keys)]), move)!;
    const frames = simulate(move.text, move.start, move.recommended.keys);
    // The ghost's path really reaches every target, ending on the last one.
    expect(goalProgress(move, frames).at(-1)).toBe(move.goals.length);
    expect(ghostAt(g, 0)).toEqual(move.start);
    expect(ghostAt(g, 1)).toEqual(frames[1]!.cursor);
    expect(ghostAt(g, 999)).toEqual(move.goals.at(-1));
    expect(ghostAt(g, -3)).toEqual(move.start);
  });
});
