import { CodeMirror } from '@replit/codemirror-vim';
import { Annotation, EditorSelection } from '@codemirror/state';
import { wordUnderCursor } from '../../core/motions';
import { noteTyped } from './changeList';
import { recordPaste } from './insertMode';
import { jumpsOf, searchedInPlace } from './jumpList';
import { registerText } from './macros';
import { upToMatch } from './motions';
import { repeatEx } from './prompts';
import { Pos, V, live, viewOf } from './shared';
import { tagAt, withTag } from './textObjects';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Marks the move to the start of the word that `*` and `#` make before they search. The cursor never stops there. */
export const searchHop = Annotation.define<boolean>();

/** Keys codemirror-vim does wrong on a Visual block, as keys it does right. X takes only the block; D and C go on to the line ends. */
const BLOCK_KEYS: Record<string, readonly string[]> = { D: ['$', 'd'], C: ['$', 'c'], X: ['d'], Y: ['y'] };

/**
 * Commands that fail in Vim when they change nothing. A failed command ends the macro that is playing,
 * and its repeats: 9@a stops at the last line (`:help @`).
 */
const CAN_FAIL = /^\d*([hjklwbeWBE;,%+-]|[fFtT].+|g[eE]|J|<C-[ax]>|[dcy]\d*([fFtT].+|[jk]))$/;
/** Motions of codemirror-vim that go nowhere when there is nothing to find. */
const MAY_MISS = new Set(['moveToCharacter', 'moveTillCharacter', 'repeatLastCharacterSearch', 'moveToMatchedSymbol', 'moveByLines']);
const MAX_MACRO_DEPTH = 200;

