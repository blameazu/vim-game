import { CodeMirror, Vim } from '@replit/codemirror-vim';
import type { EditorView } from '@codemirror/view';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** What the parts of the Vim setup share. */

export const V = Vim as any;
export const Pos = (CodeMirror as any).Pos as new (line: number, ch: number) => { line: number; ch: number };
export const proto = (CodeMirror as any).prototype;

export interface At {
  line: number;
  ch: number;
}

export const viewOf = (cm: any): EditorView => cm.cm6 as EditorView;

/** What is true while a key is being handled. codemirror-vim is one for the whole page, so this is too. */
export const live = {
  /** How many Vim keys are being handled right now (a macro handles keys inside a key). */
  handling: 0,
  /** The command being run ends in a text object (iw, ap). */
  textObject: false,
  /**
   * The motion before this key. codemirror-vim forgets it before it runs an action. One that goes nowhere must
   * not lose the column j and k remember.
   */
  motionBefore: null as unknown,
  /** Keys come from a macro: it types the text again that it was recorded with. */
  macroTypes: false,
  /** Which way `n` went before a / or ? prompt opened (the prompt changes it at once). */
  wasReversed: false,
  /** gn is looking for its match. */
  selectsMatch: false,
  /** The `:` command that is changing the text: u goes back to the start of the first line it changed. */
  exChange: null as 's' | 'd' | null,
  /** The `:` command a macro is typing while it plays: its text so far, and what runs it. */
  macroEx: null as { text: string; run: (text: string) => void } | null,
};

/** Whether an operator takes whole lines depends on where the motion went. Set every time, because . runs the same arguments again. */
export const takeLines = (lines: boolean, motionArgs: any, input: any) => {
  motionArgs.linewise = lines;
  if (input?.operatorArgs) input.operatorArgs.linewise = lines;
};
