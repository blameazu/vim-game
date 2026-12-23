import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import { CommandGate, parseNormal, splitCommands } from './commands';
import { copied } from './goals';
import { straighten } from './indent';
import { parseKeys } from './keys';
import type { EditLevel } from './types';

const level = (id: string) => LEVELS.find((l) => l.id === id) as EditLevel;
/** Feeds keys in Normal mode and returns the first refusal. */
const feed = (allowed: string[], keys: string) => {
  const gate = new CommandGate(allowed);
  return parseKeys(keys).map((k) => gate.feed(k, 'normal', false)).find((r) => !r.ok) ?? { ok: true };
};

// Results from Vim 9.1 with cindent and shiftwidth=2.
describe('= straightens code', () => {
  it('puts statements, else and closing braces in their place', () => {
    const text = ['function f(a) {', 'if (a) {', '      x();', '    } else {', 'y();', '}', '     z();', '  }'];
    expect(straighten(text, 0, 7)).toEqual(['function f(a) {', '  if (a) {', '    x();', '  } else {', '    y();', '  }', '  z();', '}']);
  });
  it('goes by the lines above as they are, and cleans empty lines', () => {
    expect(straighten(['    f() {', 'x();'], 1, 1)).toEqual(['      x();']);
    expect(straighten(['  a();', '   ', 'b();'], 1, 2)).toEqual(['', '  b();']);
  });
  it('looks no further back than a } in the first column', () => {
    expect(straighten(['f() {', '  x();', '}', '  y();'], 3, 3)).toEqual(['y();']);
  });
  it('is an operator with a doubled form', () => {
    expect(splitCommands(parseKeys('==gg=G=ip')).map((c) => c.parts.join(' '))).toEqual(['==', 'gg', '= G', '= ip']);
    expect(feed(['=='], '==')).toEqual({ ok: true });
    expect(feed(['==', 'j'], '=j')).toMatchObject({ ok: false });
  });
});

describe('the clipboard register', () => {
  it('has a name of its own', () => {
    expect(parseNormal(parseKeys('"+p'))).toEqual({ status: 'complete', parts: ['"+', 'p'] });
    expect(splitCommands(parseKeys('A<C-r>+<Esc>"+yip')).map((c) => c.parts.join(' '))).toEqual(['A', '<C-r>+', '"+ y ip']);
  });
  it('opens only where it is allowed, without the other registers', () => {
    expect(feed(['"+', 'p'], '"+p')).toEqual({ ok: true });
    expect(feed(['"+', 'p'], '"ap')).toMatchObject({ ok: false });
    expect(feed(['"+', 'p'], '"a')).toMatchObject({ ok: false });
    expect(feed(['"', 'p'], '"+p')).toMatchObject({ ok: false });
    expect(feed(['"', 'p'], '"0p')).toEqual({ ok: true });
  });
  it('can be a goal, with or without the last line break', () => {
    const l = level('clip-copy');
    expect(copied(l, l.copyTarget + '\n')).toBe(true);
    expect(copied(l, l.copyTarget)).toBe(true);
    expect(copied(l, l.clipboard)).toBe(false);
    expect(copied(level('clip-paste'), undefined)).toBe(true);
  });
});