/** Every key on its way into codemirror-vim: the commands it does wrong, macros, and what . repeats. */
export function patchKeys(): void {
  // * and # first put the cursor on the start of the word, as a move of its own. Mark it, so that
  // a target there does not count as reached.
  const handleKey = V.handleKey;
  // What the register held before the recording that is running began.
  let recordedBefore: { keyBuffer: string[]; insertModeChanges: unknown[]; searchQueries: string[] } | null = null;
  const patchedKey = function (this: any, cm: any, key: string, origin: string) {
    const macro = V.getVimGlobalState_().macroModeState;
    if (key === '<Esc>' && cm.state.vim?.insertMode && cm.state.vim.inputState.keyBuffer.length > 0) {
      // Ctrl-r Esc in Insert mode gives up the paste only, as in Vim.
      cm.state.vim.inputState.keyBuffer.length = 0;
      return true;
    }
    if (key === '<Esc>' && cm.state.vim?.visualMode && !cm.state.vim.inputState.keyBuffer.length) {
      // codemirror-vim took the cursor that Esc leaves behind for a mouse selection, and gv forgot that it was V or Ctrl-v.
      const { vim } = cm.state;
      const { visualLine, visualBlock, sel } = vim;
      const handled = handleKey.call(this, cm, key, origin);
      if (!vim.visualMode && vim.lastSelection) Object.assign(vim.lastSelection, { visualLine, visualBlock, anchor: sel.anchor, head: sel.head });
      return handled;
    }
    if (live.macroEx && origin === 'macro') {
      const ex = live.macroEx;
      if (key === '<CR>' || key === '<Esc>') live.macroEx = null;
      if (key === '<CR>') ex.run(ex.text);
      else ex.text += key;
      return true;
    }
    if (key === '@' && !macro.latestRegister && (cm.state.vim?.inputState?.keyBuffer ?? []).at(-1) === '@') {
      // @@ before any macro: codemirror-vim would run the last deleted or copied text as keys.
      return handleKey.call(this, cm, '<Esc>', origin);
    }
    if (key === 't' && /^[ia]$/.test((cm.state.vim?.inputState?.keyBuffer ?? []).join(''))) {
      const { vim } = cm.state;
      const tag = tagAt(cm, vim.visualMode ? vim.sel.head : cm.getCursor());
      // No tag here: Vim gives the command up. codemirror-vim would start typing for cit.
      if (!tag) return handleKey.call(this, cm, vim.visualMode ? 'l' : '<Esc>', origin);
      if (vim.visualMode && vim.sel.anchor.line === vim.sel.head.line && vim.sel.anchor.ch === vim.sel.head.ch) {
        // A selection that was only just started begins with the tag, not where v was pressed.
        const from = cm.posFromIndex(vim.inputState.keyBuffer[0] === 'i' ? tag.open[1] : tag.open[0]);
        vim.sel = { anchor: from, head: from };
        return withTag(tag, () => handleKey.call(this, cm, key, origin));
      }
    }
    const waiting = (cm.state.vim?.inputState?.keyBuffer ?? []).at(-1);
    const register = (name: string) => V.getRegisterController().getRegister(name);
    if (waiting === '@' && (key === ':' || (key === '@' && macro.latestRegister === ':'))) return repeatEx(cm, () => handleKey.call(this, cm, key, origin));
    if (waiting === 'q' && !macro.isRecording && /^[a-z]$/.test(key)) {
      const { keyBuffer, insertModeChanges, searchQueries } = register(key);
      recordedBefore = { keyBuffer: [...keyBuffer], insertModeChanges: [...insertModeChanges], searchQueries: [...searchQueries] };
    }
    if (waiting === '@' && macro.isRecording && origin !== 'macro' && recordedBefore && (key === macro.latestRegister || key === '@')) {
      // @a while a is being recorded plays what a held before (nothing, after qaq). codemirror-vim played the keys typed so far.
      const reg = register(macro.latestRegister);
      const { keyBuffer, insertModeChanges, searchQueries } = reg;
      Object.assign(reg, recordedBefore);
      // This very key is written down before it plays. In the old contents it would be played as a command.
      reg.pushText = () => {};
      try {
        return handleKey.call(this, cm, key, origin);
      } finally {
        delete reg.pushText;
        Object.assign(reg, { keyBuffer, insertModeChanges, searchQueries });
        reg.pushText(key);
      }
    }
    if (key === 'q' && macro.isRecording && (cm.state.vim?.inputState?.keyBuffer ?? []).length > 0) {
      // fq, rq...: this q is the letter to find, not the end of the recording.
      registerText(macro, 'q');
      macro.isRecording = false;
      try {
        return handleKey.call(this, cm, key, origin);
      } finally {
        macro.isRecording = true;
      }
    }
    const state = cm.state.vim;
    const onEmptyLine = () => cm.getLine(cm.getCursor().line) === '';
    if ((key === 'w' || key === 'W') && state?.inputState.operator && !state.visualMode && onEmptyLine()) {
      // An empty line is a word of its own: cw and ciw type on it, diw does nothing. codemirror-vim took the next line's first word.
      const change = state.inputState.operator === 'change';
      const inner = state.inputState.keyBuffer.at(-1) === 'i';
      if (inner || (change && state.inputState.keyBuffer.length === 0)) {
        const handled = handleKey.call(this, cm, '<Esc>', origin);
        return change ? handleKey.call(this, cm, 'i', origin) : handled;
      }
    }
    if (state?.visualBlock && state.visualMode && state.inputState.keyBuffer.length === 0 && (key in BLOCK_KEYS || /^[Ics]$/.test(key))) {
      const { anchor, head } = state.sel;
      const left = Math.min(anchor.ch, head.ch);
      const first = Math.min(anchor.line, head.line);
      // I types on lines that end right before the block; c needs something to change.
      const reaches = Array.from({ length: Math.abs(anchor.line - head.line) + 1 }, (_, i) => cm.getLine(first + i).length >= left + (key === 'I' ? 0 : 1));
      const keys = BLOCK_KEYS[key] ?? [key];
      let handled = false;
      // $ moves the end of the selection: start from its left side.
      if (keys[0] === '$' && head.ch < anchor.ch) handleKey.call(this, cm, 'O', origin);
      for (const k of keys) handled = handleKey.call(this, cm, k, origin);
      // Typing on a block leaves out the lines that do not reach it.
      const { ranges } = viewOf(cm).state.selection;
      const kept = ranges.filter((_, i) => reaches[i]);
      if (state.insertMode && ranges.length === reaches.length && kept.length > 0 && kept.length < ranges.length) viewOf(cm).dispatch({ selection: EditorSelection.create([...kept], 0) });
      return handled;
    }
    if (state?.visualLine && state.visualMode && /^[uU~]$/.test(key) && state.inputState.keyBuffer.length === 0) {
      // Changing the case of whole lines ends at the start of the first one.
      const { anchor, head } = state.sel;
      const at = head.line < anchor.line ? new Pos(head.line, head.ch) : new Pos(anchor.line, 0);
      const handled = handleKey.call(this, cm, key, origin);
      cm.setCursor(at);
      return handled;
    }
    const replace = /^(\d*)r$/.exec((state?.inputState.keyBuffer ?? []).join(''));
    if (replace && !state.visualMode && key !== '<Esc>') {
      // 5rx with fewer than five letters left does nothing.
      const at = cm.getCursor();
      if (Number(replace[1] || 1) > cm.getLine(at.line).length - at.ch) return handleKey.call(this, cm, '<Esc>', origin);
    }
    if (key === '.' && state?.lastEditActionCommand && !state.visualMode && !state.insertMode) {
      // 3<C-a> then 2. adds 2. codemirror-vim repeated the first count for everything but operators.
      const count = /^\d+$/.exec(state.inputState.keyBuffer.join('')) ?? /^\d+$/.exec(state.inputState.prefixRepeat.join(''));
      const last = state.lastEditInputState;
      if (count && last) last.getRepeat = () => Number(count[0]);
    }
    if (state?.visualMode && state.inputState.keyBuffer.length === 0 && (key === 'S' || key === 'C' || (state.visualLine && (key === 'c' || key === 's')))) {
      // Changing whole selected lines leaves one empty line to type on. codemirror-vim does that for R
      // only: Vc glued the next line on, and VS broke off half way. The indent stays, as it does for cc.
      cm.setSelection = (from: { line: number; ch: number }, to: unknown) => {
        delete cm.setSelection;
        from.ch = Math.max(0, (cm.getLine(from.line) as string).search(/\S|$/));
        cm.setSelection(from, to);
      };
      // The register gets the whole lines, also their indent.
      const ends = [state.sel.anchor.line, state.sel.head.line].sort((a: number, b: number) => a - b);
      const lines: string = cm.getRange(new Pos(ends[0], 0), new Pos(ends[1], cm.getLine(ends[1]).length));
      const registers = V.getRegisterController();
      const { pushText } = registers;
      registers.pushText = (name: string, operator: string) => pushText.call(registers, name, operator, lines, true, false);
      try {
        return handleKey.call(this, cm, 'R', origin);
      } finally {
        delete cm.setSelection;
        registers.pushText = pushText;
      }
    }
    if (key === '<Esc>' && state?.visualMode && /\D/.test(state.inputState.keyBuffer.join(''))) {
      // vi and then Esc gives up the i. The selection stays until the next Esc.
      if (macro.isRecording && !macro.isPlaying) registerText(macro, key);
      state.inputState = new state.inputState.constructor();
      (CodeMirror as any).signal(cm, 'vim-command-done', '');
      return true;
    }
    const again = key === '.' && !state?.visualMode && !state?.insertMode ? state?.lastEditInputState : null;
    const toMatch = key === 'n' && !/\D/.test(state?.inputState.keyBuffer.join('') ?? '') ? state?.inputState.operator : again?.motion === 'findNext' && again.motionArgs?.forward ? again.operator : null;
    if (toMatch) return upToMatch(cm, toMatch, () => handleKey.call(this, cm, key, origin));
    if (key === '/' || key === '?') live.wasReversed = !!V.getVimGlobalState_().isReversed;
    const typed: string[] = cm.state.vim?.inputState?.keyBuffer ?? [];
    if ((key !== '*' && key !== '#') || !/^\d*$/.test(typed.join(''))) return handleKey.call(this, cm, key, origin);
    cm.setCursor = (p: { line: number; ch: number }) => {
      delete cm.setCursor;
      cm.cm6.dispatch({ selection: { anchor: cm.indexFromPos(p) }, annotations: searchHop.of(true) });
    };
    try {
      return handleKey.call(this, cm, key, origin);
    } finally {
      delete cm.setCursor;
    }
  };
  // The keys of the command a macro is playing now, and whether one of its commands failed.
  let macroCommand = '';
  let macroFailed = false;
  V.handleKey = function (this: any, cm: any, key: string, origin: string) {
    if (origin !== 'macro') {
      macroCommand = '';
      macroFailed = false;
    } else if (macroFailed) return true;
    live.handling++;
    live.macroTypes = false;
    recordPaste();
    const from = cm.getCursor();
    const docBefore = viewOf(cm).state.doc;
    const jumps = jumpsOf(cm);
    live.motionBefore = cm.state.vim?.lastMotion;
    const wasTyping = !!cm.state.vim?.insertMode;
    if (live.handling === 1 || origin === 'macro') live.textObject = /^[ia]$/.test((cm.state.vim?.inputState?.keyBuffer ?? []).join(''));
    const newCommand = !/\D/.test((cm.state.vim?.inputState?.keyBuffer ?? []).join(''));
    // A macro that keeps calling itself ends here, before the browser runs out of stack.
    if (live.handling > MAX_MACRO_DEPTH) macroFailed = true;
    const before = origin === 'macro' ? { doc: viewOf(cm).state.doc, at: cm.getCursor(), visual: !!cm.state.vim?.visualMode } : null;
    const global = V.getVimGlobalState_().macroModeState;
    const edit = { input: cm.state.vim?.lastEditInputState, action: cm.state.vim?.lastEditActionCommand, typed: { ...global.lastInsertModeChanges } };
    try {
      // v, qa and ma do not move: j and k still go back to the column they came from.
      const keepsColumn = /^([vV]|<C-v>|q.?|[m@].)$/.test((cm.state.vim?.inputState?.keyBuffer ?? []).join('') + key);
      const start = cm.state.vim && keepsColumn ? { motion: cm.state.vim.lastMotion, at: cm.getCursor(), doc: viewOf(cm).state.doc, visual: cm.state.vim.visualMode } : null;
      const wasVisual = !!cm.state.vim?.visualMode && cm.state.vim.inputState.keyBuffer.length === 0;
      const handled = patchedKey.call(this, cm, key, origin);
      // With nothing before it, Esc does not step back.
      if (wasTyping && key === '<Esc>' && !cm.state.vim?.insertMode && from.ch === 0) noteTyped(viewOf(cm), cm.getCursor());
      const word = key === '*' || key === '#' ? wordUnderCursor(cm.getLine(from.line), from.ch) : null;
      if (handled && newCommand && (key === 'n' || key === 'N' || word)) searchedInPlace(cm, from, jumps);
      // p with an empty register gives up in codemirror-vim, but forgets to leave Visual mode.
      if (wasVisual && (key === 'p' || key === 'P') && cm.state.vim?.visualMode) V.exitVisualMode(cm);
      // The Normal-mode cursor stands on a letter. After D then p, or v$ then Esc, it was left past the last one.
      const vim = cm.state.vim;
      const edited = vim && vim.lastEditInputState !== edit.input ? vim.lastEditInputState : null;
      const op = edited?.operator;
      // A d that found nothing to go to (dfx with no x) is not repeated either.
      const failed = op === 'delete' && MAY_MISS.has(edited.motion) && viewOf(cm).state.doc.eq(docBefore);
      if (op === 'yank' || failed) {
        // A yank is not a change: . repeats the change before it.
        vim.lastEditInputState = edit.input;
        vim.lastEditActionCommand = edit.action;
        Object.assign(global.lastInsertModeChanges, edit.typed);
      }
      if (vim && start && !start.visual && start.motion && !vim.lastMotion && !vim.insertMode) {
        const at = vim.visualMode ? vim.sel.anchor : cm.getCursor();
        if (at.line === start.at.line && at.ch === start.at.ch && viewOf(cm).state.doc.eq(start.doc)) vim.lastMotion = start.motion;
      }
      if (vim && !vim.insertMode && !vim.visualMode && !vim.inputState.operator) {
        const at = cm.getCursor();
        const last = Math.max(0, cm.getLine(at.line).length - 1);
        if (at.ch > last) cm.setCursor(at.line, last);
      }
      if (before && !macroFailed) {
        macroCommand += key;
        const input = vim?.inputState;
        const waits = !!input && (input.operator || input.keyBuffer.length > 0 || input.prefixRepeat.length > 0 || input.motionRepeat.length > 0);
        if (!waits) {
          const at = cm.getCursor();
          const same = at.line === before.at.line && at.ch === before.at.ch && viewOf(cm).state.doc.eq(before.doc) && before.visual === !!vim?.visualMode;
          macroFailed = same && CAN_FAIL.test(macroCommand);
          macroCommand = '';
        }
      }
      return handled;
    } finally {
      live.handling--;
      // Right after a key of a macro that opened Insert mode, codemirror-vim types the recorded text.
      live.macroTypes = origin === 'macro';
    }
  };
}
