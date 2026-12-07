import { describe, expect, it } from 'vitest';
import { classifyKeyEvent, parseKeys } from './keys';
import { CommandGate, missedCommands, parseNormal, splitCommands } from './commands';

describe('parseKeys', () => {
  it('splits single keys and named keys', () => {
    expect(parseKeys('jw$<Esc>0')).toEqual(['j', 'w', '$', '<Esc>', '0']);
    expect(parseKeys('a<b')).toEqual(['a', '<', 'b']);
  });
});

describe('classifyKeyEvent', () => {
  it('detects IME input in all three ways', () => {
    expect(classifyKeyEvent({ key: 'j', isComposing: true }).kind).toBe('ime');
    expect(classifyKeyEvent({ key: 'Process' }).kind).toBe('ime');
    expect(classifyKeyEvent({ key: 'j', keyCode: 229 }).kind).toBe('ime');
  });
  it('maps Esc and Enter to Vim names', () => {
    expect(classifyKeyEvent({ key: 'Escape' })).toEqual({ kind: 'key', key: '<Esc>' });
    expect(classifyKeyEvent({ key: 'Enter' })).toEqual({ kind: 'key', key: '<CR>' });
  });
  it('ignores lone modifiers and blocks combos and arrows', () => {
    expect(classifyKeyEvent({ key: 'Shift' }).kind).toBe('ignore');
    expect(classifyKeyEvent({ key: 'w', ctrlKey: true }).kind).toBe('modified');
    expect(classifyKeyEvent({ key: 'ArrowLeft' }).kind).toBe('arrow');
    expect(classifyKeyEvent({ key: 'F2' }).kind).toBe('restart');
    expect(classifyKeyEvent({ key: 'F4' }).kind).toBe('hint');
    expect(classifyKeyEvent({ key: 'Backspace' })).toEqual({ kind: 'key', key: '<BS>' });
  });
  it('keeps shifted characters', () => {
    expect(classifyKeyEvent({ key: '$' })).toEqual({ kind: 'key', key: '$' });
  });
});

describe('parseNormal', () => {
  it('parses counts, operators, text objects and finds', () => {
    expect(parseNormal(['5', 'j'])).toEqual({ status: 'complete', parts: ['count', 'j'] });
    expect(parseNormal(['d', '2', 'w'])).toEqual({ status: 'complete', parts: ['d', 'count', 'w'] });
    expect(parseNormal(['d', 'd'])).toEqual({ status: 'complete', parts: ['dd'] });
    expect(parseNormal(['c', 'i', '"'])).toEqual({ status: 'complete', parts: ['c', 'i"'] });
    expect(parseNormal(['d', 'i', 'b'])).toEqual({ status: 'complete', parts: ['d', 'i('] });
    expect(parseNormal(['f'])).toEqual({ status: 'pending', parts: ['f'] });
    expect(parseNormal(['g', 'g'])).toEqual({ status: 'complete', parts: ['gg'] });
    expect(parseNormal(['g', 'x'])).toEqual({ status: 'invalid' });
    expect(parseNormal(['0'])).toEqual({ status: 'complete', parts: ['0'] });
    expect(parseNormal(['1', '0', 'j'])).toEqual({ status: 'complete', parts: ['count', 'j'] });
  });
});

