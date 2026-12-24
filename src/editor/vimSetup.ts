import { CodeMirror, Vim } from '@replit/codemirror-vim';
import { Annotation, EditorSelection } from '@codemirror/state';
import type { EditorView, ViewUpdate } from '@codemirror/view';
import { NO_JUMPS, pushJump, walkJumps, type JumpList } from '../core/jumps';
import { findCharacter, findDeclaration, HALF_SCREEN, wordUnderCursor } from '../core/motions';
import { exName } from '../core/commands';
import { SHIFT_WIDTH, straighten } from '../core/indent';
import { quoteObject } from '../core/quotes';
import { tagAround, tagOffset, type TagPair } from '../core/tags';
import { jsExCommand, jsPattern, typedReplacement } from '../core/vimPattern';

/* eslint-disable @typescript-eslint/no-explicit-any */

let patched = false;

/** How the line starts in which `:s` with the c flag asks about a match. */
export const ASK_LABEL = 'replace with ';

/** How many Vim keys are being handled right now (a macro handles keys inside a key). */
let handling = 0;
/** True while Vim itself handles a key, so a text change now is Vim's own, not typed text. */
export const vimHandling = (): boolean => handling > 0;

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

/** Per-editor hooks that the global Vim patches call back into. */
export interface EditorHooks {
  undo: () => void;
  redo: () => void;
  wq: () => void;
}
const hooks = new WeakMap<EditorView, EditorHooks>();

export function registerHooks(view: EditorView, h: EditorHooks): void {
  hooks.set(view, h);
}

const viewOf = (cm: any): EditorView => cm.cm6 as EditorView;

/** Each editor's jump list, kept the way Vim keeps it (src/core/jumps.ts). */
const jumpLists = new WeakMap<EditorView, JumpList>();
const jumpsOf = (cm: any): JumpList => jumpLists.get(viewOf(cm)) ?? NO_JUMPS;
function leaveMark(cm: any, from: { line: number; ch: number }): void {
  jumpLists.set(viewOf(cm), pushJump(jumpsOf(cm), from));
}

/** Whether Ctrl-o has a place to go back to. */
export const hasJumped = (view: EditorView): boolean => (jumpLists.get(view)?.marks.length ?? 0) > 0;

