import { describe, expect, it } from 'vitest';
import { LEVELS, levelById } from '../levels';
import { regrade } from './regrade';
import { addRecord, emptySave } from './storage';
import type { PlayRecord } from './types';

const level = levelById('op-delete')!;
const play = (over: Partial<PlayRecord> = {}): PlayRecord => ({ levelId: level.id, levelVersion: level.version, startedAt: '2026-12-01T10:00:00.000Z', keys: [], totalKeys: 12, stars: 2, completed: true, hintsUsed: 0, ...over });
const starsAfter = (...plays: PlayRecord[]) => regrade(plays.reduce(addRecord, emptySave()), levelById).best[level.id]?.stars;

describe('regrade', () => {
  it('gives the third star to a play from before that is short enough now', () => {
    expect(level.recommended.keys.length).toBe(11);
    expect(starsAfter(play())).toBe(3);
    expect(starsAfter(play(), play({ totalKeys: 30, stars: 1 }))).toBe(3);
  });

  it('keeps the limits: too many keys, a hint, another version, or not finished', () => {
    expect(starsAfter(play({ totalKeys: 13 }))).toBe(2);
    expect(starsAfter(play({ hintsUsed: 1 }))).toBe(2);
    expect(starsAfter(play({ levelVersion: level.version + 1 }))).toBe(2);
    expect(starsAfter(play({ completed: false, stars: 0 }))).toBeUndefined();
  });

  it('never takes a star, and leaves a save with nothing new as it is', () => {
    const save = LEVELS.map((l) => play({ levelId: l.id, levelVersion: l.version, totalKeys: 500, stars: 3 })).reduce(addRecord, emptySave());
    expect(regrade(save, levelById)).toBe(save);
  });
});
