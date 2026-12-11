import { describe, expect, it } from 'vitest';
import { MONK_PALETTE, MONK_POSES, MONK_SIZE } from './Monk';
import { EMBLEMS, EMBLEM_PALETTE, EMBLEM_SIZE } from './Emblem';
import { LEVELS } from '../levels';

describe('monk pixel art', () => {
  it('has the same size in every pose and only known colors', () => {
    for (const [pose, rows] of Object.entries(MONK_POSES)) {
      expect(rows.length, pose).toBe(MONK_SIZE.height);
      for (const [y, row] of rows.entries()) {
        expect(row.length, `${pose} row ${y}`).toBe(MONK_SIZE.width);
        for (const c of row) expect(c === '.' || c in MONK_PALETTE, `${pose} row ${y}: ${c}`).toBe(true);
      }
    }
  });

  it('keeps the head and legs still between poses, so switching looks like one character', () => {
    const { normal, insert } = MONK_POSES;
    for (const y of [0, 12, 13, 14, 15, 16, 17]) expect(insert[y], `row ${y}`).toBe(normal[y]);
    for (const y of [2, 3, 4, 5]) expect(insert[y]!.slice(0, 12), `row ${y}`).toBe(normal[y]!.slice(0, 12));
  });
});

describe('cheer pose', () => {
  it('keeps the face, belt and legs of the normal pose', () => {
    const { normal, cheer } = MONK_POSES;
    for (const y of [0, 12, 13, 14, 15, 16, 17]) expect(cheer[y], `row ${y}`).toBe(normal[y]);
    for (const y of [3, 4, 5, 6]) expect(cheer[y]!.slice(4, 12), `row ${y}`).toBe(normal[y]!.slice(4, 12));
  });
});

describe('chapter emblems', () => {
  it('has one square emblem per chapter, in known colors only', () => {
    const chapters = new Set(LEVELS.map((l) => l.chapter));
    for (const ch of chapters) {
      const rows = EMBLEMS[ch];
      expect(rows, `chapter ${ch}`).toBeDefined();
      expect(rows!.length, `chapter ${ch}`).toBe(EMBLEM_SIZE);
      for (const [y, row] of rows!.entries()) {
        expect(row.length, `chapter ${ch} row ${y}`).toBe(EMBLEM_SIZE);
        for (const c of row) expect(c === '.' || c in EMBLEM_PALETTE, `chapter ${ch} row ${y}: ${c}`).toBe(true);
      }
    }
  });

  it('draws every emblem differently', () => {
    const drawn = Object.values(EMBLEMS).map((rows) => rows.join('/'));
    expect(new Set(drawn).size).toBe(drawn.length);
  });
});
