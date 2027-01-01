import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import { isUnlocked } from './progress';
import { startFromLink } from './startLink';
import { emptySave, type SaveData } from './storage';

const NOW = new Date('2027-01-01T00:00:00.000Z');
const LATER = LEVELS.find((l) => l.chapter === 7)!;
const from = (id: string, save: SaveData, search = '?start=1') => startFromLink(LEVELS, id, search, save, NOW);

describe('a link from a guide', () => {
  it('lets a new player start in that chapter', () => {
    const save = from(LATER.id, emptySave());
    expect(save.start).toEqual({ chapter: 7, at: NOW.toISOString() });
    expect(isUnlocked(LEVELS, LEVELS.indexOf(LATER), save)).toBe(true);
  });

  it('changes nothing for the first level, a level that is not there, or a link without the sign', () => {
    const save = emptySave();
    expect(from(LEVELS[0]!.id, save)).toBe(save);
    expect(from('nothing', save)).toBe(save);
    expect(from(LATER.id, save, '')).toBe(save);
  });

  it('never moves somebody who has played or has chosen a chapter', () => {
    const played: SaveData = { ...emptySave(), best: { [LEVELS[0]!.id]: { levelVersion: 1, stars: 3, keys: 5 } } };
    const chose: SaveData = { ...emptySave(), start: { chapter: 3, at: '2026-12-20T00:00:00.000Z' } };
    expect(from(LATER.id, played)).toBe(played);
    expect(from(LATER.id, chose)).toBe(chose);
  });
});
