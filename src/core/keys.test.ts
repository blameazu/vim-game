import { describe, expect, it } from 'vitest';
import { classifyKeyEvent, parseKeys } from './keys';
import { CommandGate } from './commands';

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
  });
  it('keeps shifted characters', () => {
    expect(classifyKeyEvent({ key: '$' })).toEqual({ kind: 'key', key: '$' });
  });
});

describe('CommandGate', () => {
  it('accepts allowed keys and Esc, blocks others', () => {
    const g = new CommandGate(['h', 'j', 'k', 'l']);
    expect(g.feed('h')).toBe('accept');
    expect(g.feed('<Esc>')).toBe('accept');
    expect(g.feed('w')).toBe('block');
    expect(g.feed('x')).toBe('block');
  });
  it('supports multi-key commands', () => {
    const g = new CommandGate(['dd', 'w']);
    expect(g.feed('d')).toBe('accept');
    expect(g.feed('w')).toBe('block');
    expect(g.feed('d')).toBe('accept');
    expect(g.feed('w')).toBe('accept');
  });
});
