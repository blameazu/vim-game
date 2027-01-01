import { describe, expect, it } from 'vitest';
import { parseKeys } from '../core/keys';
import { splitCommands } from '../core/commands';
import { parOf } from '../core/scoring';
import { alikeTaken } from '../core/ways';
import { ALL_LEVELS, LEVELS, levelById } from '.';
import { ALIKE } from './alike';
import { FRESH } from './fresh';

const partsOf = (keys: readonly string[]) => new Set(splitCommands(keys).flatMap((c) => c.parts));
const taken = (id: string, keys: string) => alikeTaken(levelById(id)!, parseKeys(keys))?.map((x) => [x.mine.join(''), x.recommended.join('')]) ?? null;

describe('longer, just as good forms of the recommended way', () => {
  it('belong to levels that are there', () => {
    const ids = new Set([...ALL_LEVELS, ...FRESH].map((l) => l.id));
    expect(Object.keys(ALIKE).filter((id) => !ids.has(id))).toEqual([]);
  });

  it('only ever raise the keys for 3 stars, by a third at most, or a whole word to search for', () => {
    for (const l of [...ALL_LEVELS, ...FRESH]) {
      expect(parOf(l), l.id).toBeGreaterThanOrEqual(l.recommended.keys.length);
      if (l.alike && !['search', 'ctrl-block', 'daily-a01'].includes(l.id)) expect(l.alike.length / l.recommended.keys.length, l.id).toBeLessThanOrEqual(4 / 3);
    }
  });

  it('still use what the level teaches', () => {
    for (const l of LEVELS) {
      if (!l.alike) continue;
      const needed = partsOf(l.recommended.keys);
      const used = partsOf(l.alike);
      // S and cc are the same command, and the level teaches both.
      const lost = l.newCommands.flatMap((c) => c.keys.split(' ')).filter((c) => needed.has(c) && !used.has(c) && c !== 'S');
      expect(lost, l.id).toEqual([]);
    }
  });
});

describe('alikeTaken', () => {
  it('names the places where the player used the longer form', () => {
    expect(taken('op-delete', 'fvdwdwjF:ld$')).toEqual([['dwdw', 'd2w']]);
    expect(taken('cgn-dot', '*Ncgnentry<Esc>..')).toEqual([['N', '']]);
    // Only one of two places.
    expect(taken('select-challenge', 'yypVr=jjVjjjj:sort<CR>gv:s/:/<Space>-<CR>=G')).toEqual([['jjjj', '4j']]);
    expect(taken('search', '/find<CR>/wr<CR>')).toEqual([['/find<CR>', '/fi<CR>']]);
  });

  it('is null for the recommended way, for a detour, and for a level without a longer form', () => {
    expect(taken('op-delete', 'fvd2wjF:ld$')).toBeNull();
    expect(taken('op-delete', 'fvd2wjF:lld$')).toBeNull();
    expect(taken('dot-repeat', 'ddj.jj.')).toBeNull();
  });
});
