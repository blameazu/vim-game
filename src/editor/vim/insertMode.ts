import { CodeMirror } from '@replit/codemirror-vim';
import { EditorSelection } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { typingFrom } from './changeList';
import { Pos, V, live, viewOf } from './shared';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** What Insert mode writes down for . and macros: pasted registers and Backspace. */

// A macro types the text again that it was recorded with. After Ctrl-r it has to paste what the register
// holds by then, as in Vim. `.` types the same text again, also in Vim.
let pasted: { name: string; text: string; after: number } | null = null;
const readRegister = (name: string) => String(V.getRegisterController().getRegister(name) ?? '');

/** codemirror-vim writes the pasted text down after the key was handled: turn it into a paste at the next command key (Esc at the latest). */
export const recordPaste = () => {
  if (!pasted) return;
  const { name, after } = pasted;
  let { text } = pasted;
  pasted = null;
  const { changes } = V.getVimGlobalState_().macroModeState.lastInsertModeChanges;
  // One change: the text, or the text and how much of it lies past the cursor. Letters typed since come after it.
  if (changes[after] !== text && changes[after]?.[0] !== text) return;
  changes[after] = {
    get 0() {
      if (live.macroTypes) text = readRegister(name);
      return text;
    },
    // Nothing lies past the cursor. It must not be a plain 0: that would type over the letters that follow.
    1: '0',
    toString: () => text,
  };
};

/** Backspace in Insert mode: one letter, or the line break at the start of a line. */
export function deleteBefore(view: EditorView): boolean {
  // A Visual block I or A has one cursor per line.
  const change = view.state.changeByRange((r) => ({
    range: EditorSelection.cursor(Math.max(0, r.head - 1)),
    changes: r.head > 0 ? { from: r.head - 1, to: r.head } : [],
  }));
  if (!change.changes.empty) view.dispatch({ ...change, userEvent: 'delete.backward', scrollIntoView: true });
  return true;
}

/**
 * Ctrl-u in Insert mode (ins_bs in Vim's edit.c): first what was typed, then what stood before it on the line,
 * but not the indent. At the start of the line it joins the line above, like Backspace.
 */
function deleteTyped(cm: any): void {
  const view = viewOf(cm);
  const { line, ch } = cm.getCursor();
  if (ch === 0) return void deleteBefore(view);
  const indent = /^\s*/.exec(cm.getLine(line))![0].length;
  const began = typingFrom(view);
  const stop = Math.max(indent < ch ? indent : 0, began && began.line === line && began.ch < ch ? began.ch : 0);
  const to = cm.indexFromPos(new Pos(line, ch));
  view.dispatch({ changes: { from: to - (ch - stop), to }, userEvent: 'delete.backward', scrollIntoView: true });
}

export function patchInsertMode(): void {
  V.defineAction('deleteTyped', (cm: any) => {
    // `.` and macros do the same again, through the table of keys below.
    const { lastInsertModeChanges } = V.getVimGlobalState_().macroModeState;
    if (lastInsertModeChanges.maybeReset) Object.assign(lastInsertModeChanges, { changes: [], maybeReset: false });
    lastInsertModeChanges.changes.push(new V.InsertModeKey('Ctrl-U', { key: 'u', ctrlKey: true }));
    deleteTyped(cm);
  });
  V.mapCommand('<C-u>', 'action', 'deleteTyped', {}, { context: 'insert' });
  (CodeMirror as any).keys['Ctrl-U'] = deleteTyped;


  // codemirror-vim files Ctrl-r 0 as a change of its own, and `.` then forgot the command it was typed in.
  V.mapCommand('<C-r><register>', 'action', 'insertRegister', {}, { context: 'insert' });
  V.defineAction('insertRegister', (cm: any, args: any) => {
    const name = args.selectedCharacter;
    const text = readRegister(name);
    if (!text) return;
    const macro = V.getVimGlobalState_().macroModeState;
    if (macro.isRecording && !macro.isPlaying) pasted = { name, text, after: macro.lastInsertModeChanges.changes.length };
    cm.replaceSelection(text);
  });

  // `.` and counts repeat a Backspace typed in Insert mode through this; as one letter each.
  (CodeMirror as any).keys.Backspace = (cm: any) => deleteBefore(viewOf(cm));
}