/** A search whose only match is where the cursor already is counts as a jump too; codemirror-vim does not report it. */
function searchedInPlace(cm: any, from: { line: number; ch: number }, before: JumpList): void {
  const at = cm.getCursor();
  const vim = cm.state.vim;
  if (at.line !== from.line || at.ch !== from.ch || jumpsOf(cm) !== before || vim?.inputState?.keyBuffer?.length) return;
  const query: RegExp | undefined = (Vim as any).getVimGlobalState_().query;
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

/**
 * Game-wide tweaks to the codemirror-vim emulation, applied once.
 *
 * - `j`/`k` do not move on the last/first line, like real Vim (codemirror-vim
 *   jumps to the line end/start). The motion keeps its name, so the
 *   "remember the column" logic keeps working.
 * - `}` past the last paragraph goes to the end of the document, like real Vim
 *   (codemirror-vim stops at the start of the last line).
 * - Undo uses the game's own per-command undo steps (src/editor/undo.ts), so
 *   `u` undoes one whole command, the same way no matter how fast you type.
 * - A linewise delete that reaches the last line (`dj`, `2dd`, `dG` near the
 *   end) removes those lines completely, like real Vim (codemirror-vim only
 *   handles `dd` on the last line and leaves an empty line otherwise).
 * - Backspace is repeated by `.` and macros with the rest of the typing.
 * - Ctrl-r redoes with the same steps.
 * - Ctrl-d and Ctrl-u move HALF_SCREEN lines and land on the first letter, like Vim's default
 *   (codemirror-vim measures pixels and keeps the column).
 * - Ctrl-o and Ctrl-i walk a jump list kept by Vim's rules, and `gd` exists.
 * - Ctrl-r in Insert mode does not stop `.` from repeating the whole command.
 * - `J` puts no space next to an empty line or before a `)`, like Vim.
 * - `it` and `at` work on HTML tags (codemirror-vim needs a language package for that).
 * - `:wq` exists and tells the level it ran.
 * - `*` on a symbol run with a dash (`->`), `/]`, and `di<` before a < > block search instead of
 *   throwing: codemirror-vim writes `\-`, `]` and `\<`, which unicode regexes reject.
 *
 * src/core/motions.ts models the same motions for the solver.
 */
export function patchVim(): void {
  if (patched) return;
  patched = true;
  const V = Vim as any;
  const Pos = (CodeMirror as any).Pos as new (line: number, ch: number) => { line: number; ch: number };

  V.defineMotion('moveByLines', function (this: any, cm: any, head: any, motionArgs: any, vim: any) {
    let endCh = head.ch;
    switch (vim.lastMotion) {
      case this.moveByLines:
      case this.moveByDisplayLines:
      case this.moveByScroll:
      case this.moveToColumn:
      case this.moveToEol:
        endCh = vim.lastHPos;
        break;
      default:
        vim.lastHPos = endCh;
    }
    const repeat = motionArgs.repeat + (motionArgs.repeatOffset || 0);
    let line = motionArgs.forward ? head.line + repeat : head.line - repeat;
    line = Math.min(Math.max(line, cm.firstLine()), cm.lastLine());
    // No move at the first or last line; null also stops an operator (dj there does nothing).
    if (line === head.line && repeat !== 0) return null;
    if (motionArgs.toFirstChar) {
      const text: string = cm.getLine(line);
      const first = text.search(/\S/);
      endCh = first === -1 ? text.length : first;
      vim.lastHPos = endCh;
    }
    return new Pos(line, endCh);
  });

  V.defineMotion('moveByScroll', function (this: any, cm: any, head: any, motionArgs: any, vim: any) {
    const line = Math.min(Math.max(head.line + (motionArgs.forward ? HALF_SCREEN : -HALF_SCREEN), cm.firstLine()), cm.lastLine());
    if (line === head.line) {
      const sticky = [this.moveByLines, this.moveByDisplayLines, this.moveByScroll, this.moveToColumn, this.moveToEol];
      if (!sticky.includes(vim.lastMotion)) vim.lastHPos = head.ch;
      return new Pos(head.line, head.ch);
    }
    // The window moves with the cursor, so it keeps its place on the screen.
    cm.scrollTo(null, cm.getScrollInfo().top + (line - head.line) * cm.defaultTextHeight());
    const text: string = cm.getLine(line);
    const first = text.search(/\S/);
    vim.lastHPos = first === -1 ? text.length : first;
    return new Pos(line, vim.lastHPos);
  });

  // Whether an operator takes whole lines depends on where the motion went. Set every time, because . runs the
  // same arguments again.
  const takeLines = (lines: boolean, motionArgs: any, input: any) => {
    motionArgs.linewise = lines;
    if (input?.operatorArgs) input.operatorArgs.linewise = lines;
  };
  V.defineMotion('moveByParagraph', function (cm: any, head: any, motionArgs: any, vim: any, input: any) {
    leaveMark(cm, head);
    const to: any = paragraphMotion(cm, head, motionArgs, Pos);
    motionArgs.toJumplist = true;
    if (vim.visualMode || !input?.operator) return to;
    // Between two starts of lines { and } take the lines, without the last one (`:help exclusive-linewise`).
    const [start, end] = to.line < head.line ? [to, head] : [head, to];
    const lines = end.line > start.line && end.ch === 0 && (cm.getLine(start.line) as string).slice(0, start.ch).trim() === '';
    const toEnd = to.line === cm.lastLine() && to.ch > 0;
    takeLines(lines && !toEnd, motionArgs, input);
    if (!lines || toEnd) return to;
    const last = new Pos(end.line - 1, 0);
    if (to.line > head.line) return last;
    motionArgs.toJumplist = false; // The jump list cannot take a range.
    return [last, to];
  });

  // gg and G. With a count past the end (99G) codemirror-vim lands in column 0 of the last line;
  // Vim goes to its first letter, as G does.
  V.defineMotion('moveToLineOrEdgeOfDocument', (cm: any, head: any, motionArgs: any) => {
    leaveMark(cm, head);
    const n = motionArgs.repeatIsExplicit ? motionArgs.repeat - 1 : motionArgs.forward ? cm.lastLine() : cm.firstLine();
    const line = Math.min(Math.max(n, cm.firstLine()), cm.lastLine());
    const text: string = cm.getLine(line);
    const first = text.search(/\S/);
    return new Pos(line, first === -1 ? text.length : first);
  });

  // On the last line a count that asks for more lines fails (2dd, 3>>, 2D, 2$). Higher up it takes what is there.
  const tooFar = (cm: any, head: any, motionArgs: any) => motionArgs.repeat > 1 && head.line === cm.lastLine();
  V.defineMotion('expandToLine', (cm: any, head: any, motionArgs: any) =>
    tooFar(cm, head, motionArgs) ? null : new Pos(head.line + motionArgs.repeat - 1, Infinity));
  V.defineMotion('moveToEol', function (this: any, cm: any, head: any, motionArgs: any, vim: any) {
    if (tooFar(cm, head, motionArgs)) {
      const sticky = [this.moveByLines, this.moveByDisplayLines, this.moveByScroll, this.moveToColumn, this.moveToEol];
      if (!sticky.includes(vim.lastMotion)) vim.lastHPos = head.ch;
      return null;
    }
    vim.lastHPos = Infinity;
    const to = cm.clipPos(new Pos(head.line + motionArgs.repeat - 1, Infinity));
    to.ch--;
    vim.lastHSPos = cm.charCoords(to, 'div').left;
    // A Visual block takes the line as it is, so 3$ on the last lines must stop at the last one.
    return new Pos(Math.min(head.line + motionArgs.repeat - 1, cm.lastLine()), Infinity);
  });

  // f F t T ; and %. A letter that is not there cancels the operator too: codemirror-vim deleted the
  // letter under the cursor for a df that found nothing.
  const charMotion = (increment: number) => (cm: any, head: any, args: any) => {
    Object.assign(V.getVimGlobalState_().lastCharacterSearch, { increment, forward: args.forward, selectedCharacter: args.selectedCharacter });
    const ch = findCharacter(cm.getLine(head.line), head.ch, args.repeat, args.forward, args.selectedCharacter);
    return ch === -1 ? null : new Pos(head.line, ch + increment);
  };
  V.defineMotion('moveToCharacter', charMotion(0));
  V.defineMotion('moveTillCharacter', (cm: any, head: any, args: any) => charMotion(args.forward ? -1 : 1)(cm, head, args));
  V.defineMotion('repeatLastCharacterSearch', (cm: any, head: any, args: any) => {
    const last = V.getVimGlobalState_().lastCharacterSearch;
    const forward = args.forward === last.forward;
    const increment = last.increment ? (forward ? -1 : 1) : 0;
    args.inclusive = forward;
    const ch = findCharacter(cm.getLine(head.line), head.ch - increment, args.repeat, forward, last.selectedCharacter);
    return ch === -1 ? null : new Pos(head.line, ch + increment);
  });
  V.defineMotion('moveToMatchedSymbol', (cm: any, head: any) => {
    const ahead = (cm.getLine(head.line) as string).slice(head.ch).search(/[()[\]{}]/);
    const to = ahead === -1 ? null : cm.findMatchingBracket(new Pos(head.line, head.ch + ahead)).to;
    if (to) leaveMark(cm, head);
    return to;
  });
  const landAt = (cm: any, to: { line: number; ch: number }) => {
    const { vim } = cm.state;
    // The column j and k remember is the one landed on.
    vim.lastMotion = null;
    vim.lastHPos = to.ch;
    const last = Math.max(0, cm.getLine(to.line).length - 1);
    cm.setCursor(new Pos(to.line, Math.min(to.ch, last)));
  };
  // codemirror-vim forgets the last motion before it runs an action. One that goes nowhere must
  // not lose the column j and k remember.
  let motionBefore: unknown = null;
  V.defineAction('jumpListWalk', (cm: any, args: any) => {
    const { list, to } = walkJumps(jumpsOf(cm), cm.getCursor(), (args.forward ? 1 : -1) * (args.repeat || 1));
    jumpLists.set(viewOf(cm), list);
    if (to) landAt(cm, { line: Math.min(to.line, cm.lastLine()), ch: to.ch });
    else cm.state.vim.lastMotion = motionBefore;
  });
  V.defineAction('goToDeclaration', (cm: any) => {
    const head = cm.getCursor();
    const w = wordUnderCursor(cm.getLine(head.line), head.ch);
    cm.state.vim.lastMotion = motionBefore;
    if (!w?.keyword) return;
    leaveMark(cm, head);
    const search = V.getVimGlobalState_();
    search.query = new RegExp(`\\b${w.word}\\b`, /[A-Z]/.test(w.word) ? 'gm' : 'gim');
    search.isReversed = false;
    const to = findDeclaration(viewOf(cm).state.doc.toJSON(), head, w.word);
    if (to) landAt(cm, to);
  });
  V.mapCommand('gd', 'action', 'goToDeclaration', {}, { context: 'normal' });
  // + - and _ take whole lines after an operator, like j and k.
  V.mapCommand('+', 'motion', 'moveByLines', { forward: true, toFirstChar: true, linewise: true });
  V.mapCommand('-', 'motion', 'moveByLines', { forward: false, toFirstChar: true, linewise: true });
  V.mapCommand('_', 'motion', 'moveByLines', { forward: true, toFirstChar: true, repeatOffset: -1, linewise: true });

  // e does not say that it goes forward, or an operator would treat it like w: d2e that ended on the first
  // letter of a line (the word "a") stopped at the line before.
  V.defineMotion('moveToWordEnd', function (this: any, cm: any, head: any, motionArgs: any, vim: any) {
    return this.moveByWords(cm, head, { ...motionArgs, forward: true, wordEnd: true }, vim);
  });
  V.mapCommand('e', 'motion', 'moveToWordEnd', { inclusive: true });
  V.mapCommand('E', 'motion', 'moveToWordEnd', { inclusive: true, bigWord: true });

  // b and ge at the start of the text fail, so cb does not start typing there. cb at the start of a line stops at the
  // end of the line before (`:help exclusive`); codemirror-vim glued the two lines together.
  V.defineMotion('moveWordBack', function (this: any, cm: any, head: any, motionArgs: any, vim: any, input: any) {
    const to = this.moveByWords(cm, head, motionArgs, vim);
    if (!to || (to.line === head.line && to.ch === head.ch)) return null;
    const joins = input?.operator === 'change' && !motionArgs.wordEnd && head.ch === 0 && to.line < head.line;
    return joins ? [new Pos(head.line - 1, cm.getLine(head.line - 1).length), to] : to;
  });
  V.mapCommand('b', 'motion', 'moveWordBack', { forward: false, wordEnd: false });
  V.mapCommand('B', 'motion', 'moveWordBack', { forward: false, wordEnd: false, bigWord: true });
  V.mapCommand('ge', 'motion', 'moveWordBack', { forward: false, wordEnd: true, inclusive: true });
  V.mapCommand('gE', 'motion', 'moveWordBack', { forward: false, wordEnd: true, bigWord: true, inclusive: true });

  // di{ on a block of lines takes the lines between the brackets and leaves the closing one where it is.
  // codemirror-vim pulled an indented } up behind the {.
  V.defineMotion('textObject', function (this: any, cm: any, head: any, motionArgs: any, vim: any, input: any) {
    if (motionArgs.selectedCharacter === 'p' && !vim.visualMode) {
      const lines = paragraphLines((cm.getValue() as string).split('\n'), head.line, motionArgs.repeat || 1, !motionArgs.textObjectInner);
      if (!lines) return null;
      takeLines(true, motionArgs, input);
      return [new Pos(lines[0], 0), new Pos(lines[1], 0)];
    }
    const range = this.textObjectManipulation(cm, head, motionArgs, vim);
    if (!Array.isArray(range) || !/^[(){}[\]<>bB]$/.test(motionArgs.selectedCharacter)) return range;
    if (vim.visualMode) {
      // vi{ selects those lines up to their line break. The } is one after the end of the selection.
      const [from, to] = range;
      const close = to.ch >= cm.getLine(to.line).length ? new Pos(to.line + 1, 0) : new Pos(to.line, to.ch + 1);
      const inLines = !!motionArgs.textObjectInner && close.line > from.line + 1 && close.line <= cm.lastLine()
        && from.ch >= cm.getLine(from.line).length && (cm.getLine(close.line) as string).slice(0, close.ch).trim() === '';
      return inLines ? [new Pos(from.line + 1, 0), new Pos(close.line - 1, cm.getLine(close.line - 1).length)] : range;
    }
    const [start, end] = range;
    const lines = !!motionArgs.textObjectInner && end.line > start.line + 1
      && start.ch >= cm.getLine(start.line).length && (cm.getLine(end.line) as string).slice(0, end.ch).trim() === '';
    takeLines(lines, motionArgs, input);
    if (lines) return [new Pos(start.line + 1, 0), new Pos(end.line - 1, 0)];
    if (!motionArgs.textObjectInner || end.line === start.line || start.ch < cm.getLine(start.line).length) return range;
    // The line break after the { stays also when the } has text before it, or nothing at all.
    const next = new Pos(start.line + 1, 0);
    return [next, end.line === next.line && (cm.getLine(end.line) as string).slice(0, end.ch).trim() === '' ? next : end];
  });
  V.mapCommand('a<character>', 'motion', 'textObject', {});
  V.mapCommand('i<character>', 'motion', 'textObject', { textObjectInner: true });

  // The cursor goes to the start of what was yanked (yiw, yb, ya(, yip). codemirror-vim left it where it was,
  // so P after it pasted into the middle of the word.
  V.defineOperator('yank', (cm: any, args: any, ranges: any[], oldAnchor: any, newHead: any) => {
    const vim = cm.state.vim;
    V.getRegisterController().pushText(args.registerName, 'yank', cm.getSelection(), args.linewise, vim.visualBlock);
    const before = (a: any, b: any) => a.line < b.line || (a.line === b.line && a.ch < b.ch);
    const start = before(ranges[0].head, ranges[0].anchor) ? ranges[0].head : ranges[0].anchor;
    if (vim.visualMode) return [vim.sel.anchor, vim.sel.head].reduce((a, b) => (before(b, a) ? b : a), start);
    if (!args.linewise) return start;
    // Whole lines: yk and ygg land where the motion does, yj and yG stay, yip starts at its first letter.
    if (textObject || !newHead) return new Pos(start.line, 0);
    return before(newHead, oldAnchor) ? newHead : oldAnchor;
  });

  V.defineOperator('delete', (cm: any, args: any, ranges: any[]) => {
    const vim = cm.state.vim;
    let text: string;
    let finalHead: { line: number; ch: number };
    if (!vim.visualBlock) {
      let { anchor, head } = ranges[0];
      const last = cm.lastLine();
      const wholeLines = () => {
        args = { ...args, linewise: true };
        anchor = new Pos(anchor.line, 0);
        // From here on `head` is the start of the line after the last one.
        head = new Pos(head.line + 1, 0);
      };
      if (vim.visualMode && !args.linewise) {
        // A selection that goes past the last letter (v$, or v on an empty line) takes the line break too.
        const { anchor: a, head: h } = vim.sel;
        const end = a.line > h.line || (a.line === h.line && a.ch > h.ch) ? a : h;
        if (end.line < last && end.ch >= cm.getLine(end.line).length) head = new Pos(end.line + 1, 0);
      } else if (!args.linewise && head.line > anchor.line) {
        const indent = !cm.getLine(anchor.line).slice(0, anchor.ch).trim();
        if (head.ch === 0 && !textObject) {
          // An exclusive motion that ends in column 0 stops at the end of the line before, so db there keeps the
          // line break. From the start of a line it takes whole lines (`:help exclusive`).
          head = new Pos(head.line - 1, cm.getLine(head.line - 1).length);
          if (indent) wholeLines();
        }
        // What would leave nothing but a blank line takes whole lines too (dat, d}, d% on a block; `:help d-special`).
        if (!args.linewise && head.line > anchor.line && indent && !cm.getLine(head.line).slice(head.ch).trim()) wholeLines();
      }
      // Column 0 of an empty last line is the end of the line before it.
      const reachesEnd = head.line > last || (head.line === last && head.ch > 0 && head.ch >= cm.getLine(last).length);
      let tookNewline = false;
      if (args.linewise && reachesEnd && anchor.ch === 0 && anchor.line > cm.firstLine()) {
        // Take the newline before the first deleted line, so no empty line is left behind.
        anchor = new Pos(anchor.line - 1, cm.getLine(anchor.line - 1).length);
        tookNewline = true;
      }
      text = cm.getRange(anchor, head);
      cm.replaceRange('', anchor, head);
      // The register holds the lines themselves, as if the newline came after them.
      if (tookNewline) text = text.slice(1) + '\n';
      finalHead = anchor;
      if (args.linewise) {
        const line: string = cm.getLine(anchor.line);
        const first = line.search(/\S/);
        finalHead = new Pos(anchor.line, first === -1 ? line.length : first);
      }
    } else {
      text = cm.getSelection();
      cm.replaceSelections(ranges.map(() => ''));
      const a = ranges[0].anchor;
      const h = ranges[0].head;
      finalHead = a.line < h.line || (a.line === h.line && a.ch < h.ch) ? a : h;
    }
    // A motion that took nothing (d`a on the mark itself) leaves the register alone.
    if (text || args.linewise) V.getRegisterController().pushText(args.registerName, 'delete', text, args.linewise, vim.visualBlock);
    const line = Math.min(Math.max(finalHead.line, cm.firstLine()), cm.lastLine());
    const len: number = cm.getLine(line).length;
    return new Pos(line, Math.max(0, Math.min(finalHead.ch, len - 1)));
  });

  /** The command being run ends in a text object (iw, ap). */
  let textObject = false;
  /** The tag a key works on, once it is known. */
  let tagInUse: TagPair | null = null;

  for (const quote of ['"', "'", '`']) {
    for (const kind of ['i', 'a']) {
      const name = `quote ${kind}${quote}`;
      V.defineMotion(name, (cm: any, head: any) => {
        const span = quoteObject(cm.getLine(head.line), head.ch, quote, kind === 'a');
        if (!span) return null;
        const { vim } = cm.state;
        if (!vim.visualMode) return [new Pos(head.line, span[0]), new Pos(head.line, span[1])];
        // A selection includes its last letter. One that was only just started begins with the string.
        const { anchor } = vim.sel;
        const fresh = anchor.line === head.line && anchor.ch === head.ch;
        const start = fresh || anchor.line > head.line ? span[0] : Math.min(anchor.ch, span[0]);
        return [new Pos(fresh ? head.line : Math.min(anchor.line, head.line), start), new Pos(head.line, Math.max(span[0], span[1] - 1))];
      });
      V.mapCommand(kind + quote, 'motion', name, {});
    }
  }

  // codemirror-vim files Ctrl-r 0 as a change of its own, and `.` then forgot the command it was typed in.
  V.mapCommand('<C-r><register>', 'action', 'insertRegister', {}, { context: 'insert' });
  // A macro types the text again that it was recorded with. After Ctrl-r it has to paste what the register
  // holds by then, as in Vim. `.` types the same text again, also in Vim.
  let macroTypes = false;
  let pasted: { name: string; text: string; after: number } | null = null;
  const readRegister = (name: string) => String(V.getRegisterController().getRegister(name) ?? '');
  V.defineAction('insertRegister', (cm: any, args: any) => {
    const name = args.selectedCharacter;
    const text = readRegister(name);
    if (!text) return;
    const macro = V.getVimGlobalState_().macroModeState;
    if (macro.isRecording && !macro.isPlaying) pasted = { name, text, after: macro.lastInsertModeChanges.changes.length };
    cm.replaceSelection(text);
  });
  /** codemirror-vim writes the pasted text down after the key was handled: turn it into a paste at the next command key (Esc at the latest). */
  const recordPaste = () => {
    if (!pasted) return;
    const { name, after } = pasted;
    let { text } = pasted;
    pasted = null;
    const { changes } = V.getVimGlobalState_().macroModeState.lastInsertModeChanges;
    // One change: the text, or the text and how much of it lies past the cursor. Letters typed since come after it.
    if (changes[after] !== text && changes[after]?.[0] !== text) return;
    changes[after] = {
      get 0() {
        if (macroTypes) text = readRegister(name);
        return text;
      },
      // Nothing lies past the cursor. It must not be a plain 0: that would type over the letters that follow.
      1: '0',
      toString: () => text,
    };
  };
  const tagAt = (cm: any, head: { line: number; ch: number }) =>
    tagAround(cm.getValue(), cm.indexFromPos(new Pos(head.line, tagOffset(cm.getLine(head.line), head.ch))));
  (CodeMirror as any).findMatchingTag = (cm: any, head: { line: number; ch: number }) => {
    const tag = tagInUse ?? tagAt(cm, head);
    const span = ([from, to]: [number, number]) => ({ from: cm.posFromIndex(from), to: cm.posFromIndex(to) });
    return tag && { open: span(tag.open), close: span(tag.close) };
  };
  (CodeMirror as any).findEnclosingTag = () => null;

  // > and < leave empty lines alone, and on a Visual block they shift by one step at its left edge.
  V.defineOperator('indent', (cm: any, args: any, ranges: any[]) => {
    const vim = cm.state.vim;
    const step = ' '.repeat((vim.visualMode ? args.repeat || 1 : 1) * SHIFT_WIDTH);
    const block: boolean = vim.visualBlock;
    const first: number = Math.min(ranges[0].anchor.line, ranges[0].head.line);
    const to = ranges.at(-1);
    const last = Math.max(to.anchor.line, to.head.line) - (args.linewise && !block ? 1 : 0);
    const column = block ? Math.min(ranges[0].anchor.ch, ranges[0].head.ch, vim.sel.anchor.ch, vim.sel.head.ch) : 0;
    for (let i = first; i <= last; i++) {
      const line: string = cm.getLine(i);
      if (line.length <= column) continue;
      if (args.indentRight) cm.replaceRange(step, new Pos(i, column));
      else {
        const spaces = Math.min(step.length, /^ */.exec(line.slice(column))![0].length);
        if (spaces > 0) cm.replaceRange('', new Pos(i, column), new Pos(i, column + spaces));
      }
    }
    return new Pos(first, block ? column : Math.max(0, (cm.getLine(first) as string).search(/\S/)));
  });

  // = gives each line the indent its braces ask for (codemirror-vim needs a language package for that).
  V.defineOperator('indentAuto', (cm: any, args: any, ranges: any[]) => {
    const ends = [ranges[0].anchor, ranges.at(-1).head].map((p: any) => p.line).sort((a, b) => a - b);
    const first: number = ends[0]!;
    const last: number = Math.max(first, ends[1]! - (args.linewise ? 1 : 0));
    const lines: string[] = viewOf(cm).state.doc.toJSON();
    straighten(lines, first, last).forEach((text, i) => {
      const old = lines[first + i]!;
      if (text !== old) cm.replaceRange(/^ */.exec(text)![0], new Pos(first + i, 0), new Pos(first + i, old.search(/\S|$/)));
    });
    return new Pos(first, Math.max(0, (cm.getLine(first) as string).search(/\S/)));
  });

  // gv keeps the columns and follows the lines, as Vim's '< and '> marks do. codemirror-vim lost the selection
  // once its text was replaced (:sort), and moved it with changes inside a line.
  V.defineAction('selectAgain', function (this: any, cm: any, args: any, vim: any) {
    const old = vim.lastSelection;
    if (!old) return;
    const place = (mark: any, was: { line: number; ch: number }) => {
      const line = Math.min(mark.find()?.line ?? was.line, cm.lastLine());
      const length = cm.getLine(line).length;
      const at = new Pos(line, Math.min(was.ch, old.visualLine ? length : Math.max(0, length - 1)));
      return { find: () => at };
    };
    vim.lastSelection = { ...old, anchorMark: place(old.anchorMark, old.anchor), headMark: place(old.headMark, old.head) };
    this.reselectLastSelection(cm, args, vim);
  });
  V.mapCommand('gv', 'action', 'selectAgain', {});
  // gU, gu and g~ end at the start of what they changed. For whole lines that is the higher of the two ends of the
  // motion, and gUU goes back to the first letter but never forward to it. codemirror-vim stayed put for gUgg.
  V.defineOperator('changeCase', (cm: any, args: any, ranges: any[], oldAnchor: any, newHead: any) => {
    const swap = (c: string) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase());
    const change = (text: string) => (args.toLower === true ? text.toLowerCase() : args.toLower === false ? text.toUpperCase() : [...text].map(swap).join(''));
    cm.replaceSelections(cm.getSelections().map(change));
    if (args.shouldMoveCursor) return newHead;
    const { anchor, head } = ranges[0];
    const start = head.line < anchor.line || (head.line === anchor.line && head.ch < anchor.ch) ? head : anchor;
    if (cm.state.vim.visualMode) return args.linewise ? oldAnchor : start;
    if (!args.linewise) return start;
    if (textObject) return new Pos(start.line, 0);
    if (newHead.line !== oldAnchor.line) return newHead.line < oldAnchor.line ? newHead : oldAnchor;
    return new Pos(oldAnchor.line, Math.min(oldAnchor.ch, (cm.getLine(oldAnchor.line) as string).search(/\S|$/)));
  });
  // codemirror-vim did not count g~ as a change, so . repeated the one before it.
  V.mapCommand('g~', 'operator', 'changeCase', {}, { isEdit: true });

  // P leaves the cursor on the last pasted letter; codemirror-vim put it one further.
  V.defineAction('paste', function (this: any, cm: any, args: any, vim: any) {
    const register = V.getRegisterController().getRegister(args.registerName);
    const text: string = register.toString();
    const visual: boolean = vim.visualMode;
    const { linewise, blockwise } = register;
    // Over whole lines, or with whole lines, the cursor goes to the first pasted line. codemirror-vim left it at the end.
    const top: number = visual ? Math.min(vim.sel.anchor.line, vim.sel.head.line) : 0;
    const landing = visual && !vim.visualBlock && (vim.visualLine || linewise) ? top + (vim.visualLine ? 0 : 1) : null;
    this.continuePaste(cm, args, vim, text, register);
    if (landing !== null && text) cm.setCursor(new Pos(landing, Math.max(0, (cm.getLine(landing) as string).search(/\S/))));
    // P over a selection keeps what was yanked, so it can be pasted again; p swaps the two.
    if (visual && !args.after && !args.registerName && text) register.setText(text, linewise, blockwise);
    if (visual || args.after || !text || register.linewise || register.blockwise || text.includes('\n')) return;
    const at = cm.getCursor();
    cm.setCursor(new Pos(at.line, at.ch - 1));
  });

  // Joining: no space next to an empty line or before a ), nothing on the last line, and one selected line
  // joins the next (do_join in Vim's ops.c). gJ keeps the spaces.
  V.defineAction('joinLines', (cm: any, args: any, vim: any) => {
    const visual: boolean = vim.visualMode;
    const lines = visual ? [vim.sel.anchor.line, vim.sel.head.line].sort((a, b) => a - b) : [cm.getCursor().line];
    const first: number = lines[0]!;
    const wanted = visual ? Math.max(1, lines[1]! - first) : Math.max(1, args.repeat - 1);
    const count = Math.min(wanted, cm.lastLine() - first);
    if (visual) V.exitVisualMode(cm, false);
    if (count < 1) {
      if (visual) cm.setCursor(vim.sel.head);
      return;
    }
    let text: string = cm.getLine(first);
    let at = text.length;
    for (let i = first + 1; i <= first + count; i++) {
      const next: string = args.keepSpaces ? cm.getLine(i) : cm.getLine(i).trimStart();
      at = text.length;
      text += (!args.keepSpaces && text !== '' && next !== '' && !/^\)/.test(next) && !/\s$/.test(text) ? ' ' : '') + next;
    }
    const start = cm.getLine(first).length;
    cm.replaceRange(text.slice(start), new Pos(first, start), new Pos(first + count, cm.getLine(first + count).length));
    cm.setCursor(new Pos(first, Math.max(0, Math.min(at, text.length - 1))));
  });

  // o and O take the indent of the line the cursor is on (Vim's 'autoindent'). codemirror-vim gave O the indent
  // of the line above.
  V.defineAction('newLineAndEnterInsertMode', function (this: any, cm: any, args: any, vim: any) {
    vim.insertMode = true;
    const { line } = cm.getCursor();
    const text: string = cm.getLine(line);
    const indent = /^\s*/.exec(text)![0];
    if (args.after) cm.replaceRange('\n' + indent, new Pos(line, text.length));
    else cm.replaceRange(indent + '\n', new Pos(line, 0));
    const opened = args.after ? line + 1 : line;
    cm.setCursor(new Pos(opened, indent.length));
    this.enterInsertMode(cm, { repeat: args.repeat }, vim);
    if (!indent) return;
    // With nothing typed, Esc takes the indent away again.
    const { doc } = viewOf(cm).state;
    const onMode = (e: { mode: string }) => {
      if (e.mode !== 'normal') return;
      cm.off('vim-mode-change', onMode);
      if (viewOf(cm).state.doc.eq(doc)) cm.replaceRange('', new Pos(opened, 0), new Pos(opened, indent.length));
    };
    cm.on('vim-mode-change', onMode);
  });

  const commands = (CodeMirror as any).commands;
  // Each step back or forward is a jump in Vim: Ctrl-o returns to where `u` was pressed.
  const stepping = (step: 'undo' | 'redo') => (cm: any) => {
    const view = viewOf(cm);
    const list = jumpsOf(cm);
    const { doc } = view.state;
    leaveMark(cm, cm.getCursor());
    hooks.get(view)?.[step]();
    if (view.state.doc === doc) jumpLists.set(view, list);
  };
  commands.undo = stepping('undo');
  commands.redo = stepping('redo');

  const proto = (CodeMirror as any).prototype;
  // After p over a selection made backwards at the end of the text, codemirror-vim asks for a place past the end.
  const posFromIndex = proto.posFromIndex;
  proto.posFromIndex = function (this: any, offset: number) {
    return posFromIndex.call(this, Math.min(offset, viewOf(this).state.doc.length));
  };
  const getSearchCursor = proto.getSearchCursor;
  proto.getSearchCursor = function (this: any, query: RegExp, pos: unknown) {
    const source = dropNeedlessEscapes(query.source);
    return getSearchCursor.call(this, source === query.source ? query : new RegExp(source, query.flags), pos);
  };

  // * and # first put the cursor on the start of the word, as a move of its own. Mark it, so that
  // a target there does not count as reached.
  const handleKey = V.handleKey;
  // What the register held before the recording that is running began.
  let recordedBefore: { keyBuffer: string[]; insertModeChanges: unknown[]; searchQueries: string[] } | null = null;
  // Which way `n` went before a / or ? prompt opened (the prompt changes it at once).
  let wasReversed = false;
  // The `:` command a macro is typing while it plays: its text so far, and what runs it.
  let macroEx: { text: string; run: (text: string) => void } | null = null;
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
    if (macroEx && origin === 'macro') {
      const ex = macroEx;
      if (key === '<CR>' || key === '<Esc>') macroEx = null;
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
        tagInUse = tag;
        try {
          return handleKey.call(this, cm, key, origin);
        } finally {
          tagInUse = null;
        }
      }
    }
    const waiting = (cm.state.vim?.inputState?.keyBuffer ?? []).at(-1);
    const register = (name: string) => V.getRegisterController().getRegister(name);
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
      try {
        return handleKey.call(this, cm, 'R', origin);
      } finally {
        delete cm.setSelection;
      }
    }
    if (key === '/' || key === '?') wasReversed = !!V.getVimGlobalState_().isReversed;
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
    handling++;
    macroTypes = false;
    recordPaste();
    const from = cm.getCursor();
    const docBefore = viewOf(cm).state.doc;
    const jumps = jumpsOf(cm);
    motionBefore = cm.state.vim?.lastMotion;
    if (handling === 1 || origin === 'macro') textObject = /^[ia]$/.test((cm.state.vim?.inputState?.keyBuffer ?? []).join(''));
    const newCommand = !/\D/.test((cm.state.vim?.inputState?.keyBuffer ?? []).join(''));
    // A macro that keeps calling itself ends here, before the browser runs out of stack.
    if (handling > MAX_MACRO_DEPTH) macroFailed = true;
    const before = origin === 'macro' ? { doc: viewOf(cm).state.doc, at: cm.getCursor(), visual: !!cm.state.vim?.visualMode } : null;
    const global = V.getVimGlobalState_().macroModeState;
    const edit = { input: cm.state.vim?.lastEditInputState, action: cm.state.vim?.lastEditActionCommand, typed: { ...global.lastInsertModeChanges } };
    try {
      // v, qa and ma do not move: j and k still go back to the column they came from.
      const keepsColumn = /^([vV]|<C-v>|q.?|[m@].)$/.test((cm.state.vim?.inputState?.keyBuffer ?? []).join('') + key);
      const start = cm.state.vim && keepsColumn ? { motion: cm.state.vim.lastMotion, at: cm.getCursor(), doc: viewOf(cm).state.doc, visual: cm.state.vim.visualMode } : null;
      const wasVisual = !!cm.state.vim?.visualMode && cm.state.vim.inputState.keyBuffer.length === 0;
      const handled = patchedKey.call(this, cm, key, origin);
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
      handling--;
      // Right after a key of a macro that opened Insert mode, codemirror-vim types the recorded text.
      macroTypes = origin === 'macro';
    }
  };

  // `.` and counts repeat a Backspace typed in Insert mode through this; as one letter each.
  (CodeMirror as any).keys.Backspace = (cm: any) => deleteBefore(viewOf(cm));

  // While you type a search, codemirror-vim already keeps the half-typed text as the last search.
  // In Vim a prompt that is given up (Esc, or Backspace when it is empty) changes nothing for `n`,
  // and an empty or broken pattern leaves the last one in place.
  // Patterns are read the way Vim reads them (src/core/vimPattern.ts).
  const asking = (cm: any): boolean => !!cm.state.dialog?.textContent.startsWith(ASK_LABEL);
  /** Does the running :s replace every match of a line (the g flag)? */
  let eachMatch = false;
  /** `:` on a selection ends it, with the cursor where the selection starts. */
  const endSelection = (cm: any) => {
    const { vim } = cm.state;
    const { anchor, head } = vim.sel;
    const down = anchor.line < head.line || (anchor.line === head.line && anchor.ch <= head.ch);
    const to = down ? new Pos(anchor.line, vim.visualLine ? 0 : anchor.ch) : new Pos(head.line, head.ch);
    // As Vim's own operation, or the moved cursor would count as a mouse selection and gv would forget the lines.
    cm.operation(() => {
      cm.curOp.isVimOp = true;
      V.exitVisualMode(cm);
      cm.setCursor(to);
    });
  };
  /** Vim ends :s, :sort, :d and :g on the first letter of a line: the last one changed, or the first one sorted. */
  const settle = (cm: any, name: string, from: number, text: string, before: string) => {
    if (name === ':g' || name === ':v') {
      const [, not, pattern, command] = /^\s*\w+(!?)\/((?:\\.|[^\\/])*)\/(d|s)\b/.exec(text) ?? [];
      if (!command) return;
      // On the last line it was run on, or the one after when that is deleted. codemirror-vim stayed where it was typed.
      const query = new RegExp(jsPattern(pattern!), /[A-Z]/.test(pattern!) ? '' : 'i');
      const inverted = name === ':v' || not === '!';
      const lines = before.split('\n').flatMap((l, i) => (query.test(l) !== inverted ? [i] : []));
      const line = Math.min(lines.at(-1)! - (command === 'd' ? lines.length - 1 : 0), cm.lastLine());
      cm.setCursor(line, Math.max(0, (cm.getLine(line) as string).search(/\S/)));
      return;
    }
    const sorted = name.endsWith('sort');
    if (!sorted && !/(^:%?|>)(s|d)$/.test(name)) return;
    const line = sorted ? (name.includes('<') ? from : 0) : cm.getCursor().line;
    cm.setCursor(line, Math.max(0, (cm.getLine(line) as string).search(/\S/)));
  };
  // "Found 11 matches" in red covered a line after every :s. A missing word is said the way Vim says it:
  // codemirror-vim shows its regular expression and an option the game does not have.
  const notify = proto.openNotification;
  proto.openNotification = function (this: any, message: HTMLElement, options: unknown) {
    const text = message.textContent ?? '';
    if (text.startsWith('Found ')) return () => {};
    const missing = /^No match(?:es|) (?:for|found) \/(.*)\/[a-z]*(?: \(set nopcre.*\))?$/.exec(text);
    if (missing) message.textContent = `E486: Pattern not found: ${missing[1]}`;
    return notify.call(this, message, options);
  };
  const dialog = proto.openDialog;
  const openDialog = function (this: any, template: HTMLElement, callback: any, options: any) {
    // Clicking elsewhere used to close the prompt without a key, so the keys no longer told the whole story.
    // What may be typed into it is decided in VimEditor.tsx.
    return dialog.call(this, template, callback, { ...options, closeOnBlur: false });
  };
  proto.openDialog = function (this: any, template: HTMLElement, callback: any, options: any) {
    const label = template.textContent ?? '';
    if (label.startsWith(':')) {
      const macro = V.getVimGlobalState_().macroModeState;
      const run = (text: string) => {
        const selected = this.state.vim.visualMode ? this.state.vim.sel : null;
        if (selected) endSelection(this);
        eachMatch = /\/[a-z]*g[a-z]*\s*$/.test(text);
        const { line } = this.getCursor();
        // One selected line is sorted already. codemirror-vim took the first line on its own for the whole file.
        if (selected && selected.anchor.line === selected.head.line && /sort\b/.test(text)) return;
        const before = this.getValue();
        const { vim } = this.state;
        const { lastSelection } = vim;
        try {
          callback?.(jsExCommand(text));
        } catch {
          // Already shown under the editor: a broken pattern, or :s// with no pattern before it.
        }
        // The command ends Visual mode once more, and gv then forgot what was selected.
        vim.lastSelection = lastSelection;
        const name = exName(text);
        if (!asking(this) && (this.getValue() !== before || name.endsWith('sort'))) settle(this, name, line, text, before);
      };
      if (macro.isPlaying) {
        macroEx = { text: '', run };
        return () => {};
      }
      // Esc ends the selection too, as in Vim.
      const giveUp = (e: KeyboardEvent, value: string) => {
        if ((e.key === 'Escape' || (e.key === 'Backspace' && value === '')) && this.state.vim.visualMode) endSelection(this);
      };
      const typed = (e: KeyboardEvent, value: string, close: unknown) => {
        const handled = options.onKeyDown?.(e, value, close);
        giveUp(e, value);
        return handled;
      };
      if (!macro.isRecording) return openDialog.call(this, template, run, { ...options, onKeyDown: typed });
      // codemirror-vim records only the `:`, so playing the macro stopped at an empty prompt.
      // Record what was typed too, as Vim does.
      const onKeyDown = (e: KeyboardEvent, value: string, close: unknown) => {
        const handled = typed(e, value, close);
        if (e.key === 'Escape' || (e.key === 'Backspace' && value === '')) registerText(macro, '<Esc>');
        else if (e.key === 'Enter') registerText(macro, value + '<CR>');
        return handled;
      };
      return openDialog.call(this, template, run, { ...options, onKeyDown });
    }
    if (label.startsWith(ASK_LABEL)) {
      // Show the new text as it was typed, not as codemirror-vim writes it.
      const shown = template.querySelector('strong');
      if (shown) shown.textContent = typedReplacement(shown.textContent ?? '');
      // The answer changes the text, so it counts as a key that Vim handles.
      const onKeyDown = (e: KeyboardEvent, value: string, close: unknown) => {
        handling++;
        try {
          const { line } = this.getCursor();
          options.onKeyDown(e, value, close);
          // Without the g flag only the first match of a line counts. codemirror-vim went on to the next one after n.
          while (e.key === 'n' && !eachMatch && asking(this) && this.getCursor().line === line) options.onKeyDown(e, value, close);
          // After the last replacement the cursor goes to the start of its line. After n, q or Esc it stays on the match.
          if (!asking(this) && e.key === 'a') settle(this, ':s', line, '', '');
          if (!asking(this) && (e.key === 'y' || e.key === 'l')) this.setCursor(this.getCursor().line, 0);
          return true;
        } finally {
          handling--;
        }
      };
      return openDialog.call(this, template, callback, { ...options, onKeyDown });
    }
    if (!/^[/?]/.test(label)) return openDialog.call(this, template, callback, options);
    // The label "(JavaScript regexp: set pcre)" switches the pattern language when clicked.
    template.children[1]?.remove();
    const search = V.getVimGlobalState_();
    const before = search.query;
    const reversed = wasReversed;
    const onKeyDown = (e: KeyboardEvent, value: string, close: unknown) => {
      const handled = options.onKeyDown?.(e, value, close);
      const givenUp = e.key === 'Escape' || (e.key === 'Backspace' && value === '');
      if (givenUp) search.isReversed = reversed;
      if (givenUp || e.key === 'Enter') search.query = before;
      return handled;
    };
    const onKeyUp = (e: KeyboardEvent, value: string, close: unknown) => options.onKeyUp?.(e, jsPattern(value), close);
    const from = this.getCursor();
    const runSearch = (text: string) => {
      const jumps = jumpsOf(this);
      // d/word and c/word change the text here, so it counts as a key that Vim handles.
      handling++;
      try {
        callback?.(jsPattern(text));
      } finally {
        handling--;
      }
      searchedInPlace(this, from, jumps);
    };
    return openDialog.call(this, template, runSearch, { ...options, onKeyDown, onKeyUp });
  };

  V.defineEx('wq', 'wq', (cm: any) => hooks.get(viewOf(cm))?.wq());
}

