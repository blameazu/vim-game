import { describe, expect, it } from 'vitest';
import { ALL_LEVELS, LEVELS } from '../levels';
import { CommandGate, exName, splitCommands } from './commands';
import { parseKeys } from './keys';
import { gateAccepts } from './verify';
import { jsExCommand } from './vimPattern';

const parts = (keys: string) => splitCommands(parseKeys(keys)).map((c) => c.parts.join(' '));

describe(':s with the c flag, and : on a selection', () => {
  it('have names of their own', () => {
    expect(exName('%s/a/b/gc')).toBe(':%s///c');
    expect(exName('s/a/b/c')).toBe(':s///c');
    expect(exName('%s/a/c/g')).toBe(':%s');
    expect(exName('%s/a/b\\/c')).toBe(':%s');
    expect(exName("'<,'>s/a/b/")).toBe(":'<,'>s");
    expect(exName("'<,'>sort")).toBe(":'<,'>sort");
  });
  it('reads the answers as part of the command', () => {
    expect(parts(':%s/a/b/gc<CR>ynyaw')).toEqual([':%s///c', 'w']);
    expect(parts(':%s/a/b/gc<CR>nq0')).toEqual([':%s///c', '0']);
    // The last y or n ends it, which the keys do not say. The next command does.
    expect(parts(':%s/a/b/gc<CR>yyciwx<Esc>w')).toEqual([':%s///c', 'c iw', 'w']);
  });
  it('starts the prompt of a selection with its lines, and ends the selection', () => {
    expect(parts('Vj:s/a/b/<CR>w')).toEqual(['V', 'j', ":'<,'>s", 'w']);
    expect(parts('Vj:<Esc>u')).toEqual(['V', 'j', ':', 'u']);
    expect(parts('Vj/a<CR>d')).toEqual(['V', 'j', '/', 'd']);
  });
  it('opens : in Visual mode only where a command for it is taught', () => {
    const colon = (allowed: string[], mode: 'normal' | 'visual line') => new CommandGate(allowed).feed(':', mode).ok;
    expect(colon([':s', 'V'], 'visual line')).toBe(false);
    expect(colon([":'<,'>s", 'V'], 'visual line')).toBe(true);
    expect(colon([":'<,'>s", 'V'], 'normal')).toBe(false);
  });
  it('takes only answers while Vim asks', () => {
    const g = new CommandGate(['x', ':%s///c']);
    expect(g.feed('y', 'confirm')).toEqual({ ok: true });
    expect(g.feed('x', 'confirm')).toEqual({ ok: false, reason: 'confirmKey' });
  });
  it('is accepted by the score check', () => {
    const level = LEVELS.find((l) => l.id === 'replace-challenge')!;
    expect(gateAccepts(level, level.recommended.keys)).toBeNull();
    expect(gateAccepts(level, parseKeys(':%s/fish/rice/gc<CR>ynjciwx<Esc>Vj:<Esc>u'))).toBeNull();
    expect(gateAccepts(level, parseKeys(':%s/fish/rice/g<CR>'))).toBeNull();
    expect(gateAccepts(level, parseKeys(':s/fish/rice/gc<CR>'))).not.toBeNull();
  });
  it('is never taught together with a or y, which would read as answers', () => {
    for (const l of ALL_LEVELS) if (l.allowed.some((a) => a.endsWith('///c'))) for (const k of ['a', 'y', 'yy']) expect(l.allowed, l.id).not.toContain(k);
  });
  it('types < in :norm as a letter, and leaves Insert mode at the end', () => {
    expect(jsExCommand('%norm A<br>')).toBe('%norm A<lt>br><Esc>');
    expect(jsExCommand("'<,'>s/f(/g(/")).toBe("'<,'>s/f\\(/g(/");
  });
});
