import { describe, expect, it } from 'vitest';
import { ALL_LEVELS, LEVELS, TASKS, VISUAL_CHAPTER } from '.';

describe('stage 28: Visual mode after its chapter', () => {
  const opened = ALL_LEVELS.filter((l) => l.chapter > VISUAL_CHAPTER && l.allowed.includes('V'));

  it('opens v and V in the challenges and real tasks after chapter 13, and nowhere that teaches', () => {
    LEVELS.forEach((l, i) => {
      if (l.kind !== 'edit' || l.chapter <= VISUAL_CHAPTER) return;
      // A lesson that is about commands on a selection has them open too.
      if (l.recommended.keys.includes('V') || l.id === 'select-inside') return expect(l.allowed, l.id).toContain('V');
      const challenge = LEVELS[i + 1]?.chapter !== l.chapter && l.newCommands.length === 0;
      expect(l.allowed.includes('v') && l.allowed.includes('V'), l.id).toBe(challenge);
    });
    for (const t of TASKS) if (t.chapter > VISUAL_CHAPTER) expect(t.allowed, t.id).toContain('V');
    expect(opened.length).toBeGreaterThanOrEqual(8);
    // The levels named in docs/decisions.md as ways around a lesson stay closed.
    for (const id of ['case-line', 'tool-g-tilde', 'quick-ddp', 'quick-yyp', 'mark-delete', 'shift-lines']) {
      expect(ALL_LEVELS.find((l) => l.id === id)!.allowed, id).not.toContain('V');
    }
  });

  it('keeps Visual out of movement levels', () => {
    for (const l of ALL_LEVELS) if (l.kind === 'move' && l.chapter > VISUAL_CHAPTER) expect(l.allowed, l.id).not.toContain('V');
  });
});