/**
 * Outside a character class, a backslash before a plain symbol goes: `\-` becomes `-`, `\<` becomes `<`.
 * A lone `]` gets one. It is the same match, and valid with the `u` flag, which rejects the other forms.
 */
export function dropNeedlessEscapes(source: string): string {
  let out = '';
  let inClass = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (c === '\\') {
      const next = source[i + 1] ?? '';
      out += !inClass && /[^\w\s^$\\.*+?()[\]{}|/]/.test(next) ? next : c + next;
      i++;
    } else if (c === ']' && !inClass) {
      // A lone ] is itself, but the `u` flag wants it escaped.
      out += '\\]';
    } else {
      if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      out += c;
    }
  }
  return out;
}

/**
 * The first and last line of ip or ap, the way Vim finds them (current_par in textobject.c), or null when there are
 * not enough paragraphs. ap on the last one takes the empty lines before it: there are none after it.
 */
function paragraphLines(text: readonly string[], at: number, count: number, around: boolean): [number, number] | null {
  const blank = (i: number) => text[i]!.trim() === '';
  const onBlank = blank(at);
  let start = at;
  while (start > 0 && blank(start - 1) === onBlank) start--;
  let end = start;
  while (end < text.length && blank(end)) end++;
  end--;
  const skip = (white: boolean) => {
    while (end + 1 < text.length && blank(end + 1) === white) end++;
  };
  for (let left = !around && onBlank ? count - 1 : count; left > 0; left--) {
    if (end >= text.length - 1) return null;
    const white = blank(end + 1);
    if (around || !white) skip(false);
    if (around && onBlank && left === 1) break;
    if (around || white) skip(true);
  }
  if (around && !onBlank && !blank(end)) while (start > 0 && blank(start - 1)) start--;
  return [start, end];
}

