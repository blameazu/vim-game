import { describe, expect, it } from 'vitest';
import { splitCommands } from '../core/commands';
import { checkLevel } from './checkLevel';
import { FRESH } from './fresh';
import { levelById } from '.';

describe('second texts for reviews', () => {
  for (const level of FRESH) checkLevel(level);

  it('need every kind of thing their level teaches, and name none of it before a hint', () => {
    for (const l of FRESH) {
      const taught = levelById(l.id.slice(0, -2))!.newCommands.flatMap((c) => c.keys.split(' '));
      const parts = new Set(splitCommands(l.recommended.keys).flatMap((c) => c.parts));
      expect(taught.some((c) => parts.has(c)), l.id).toBe(true);
      expect(JSON.stringify([l.title, l.intro]), l.id).not.toContain('`');
      expect(l.hints[0].en, l.id).not.toContain('`');
    }
  });
});
