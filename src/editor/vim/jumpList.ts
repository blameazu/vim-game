import type { EditorView, ViewUpdate } from '@codemirror/view';
import { NO_JUMPS, pushJump, walkJumps, type JumpList } from '../../core/jumps';
import { findDeclaration, wordUnderCursor } from '../../core/motions';
import { dropNeedlessEscapes } from './patterns';
import { Pos, V, live, viewOf } from './shared';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Each editor's jump list, kept the way Vim keeps it (src/core/jumps.ts). */
const jumpLists = new WeakMap<EditorView, JumpList>();
export const jumpsOf = (cm: any): JumpList => jumpLists.get(viewOf(cm)) ?? NO_JUMPS;
export function leaveMark(cm: any, from: { line: number; ch: number }): void {
  jumpLists.set(viewOf(cm), pushJump(jumpsOf(cm), from));
}

/** Each `u` or Ctrl-r that changes the text is a jump in Vim: Ctrl-o returns to where it was pressed. */
export function stepping(cm: any, step: () => void): void {
  const view = viewOf(cm);
  const list = jumpsOf(cm);
  const { doc } = view.state;
  leaveMark(cm, cm.getCursor());
  step();
  if (view.state.doc === doc) jumpLists.set(view, list);
}

/** Runs something that is a jump only if it returns true. The mark is left first, so that it follows its line. */
export function jumping(cm: any, run: () => boolean): void {
  const view = viewOf(cm);
  const list = jumpsOf(cm);
  leaveMark(cm, cm.getCursor());
  if (!run()) jumpLists.set(view, list);
}

/** Whether Ctrl-o has a place to go back to. */
export const hasJumped = (view: EditorView): boolean => (jumpLists.get(view)?.marks.length ?? 0) > 0;

/** A search whose only match is where the cursor already is counts as a jump too; codemirror-vim does not report it. */
export function searchedInPlace(cm: any, from: { line: number; ch: number }, before: JumpList): void {
  const at = cm.getCursor();
  const vim = cm.state.vim;
  if (at.line !== from.line || at.ch !== from.ch || jumpsOf(cm) !== before || vim?.inputState?.keyBuffer?.length) return;
  const query: RegExp | undefined = V.getVimGlobalState_().query;
  if (query && new RegExp(dropNeedlessEscapes(query.source), query.flags).test(cm.getValue())) leaveMark(cm, from);
}

/** After a change the jump list follows its lines, as in Vim; the columns stay. */
export function moveJumps(u: ViewUpdate): void {
  const list = jumpLists.get(u.view);
  if (!list || list.marks.length === 0) return;
  const { startState, state, changes } = u;
  const marks = list.marks.map((m) => {
    const old = startState.doc.line(Math.min(m.line + 1, startState.doc.lines));
    // Text put in front of a line (O, P) pushes it down, so stay on its side of the change.
    return { line: state.doc.lineAt(changes.mapPos(old.from, old.length > 0 ? 1 : -1)).number - 1, ch: m.ch };
  });
  jumpLists.set(u.view, { marks, at: list.at });
}

/** Ctrl-o, Ctrl-i and gd. */
export function patchJumps(): void {
  const landAt = (cm: any, to: { line: number; ch: number }) => {
    const { vim } = cm.state;
    // The column j and k remember is the one landed on.
    vim.lastMotion = null;
    vim.lastHPos = to.ch;
    const last = Math.max(0, cm.getLine(to.line).length - 1);
    cm.setCursor(new Pos(to.line, Math.min(to.ch, last)));
  };
  V.defineAction('jumpListWalk', (cm: any, args: any) => {
    const { list, to } = walkJumps(jumpsOf(cm), cm.getCursor(), (args.forward ? 1 : -1) * (args.repeat || 1));
    jumpLists.set(viewOf(cm), list);
    if (to) landAt(cm, { line: Math.min(to.line, cm.lastLine()), ch: to.ch });
    else cm.state.vim.lastMotion = live.motionBefore;
  });
  V.defineAction('goToDeclaration', (cm: any) => {
    const head = cm.getCursor();
    const w = wordUnderCursor(cm.getLine(head.line), head.ch);
    cm.state.vim.lastMotion = live.motionBefore;
    if (!w?.keyword) return;
    leaveMark(cm, head);
    const search = V.getVimGlobalState_();
    search.query = new RegExp(`\\b${w.word}\\b`, /[A-Z]/.test(w.word) ? 'gm' : 'gim');
    search.isReversed = false;
    const to = findDeclaration(viewOf(cm).state.doc.toJSON(), head, w.word);
    if (to) landAt(cm, to);
  });
  V.mapCommand('gd', 'action', 'goToDeclaration', {}, { context: 'normal' });
}
