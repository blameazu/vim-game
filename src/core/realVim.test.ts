import { describe, expect, it } from 'vitest';
import { BEYOND, DIFFERENCES, EDITORS, FIRST_STEPS, STARTER, TROUBLE, rowsFor } from './realVim';
import { LEVELS } from '../levels';
import type { Localized } from './types';

const rows = [...FIRST_STEPS, ...DIFFERENCES, ...BEYOND, ...TROUBLE];
const spans = (s: string) => [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]).sort();

describe('the real Vim guide', () => {
  it('has both languages, with the same commands in each', () => {
    const texts: Localized[] = [...rows.flatMap((r) => [r.title, r.text]), ...Object.values(STARTER).flatMap((s) => [s.file, s.why])];
    for (const t of texts) {
      expect(t['zh-TW'], t.en).toBeTruthy();
      expect(spans(t['zh-TW']!), t.en).toEqual(spans(t.en));
    }
  });

  it('names each row once, and says for every editor how to get in, save and leave', () => {
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    for (const { id } of EDITORS) {
      const text = rowsFor(FIRST_STEPS, id, new Set()).map((r) => r.text.en).join(' ');
      for (const c of [':w`', ':wq`', ':q!`']) expect(text).toContain(c);
    }
  });

  it('waits with a difference until the command is learned', () => {
    const ids = (...learned: string[]) => rowsFor(DIFFERENCES, 'nvim', new Set(learned)).map((r) => r.id);
    expect(ids()).toEqual(['open-commands']);
    expect(ids('Y')).toEqual(['open-commands', 'capital-y']);
    expect(rowsFor(DIFFERENCES, 'vim', new Set(['Y'])).map((r) => r.id)).not.toContain('capital-y');
  });

  it('waits only for commands that the game teaches', () => {
    const taught = new Set(LEVELS.flatMap((l) => l.allowed));
    for (const r of rows) for (const c of r.needs ?? []) expect(taught.has(c), `${r.id}: ${c}`).toBe(true);
  });

  it('gives VS Code settings that are valid JSON', () => {
    expect(JSON.parse(`{${STARTER.vscode.text}}`)).toMatchObject({ 'editor.tabSize': 2 });
  });
});
