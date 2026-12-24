import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import { enPages } from '../i18n/en-pages';
import { zhTW } from '../i18n/zh-TW';
import { chapterOf } from '../ui/chapterOf';
import { CommandGate, type GateMode } from './commands';
import { classifyKeyEvent, parseKeys } from './keys';
import { adviseForeign, adviseLeaving, adviseRefused, ledAway, movesCaret, notFound, startsLeaving, typedPast, type AdviceContext, type PressedKey } from './keyAdvice';

const press = (key: string, mods: Partial<PressedKey> = {}): PressedKey => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });
const ctrl = (key: string) => press(key, { ctrlKey: true });
const at = (id: string, mode: GateMode = 'normal'): AdviceContext => ({ level: LEVELS.find((l) => l.id === id)!, mode, chapterOf });
const foreign = (e: PressedKey, ctx: AdviceContext) => adviseForeign(e, classifyKeyEvent(e, false), ctx);

/** Feed keys to a level's gate; the advice for the last one, which has to be refused. */
function refused(id: string, keys: string, o: { mode?: GateMode; caps?: boolean; before?: string } = {}) {
  const ctx = at(id, o.mode);
  const gate = new CommandGate(ctx.level.allowed);
  const list = parseKeys(keys);
  for (const k of list.slice(0, -1)) expect(gate.feed(k, ctx.mode, false).ok, k).toBe(true);
  const waiting = gate.waiting;
  const result = gate.feed(list.at(-1)!, ctx.mode, false);
  if (result.ok) throw new Error(`${keys} was taken`);
  return adviseRefused({ key: list.at(-1)!, result, gate, waiting, caps: o.caps ?? false, before: o.before ?? null }, ctx);
}

describe('keys from other editors', () => {
  it('names the Vim command, and says to leave Insert mode first', () => {
    expect(foreign(ctrl('z'), at('survive-undo'))).toEqual({ kind: 'foreign', press: 'Ctrl-Z', deed: 'undo', vim: 'u', where: { at: 'here' }, insert: false });
    expect(foreign(ctrl('z'), at('append-a', 'insert'))).toMatchObject({ vim: 'u', where: { at: 'here' }, insert: true });
    expect(foreign(press('z', { metaKey: true, shiftKey: true }), at('survive-undo'))).toMatchObject({ press: '⌘-Shift-Z', deed: 'redo' });
  });

  it('says which chapter teaches a command this level does not have', () => {
    expect(foreign(ctrl('f'), at('survive-x'))).toMatchObject({ vim: '/', where: { at: 'later', chapter: chapterOf('/') } });
    expect(foreign(press('Delete'), at('move-hjkl'))).toMatchObject({ vim: 'x', where: { at: 'known' } });
  });

  it('knows a Vim command, taught somewhere, for every such key', () => {
    for (const e of [...['z', 'y', 'c', 'x', 'v', 'f', 'ArrowLeft', 'ArrowRight'].map(ctrl), ...['Delete', 'Home', 'End', 'PageDown', 'PageUp'].map((k) => press(k))]) {
      const a = foreign(e, at('survive-insert'));
      expect(a, e.key).toMatchObject({ kind: e.key === 'z' ? 'noUndo' : 'foreign' });
      // Both languages have a full sentence for it.
      expect(enPages.advice.key(a!)).not.toContain('undefined');
      expect(zhTW.advice.key(a!)).not.toContain('undefined');
    }
  });

  it('never tells someone in Insert mode to press h j k l right away: that would type them', () => {
    const a = foreign(press('ArrowRight'), at('append-a', 'insert'))!;
    expect(enPages.advice.key(a)).toBe('Arrow keys are off here. Finish typing and press Esc, then move with `h` `j` `k` `l`.');
    expect(foreign(press('ArrowRight'), at('jump-forward'))).toMatchObject({ keys: ['j', 'k'] });
  });

  it('stops only the shortcuts that move the cursor, and leaves reload and tabs to the browser', () => {
    expect([ctrl('a'), ctrl('ArrowLeft'), ctrl('Home'), press('ArrowLeft', { altKey: true })].every((e) => movesCaret(e))).toBe(true);
    expect([ctrl('r'), ctrl('t'), ctrl('w'), ctrl('+'), press('a')].some((e) => movesCaret(e))).toBe(false);
    expect(movesCaret(ctrl('e'), true)).toBe(true);
    expect(movesCaret(press('r', { metaKey: true }), true)).toBe(false);
  });
});

