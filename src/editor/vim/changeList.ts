import type { EditorView, ViewUpdate } from '@codemirror/view';
import { Pos, V, viewOf, type At } from './shared';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Where each editor was changed, for `g;`, and where typing ended last, for `gi`. Kept the way Vim keeps them (change.c, edit.c). */
interface Places {
  /** Oldest first. */
  changes: At[];
  /** Where in the list `g;` stands: past the end after every change. */
  at: number;
  /** Where Insert mode was left, before Esc moved the cursor back: the mark '^ of Vim. */
  typed: At | null;
  /** The first place typed in since Insert mode began, for Ctrl-u. Backspace can move it back. */
  began: At | null;
}
const places = new WeakMap<EditorView, Places>();
const placesOf = (view: EditorView): Places => {
  const found = places.get(view) ?? { changes: [], at: 0, typed: null, began: null };
  places.set(view, found);
  return found;
};

/** Two changes on a line this close count as one place. */
const NEAR = 79;
const LIST_SIZE = 100;

export const hasChanged = (view: EditorView): boolean => placesOf(view).changes.length > 0;
export const hasTyped = (view: EditorView): boolean => placesOf(view).typed !== null;

/** Where the typing going on now began, or null before the first letter. */
export const typingFrom = (view: EditorView): At | null => placesOf(view).began;
export const noteTyping = (view: EditorView): void => {
  placesOf(view).began = null;
};

/** Lines move with the text. */
function follow(u: ViewUpdate, p: At): At & { deleted: boolean } {
  const { doc } = u.startState;
  const old = doc.line(Math.min(p.line + 1, doc.lines));
  const line = u.state.doc.lineAt(u.changes.mapPos(old.from, old.length > 0 ? 1 : -1)).number - 1;
  let deleted = false;
  u.changes.iterChanges((from, to) => {
    deleted ||= from <= old.from && to > old.to;
  });
  return { line, ch: p.ch, deleted };
}

/** Where Vim says a change was: the last letter typed, the first letter of what was deleted or put in, or the start of whole lines. */
function placeOf(u: ViewUpdate, typing: boolean): At {
  let from = 0;
  let to = 0;
  let removed = 0;
  let removedText = '';
  let inserted = '';
  u.changes.iterChanges((fromA, toA, fromB, toB, text) => {
    removedText = u.startState.doc.sliceString(fromA, toA);
    [from, to, removed, inserted] = [fromB, toB, toA - fromA, text.toString()];
  });
  const { doc } = u.state;
  const place = (offset: number): At => {
    const line = doc.lineAt(Math.min(offset, doc.length));
    return { line: line.number - 1, ch: offset - line.from };
  };
  if (typing && removed === 0) return inserted.endsWith('\n') ? place(to) : place(to - 1);
  const at = place(from);
  // The last lines were deleted, with the line break before them.
  if (inserted === '' && removedText.startsWith('\n') && from === doc.length) return { line: at.line, ch: 0 };
  // J takes the line below away.
  if (removedText.includes('\n') && at.ch > 0 && at.line + 1 < doc.lines) return { line: at.line + 1, ch: 0 };
  // Whole lines put in below the last one start with their line break.
  if (inserted.startsWith('\n')) return { line: at.line + 1, ch: 0 };
  return inserted.includes('\n') ? { line: at.line, ch: 0 } : at;
}

/** Remember where the text changed. `fresh`: the first change of a command that can be undone. */
export function noteChange(u: ViewUpdate, typing: boolean, fresh: boolean): void {
  const p = placesOf(u.view);
  // Of a place on a deleted line, the list keeps the line above; where typing ended is forgotten.
  p.changes = p.changes.map((c) => {
    const { line, ch, deleted } = follow(u, c);
    return { line: deleted ? Math.max(0, line - 1) : line, ch };
  });
  const typed = p.typed && follow(u, p.typed);
  p.typed = typed && !typed.deleted ? { line: typed.line, ch: typed.ch } : null;
  if (typing) {
    let from = u.state.doc.length;
    u.changes.iterChanges((_a, _b, start) => {
      from = Math.min(from, start);
    });
    const line = u.state.doc.lineAt(from);
    const at = { line: line.number - 1, ch: from - line.from };
    if (!p.began || at.line < p.began.line || (at.line === p.began.line && at.ch < p.began.ch)) p.began = at;
  }
  const now = placeOf(u, typing);
  const last = p.changes.at(-1);
  const near = last && last.line === now.line && Math.abs(last.ch - now.ch) <= NEAR;
  p.changes = last && (!fresh || near) ? [...p.changes.slice(0, -1), now] : [...p.changes, now].slice(-LIST_SIZE);
  p.at = p.changes.length;
}

/** Insert mode is about to end with the cursor here. */
export function noteTyped(view: EditorView, at: At): void {
  placesOf(view).typed = { line: at.line, ch: at.ch };
}

/** `g;` and `gi`. */
export function patchChangeList(): void {
  V.defineAction('goToChange', (cm: any, args: any) => {
    const p = placesOf(viewOf(cm));
    const to = Math.max(0, p.at - (args.repeat || 1));
    // At the oldest change Vim says so and stays.
    if (p.changes.length === 0 || (p.at === 0 && to === 0)) return;
    p.at = to;
    const { line, ch } = p.changes[to]!;
    cm.state.vim.lastMotion = null;
    const at = Math.min(line, cm.lastLine());
    const col = Math.max(0, Math.min(ch, cm.getLine(at).length - 1));
    cm.state.vim.lastHPos = col;
    cm.setCursor(new Pos(at, col));
  });
  V.mapCommand('g;', 'action', 'goToChange', {}, { context: 'normal' });

  V.defineAction('typeOn', function (this: any, cm: any, args: any, vim: any) {
    const { typed } = placesOf(viewOf(cm));
    if (typed) {
      const line = Math.min(typed.line, cm.lastLine());
      cm.setCursor(new Pos(line, Math.min(typed.ch, cm.getLine(line).length)));
    }
    // `.` types where the cursor is, like after i.
    vim.lastEditActionCommand = { keys: 'i', type: 'action', action: 'enterInsertMode', isEdit: true, actionArgs: { insertAt: 'inplace' } };
    this.enterInsertMode(cm, { repeat: args.repeat, ...(typed ? { head: cm.getCursor() } : {}) }, vim);
  });
  V.mapCommand('gi', 'action', 'typeOn', {}, { context: 'normal', isEdit: true });
}
