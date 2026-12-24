import { describe, expect, it } from 'vitest';
import { demoCommands } from '../core/demo';
import { LEVELS } from '.';
import { DEMOS } from './demos';

const teaching = LEVELS.filter((l) => l.newCommands.length > 0);

describe('demonstrations', () => {
  it('stand in every level that teaches a command, and nowhere else', () => {
    expect(teaching.map((l) => l.id).sort()).toEqual(Object.keys(DEMOS).sort());
  });
  it.each(teaching)('$id shows what the level teaches, small, and on another text', (level) => {
    const demo = DEMOS[level.id]!;
    const used = demoCommands(demo.groups, []).flat();
    for (const c of level.newCommands) expect(used).toContain(c.keys === '1-9' ? 'count' : c.keys);
    // As wide as the narrowest place it stands in, and no taller than the words beside it.
    for (const line of demo.text) expect(line.length).toBeLessThanOrEqual(24);
    expect(demo.text.length).toBeLessThanOrEqual(demo.scroll ? 24 : 4);
    expect(demo.groups.length).toBeLessThanOrEqual(7);
    expect(level.text).not.toEqual(demo.text);
  });
});
