import { CodeMirror } from '@replit/codemirror-vim';
import { EditorSelection } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { V, live, viewOf } from './shared';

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

export function patchInsertMode(): void {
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
