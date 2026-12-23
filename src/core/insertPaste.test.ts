import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import { explainKeys } from './coach';
import { CommandGate, splitCommands } from './commands';
import { parseKeys } from './keys';
import { gateAccepts } from './verify';

const gate = () => new CommandGate(['i', 'c', 'iw', '<C-r>0']);

describe('Ctrl-r in Insert mode', () => {
  it('waits for a register, and takes only the ones of the level', () => {
    const g = gate();
    expect(g.feed('<C-r>', 'insert')).toEqual({ ok: true });
    expect(g.waiting).toBe('<C-r>');
    expect(g.feed('1', 'insert')).toEqual({ ok: false, reason: 'notAllowed', command: '<C-r>1' });
    expect(g.feed('0', 'insert')).toEqual({ ok: true });
    expect(g.waiting).toBe('');
    expect(g.feed('1', 'insert')).toEqual({ ok: true });
  });
  it('is given up with Esc', () => {
    const g = gate();
    g.feed('<C-r>', 'insert');
    expect(g.feed('<Esc>', 'insert')).toEqual({ ok: true });
    expect(g.waiting).toBe('');
  });
  it('is no key at all where only redo is taught', () => {
    expect(new CommandGate(['i', '<C-r>']).feed('<C-r>', 'insert')).toEqual({ ok: false, reason: 'insertKey' });
    expect(gate().feed('<C-r>', 'normal').ok).toBe(false);
  });
  it('is a command of its own among typed text', () => {
    expect(splitCommands(parseKeys('ciwa0<C-r>0b<Esc>w')).map((c) => [c.parts.join(' '), c.from, c.to])).toEqual([
      ['c iw', 0, 3],
      ['<C-r>0', 5, 7],
      ['w', 9, 10],
    ]);
    // Esc gives up the paste, not the typing.
    expect(splitCommands(parseKeys('i<C-r><Esc>w<Esc>w')).map((c) => c.parts[0])).toEqual(['i', 'w']);
  });
  it('is explained as pasting, not as redo', () => {
    expect(explainKeys(parseKeys('ciw<C-r>0<Esc>'))).toBe('insertPaste');
    expect(explainKeys(parseKeys('<C-r>'))).toBe('redo');
  });
  it('is accepted by the score check', () => {
    const level = LEVELS.find((l) => l.id === 'insert-paste')!;
    expect(gateAccepts(level, parseKeys('A<C-r>0<Esc>x'))).toBeNull();
    expect(gateAccepts(level, parseKeys('A<C-r><Esc>Q<Esc>x'))).toBeNull();
    expect(gateAccepts(level, parseKeys('A<C-r>z'))).not.toBeNull();
  });
});
