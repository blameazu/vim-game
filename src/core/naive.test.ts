import { describe, expect, it } from 'vitest';
import { naiveKeys } from './naive';
import { LEVELS } from '../levels';

describe('naiveKeys (what h j k l alone would take)', () => {
  it('is never shorter than the best known path, and is quick for every main level', () => {
    const started = Date.now();
    let shown = 0;
    for (const level of LEVELS) {
      const n = naiveKeys(level);
      if (!n) continue;
      expect(n.keys, level.id).toBeGreaterThanOrEqual(level.best.keys.length);
      if (n.keys > level.recommended.keys.length) shown++;
    }
    // Most levels have something to show.
    expect(shown).toBeGreaterThan(LEVELS.length / 2);
    expect(Date.now() - started).toBeLessThan(20_000);
  });
});