function paragraphMotion(cm: any, head: any, motionArgs: any, Pos: new (l: number, c: number) => unknown) {
  const dir = motionArgs.forward ? 1 : -1;
  let repeat = motionArgs.repeat;
  const max = cm.lastLine();
  const isEmpty = (i: number) => !cm.getLine(i);
  const isBoundary = (i: number) => !isEmpty(i) && isEmpty(i + dir);
  let i = head.line;
  while (i >= cm.firstLine() && i <= max && repeat > 0) {
    if (isBoundary(i)) repeat--;
    i += dir;
  }
  if (dir > 0 && i > max) return new Pos(max, cm.getLine(max).length);
  return new Pos(Math.max(i, cm.firstLine()), 0);
}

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

/** Add keys to the macro being recorded. */
function registerText(macro: any, text: string): void {
  (Vim as any).getRegisterController().getRegister(macro.latestRegister).pushText(text);
}

/** Clear Vim's global state (registers, last f/t search...) so levels never leak into each other. */
export function resetVimGlobals(clipboard = ''): void {
  const V = Vim as any;
  V.resetVimGlobalState_();
  // The + register is the game's own clipboard. codemirror-vim would write to the real one.
  const registers = V.getRegisterController();
  const pushText = registers.pushText;
  registers.pushText = function (name: string, operator: string, text: string, linewise: boolean, blockwise: boolean) {
    if (name !== '+') return pushText.call(this, name, operator, text, linewise, blockwise);
    const lines = linewise && !text.endsWith('\n') ? text + '\n' : text;
    for (const register of [this.getRegister('+'), this.unnamedRegister]) register.setText(lines, linewise, blockwise);
  };
  registers.getRegister('+').setText(clipboard, clipboard.endsWith('\n'));
  // codemirror-vim tells its jump list about every search; the other jumps report themselves.
  Object.assign(V.getVimGlobalState_().jumpList, { add: (cm: any, from: { line: number; ch: number }) => leaveMark(cm, from), find: () => undefined });
}

/** Run something that resets Vim's global state, such as a hidden editor, and give the open editor its state back. */
export function keepingVimGlobals<T>(run: () => T): T {
  const V = Vim as any;
  const kept = { ...V.getVimGlobalState_() };
  try {
    return run();
  } finally {
    const now = V.getVimGlobalState_();
    for (const name of Object.keys(now)) if (!(name in kept)) delete now[name];
    Object.assign(now, kept);
  }
}

export const clipboardText = (): string => (Vim as any).getRegisterController().getRegister('+').toString();