describe('keys this level does not take', () => {
  it('capital and small letters are different commands', () => {
    expect(refused('survive-x', 'X')).toEqual({ kind: 'letterCase', key: 'X', needed: 'x', caps: false });
    expect(refused('survive-x', 'X', { caps: true })).toMatchObject({ caps: true });
    expect(refused('op-delete', 'dW')).toMatchObject({ kind: 'letterCase', needed: 'w' });
  });

  it('two different letters in a row look like typing', () => {
    expect(refused('survive-undo', 'X', { before: 'n' })).toBeNull();
    expect(refused('survive-undo', 'X', { before: 'X' })).toMatchObject({ kind: 'letterCase' });
  });

  it('Enter, Space and Backspace in Normal mode', () => {
    expect(refused('survive-insert', '<CR>')).toEqual({ kind: 'typesNothing', key: '<CR>', insert: 'i' });
    expect(refused('move-hjkl', '<Space>')).toEqual({ kind: 'moveKey', key: '<Space>', vim: 'l' });
  });

  it('a number before numbers are taught', () => {
    expect(refused('move-hjkl', '3')).toMatchObject({ kind: 'number', where: { at: 'later', chapter: chapterOf('1-9') } });
    expect(refused('survive-insert', '3')).toBeNull(); // most likely text
  });

  it('u on a selection is not undo', () => {
    expect(refused('visual-iw', 'u', { mode: 'visual' })).toEqual({ kind: 'visualUndo' });
  });

  it('undo where nothing can be undone', () => {
    expect(refused('move-hjkl', 'u')).toEqual({ kind: 'noUndo', press: 'u', moves: true });
    expect(refused('survive-insert', 'u')).toMatchObject({ moves: false });
  });

  it('a key that cannot follow the one before it', () => {
    expect(refused('op-yank', 'yp')).toEqual({ kind: 'cannotFollow', key: 'p', waiting: 'y' });
  });
});

describe('saving and leaving by habit', () => {
  it('knows the start of :wq and its relatives', () => {
    expect(['w', 'wq', 'q', 'q!', 'x'].every(startsLeaving)).toBe(true);
    expect(['', 'd', 'wx', 's/'].some(startsLeaving)).toBe(false);
  });

  it('says how the level ends, and leaves :wq levels alone', () => {
    expect(adviseLeaving('wq', at('survive-undo'), false)).toMatchObject({ kind: 'noSave', ends: 'edit' });
    expect(adviseLeaving('w', at('move-hjkl'), false)).toMatchObject({ ends: 'move' });
    expect(adviseLeaving('q!', at('survive-undo'), true)).toMatchObject({ kind: 'noQuit', prompt: true });
    expect(adviseLeaving('q!', at('survive-wq'), true)).toBeNull();
    expect(refused('survive-wq', 'Z')).toMatchObject({ kind: 'noSave', ends: 'wq' });
  });
});

describe('typing on after a line is right', () => {
  const target = ['one', 'two'];
  it('notices it, and stops once the line is right again', () => {
    const past = typedPast(null, ['one', 'x'], ['onej', 'x'], target);
    expect(past).toEqual({ line: 0, text: 'one' });
    expect(typedPast(past, ['onej', 'x'], ['onejj', 'x'], target)).toBe(past);
    expect(typedPast(past, ['onej', 'x'], ['one', 'x'], target)).toBeNull();
  });
  it('is quiet while typing toward the target, on a new line, or when lines do not line up', () => {
    expect(typedPast(null, ['on', 'x'], ['one', 'x'], target)).toBeNull();
    expect(typedPast(null, ['one', ''], ['one', 't'], ['one', ''])).toBeNull();
    expect(typedPast(null, ['one'], ['onej'], target)).toBeNull();
  });
});

it('f that finds nothing: says so, and points at the other case', () => {
  expect(notFound('f', 'n', 'a Name', 0)).toEqual({ letter: 'n', right: true, turn: null, other: 'N' });
  expect(notFound('F', 'a', 'a Name', 3)).toBeNull();
  expect(notFound('t', '<Space>', 'ab', 0)).toEqual({ letter: '<Space>', right: true, turn: null, other: null });
  expect(notFound('F', 'b', 'ab', 0)).toMatchObject({ turn: 'f' });
});

describe('typing that leads away from the target', () => {
  it('is a word typed as if in another editor, not a part of the way', () => {
    const target = ['Vim is fun!'];
    expect(ledAway(['Vim is fun!!!!'], ['Vim is fun!m is!!!'], target)).toBe(true);
    expect(ledAway(['Vim is fun!!!!'], ['Vim is fun!ab', '!!!'], target)).toBe(true);
    expect(ledAway(['Vim is fun!!!!'], ['Vim is fun!!!!'], target)).toBe(false);
    // Letters that the target has somewhere else do not make it right.
    expect(ledAway(['Keep'], ['m isKeep'], ['Keep this line safe.'])).toBe(true);
    expect(ledAway(['I like .'], ['I like Vi.'], ['I like Vim.'])).toBe(false);
  });
});
