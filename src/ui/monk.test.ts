import { describe, expect, it } from 'vitest';
import { MONK_PALETTE, MONK_POSES, MONK_SIZE } from './Monk';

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