describe('CommandGate', () => {
  it('accepts allowed keys and Esc, blocks others', () => {
    const g = new CommandGate(['h', 'j', 'k', 'l']);
    expect(g.feed('h', 'normal')).toEqual({ ok: true });
    expect(g.feed('<Esc>', 'normal')).toEqual({ ok: true });
    expect(g.feed('w', 'normal')).toEqual({ ok: false, reason: 'notAllowed', command: 'w' });
    expect(g.feed('5', 'normal')).toEqual({ ok: false, reason: 'notAllowed', command: '5' });
    expect(g.feed('Z', 'normal')).toEqual({ ok: false, reason: 'unknown' });
  });
  it('lets d wait for dd, but blocks d + motion when only dd is allowed', () => {
    const g = new CommandGate(['dd', 'w']);
    expect(g.feed('d', 'normal', true).ok).toBe(true);
    expect(g.feed('w', 'normal', false)).toMatchObject({ ok: false, command: 'd' });
    expect(g.feed('d', 'normal', false).ok).toBe(true);
    expect(g.feed('w', 'normal', true).ok).toBe(true);
  });
  it('checks operator + text object combinations', () => {
    const g = new CommandGate(['c', 'iw', 'w']);
    expect(g.feed('c', 'normal').ok).toBe(true);
    expect(g.feed('i', 'normal', false).ok).toBe(true);
    expect(g.feed('w', 'normal', false).ok).toBe(true);
    expect(g.feed('c', 'normal', true).ok).toBe(true);
    expect(g.feed('i', 'normal', false).ok).toBe(true);
    expect(g.feed('"', 'normal', false)).toMatchObject({ ok: false, command: 'i"' });
  });
  it('lets any text through in Insert mode and the prompt', () => {
    const g = new CommandGate(['i']);
    for (const k of ['Z', '<Space>', '<BS>', '<CR>', '<Esc>']) expect(g.feed(k, 'insert').ok).toBe(true);
    expect(g.feed('<Tab>', 'insert')).toEqual({ ok: false, reason: 'insertKey' });
  });
  it('allows only listed Ex commands', () => {
    const g = new CommandGate(['x', ':wq']);
    expect(g.feed(':', 'normal').ok).toBe(true);
    expect(g.feed('<CR>', 'prompt', true, { kind: ':', text: 'wq' }).ok).toBe(true);
    expect(g.feed('<CR>', 'prompt', true, { kind: ':', text: 'q!' })).toEqual({ ok: false, reason: 'exNotAllowed', command: ':q!' });
    expect(new CommandGate(['x']).feed(':', 'normal').ok).toBe(false);
  });
});

describe('splitCommands', () => {
  it('splits Normal-mode commands and skips typed text', () => {
    const parts = (k: string) => splitCommands(parseKeys(k)).map((c) => c.parts.join('+'));
    expect(parts('f,;;F,')).toEqual(['f', ';', ';', 'F']);
    expect(parts('3wct,Hi<Esc>dd')).toEqual(['count+w', 'c+t', 'dd']);
    // Letters typed in Insert mode or in the prompt are not commands.
    expect(parts('iwow<Esc>x')).toEqual(['i', 'x']);
    expect(parts('/dd<CR>n')).toEqual(['/', 'n']);
    expect(parts('ciwdog<Esc>daw')).toEqual(['c+iw', 'd+aw']);
    expect(splitCommands(parseKeys('xfa')).map((c) => [c.from, c.to])).toEqual([[0, 1], [1, 3]]);
  });
});

describe('missedCommands', () => {
  it('lists commands the better path uses that the player did not', () => {
    expect(missedCommands(parseKeys('F,'), parseKeys(','))).toEqual([',']);
    expect(missedCommands(parseKeys('f,;;F,'), parseKeys('f,;;,'))).toEqual([',']);
    expect(missedCommands(parseKeys('llllll'), parseKeys('3w'))).toEqual(['count', 'w']);
    expect(missedCommands(parseKeys('fGi<BS><BS>Hi<Esc>'), parseKeys('fGct,Hi<Esc>'))).toEqual(['c', 't']);
    // Single steps only count when nothing better was missed; nothing is missed when the player used it all.
    expect(missedCommands(parseKeys('w'), parseKeys('jw$'), 3)).toEqual(['$']);
    expect(missedCommands(parseKeys('w'), parseKeys('jw'), 3)).toEqual(['j']);
    expect(missedCommands(parseKeys('www'), parseKeys('w'))).toEqual([]);
  });
});
