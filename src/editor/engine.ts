import { Compartment, EditorSelection, EditorState, Prec, type Extension } from '@codemirror/state';
import { EditorView, drawSelection, keymap, type ViewUpdate } from '@codemirror/view';
import { Vim, getCM, vim } from '@replit/codemirror-vim';
import type { Before, EditHistory, Key, Level, Pos } from '../core/types';
import type { Frame } from '../core/motions';
import type { Needs } from '../core/keyAdvice';
import { ASK_LABEL, clipboardText, deleteBefore, hasChanged, hasJumped, hasTyped, moveJumps, noteChange, noteTyped, noteTyping, patchVim, registerHooks, resetVimGlobals, runningEx, textObjectRuns, vimHandling } from './vimSetup';

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface EngineSetup {
  text: readonly string[];
  start: Pos;
  /** Edit levels allow changes; move levels are read-only. */
  editable: boolean;
  /** Text to put in the undo history before the level starts. */
  undoFrom?: readonly string[];
  /** Changes already made or undone when the level starts. */
  history?: EditHistory;
  /** What the game's clipboard holds at the start, in levels that use it. */
  clipboard?: string;
  /** Keys already pressed before the level starts, and the text they were pressed in. */
  before?: Before;
  extensions?: Extension[];
}

interface Step {
  /** The text to go back (or forward) to. */
  doc: string;
  /** Where the cursor was before the change; none for changes made before the level starts. */
  cursor: Pos | null;
}

/**
 * The game's undo and redo: one step per Normal-mode command (including the Insert-mode
 * text it leads to), like Vim. A snapshot is taken before each Normal-mode key;
 * the first change after it pushes the snapshot. A new change empties the redo list.
 */
class UndoSteps {
  private undos: Step[];
  /** The next step to redo is last. */
  private redos: Step[];
  private candidate: Step | null = null;
  private applying = false;

  constructor(undos: Step[], redos: Step[]) {
    this.undos = undos;
    this.redos = redos;
  }

  beforeNormalKey(view: EditorView): void {
    const { state } = view;
    // On a selection, Vim works from its start.
    const { main, ranges } = state.selection;
    const head = ranges.length > 1 || !main.empty ? Math.min(...ranges.map((x) => x.from)) : main.head;
    const line = state.doc.lineAt(head);
    this.candidate = { doc: state.doc.toString(), cursor: { line: line.number - 1, ch: head - line.from } };
  }

  /** Returns whether this is the first change of a command. */
  onChange(u: ViewUpdate, typing: boolean, changeLines: boolean): boolean {
    if (this.applying) return false;
    this.redos = [];
    if (this.candidate) {
      this.candidate.cursor = cursorBeforeChange(u, this.candidate.cursor!, typing, changeLines && !typing);
      this.undos.push(this.candidate);
      this.candidate = null;
      return true;
    }
    return false;
  }

  undo(view: EditorView): void {
    this.step(view, this.undos, this.redos);
  }

  canRedo(): boolean {
    return this.redos.length > 0;
  }

  redo(view: EditorView): void {
    this.step(view, this.redos, this.undos);
  }

  private step(view: EditorView, from: Step[], to: Step[]): void {
    const step = from.pop();
    this.candidate = null;
    if (!step) return;
    const cur = view.state.doc.toString();
    to.push({ doc: cur, cursor: step.cursor });
    const { start, endA, endB } = changedRange(cur, step.doc);
    const lines = step.doc.split('\n');
    this.applying = true;
    dispatchInternal(view, {
      changes: { from: start, to: endA, insert: step.doc.slice(start, endB) },
      selection: { anchor: offsetOf(lines, cursorAfterStep(cur.split('\n'), lines, step.cursor)) },
      scrollIntoView: true,
    });
    this.applying = false;
  }
}

/**
 * The cursor position Vim saves with a change. Commands first move to the start of what they
 * change (db, ciw, A, dk), so undo comes back there and not to where the key was pressed.
 */
function cursorBeforeChange(u: ViewUpdate, pressedAt: Pos, typing: boolean, changeLines: boolean): Pos {
  const doc = u.startState.doc;
  let from = -1;
  let to = -1;
  u.changes.iterChanges((a, b) => {
    from = from < 0 ? a : Math.min(from, a);
    to = Math.max(to, b);
  });
  if (from < 0) return pressedAt;
  const line = doc.lineAt(from);
  const at = { line: line.number - 1, ch: from - line.from };
  const removed = doc.lines - u.state.doc.lines;
  if (runningEx() === 's') return { line: at.line, ch: 0 };
  if (runningEx() === 'd') {
    // The last lines go together with the line break before them.
    const first = to === doc.length && from > 0 && from === line.to ? at.line + 1 : at.line;
    return { line: first, ch: Math.max(0, doc.line(first + 1).text.search(/\S/)) };
  }
  // cj empties the first line and deletes the others, which leaves the cursor on the second one.
  if (changeLines && (removed > 0 || textObjectRuns())) return { line: at.line + (removed > 0 ? 1 : 0), ch: textObjectRuns() ? 0 : pressedAt.ch };
  // Ctrl-u or Backspace as the first key in Insert mode: back to where they were pressed.
  if (typing && removed === 0 && u.state.doc.length === doc.length - (to - from)) return { line: at.line, ch: to - line.from };
  // A moves to the line end to type. Otherwise a change after the cursor (p, J, dj) leaves it in place.
  if (at.line > pressedAt.line || (at.line === pressedAt.line && at.ch >= pressedAt.ch)) return typing && removed === 0 ? at : pressedAt;
  // Opening a line above, or deleting lines up to the end of the text, only touches the line before.
  if (removed < 0) return pressedAt;
  if (removed > 0 && at.ch === line.length && to === doc.length) {
    // dd and dG on the last line start at its first letter, as dd does anywhere.
    return removed === 1 && pressedAt.line === doc.lines - 1 ? { line: pressedAt.line, ch: Math.max(0, doc.line(doc.lines).text.search(/\S/)) } : pressedAt;
  }
  // Ctrl-a and Ctrl-x change a number the cursor is in or before, and come back to where they were pressed.
  const inserted: string[] = [];
  u.changes.iterChanges((_a, _b, _c, _d, text) => inserted.push(text.toString()));
  if (to > from && /^-?\d/.test(doc.sliceString(from, to)) && /^-?[\da-fx]+$/i.test(inserted.join(''))) return pressedAt;
  if (at.ch > 0) return at;
  const indent = Math.max(0, line.text.search(/\S/));
  if (at.line < pressedAt.line) return { line: at.line, ch: pressedAt.ch };
  return removed > 1 ? pressedAt : { line: at.line, ch: indent };
}

/** The part that differs between two lists or strings, as [start, endA) and [start, endB). */
function changedRange(a: ArrayLike<unknown>, b: ArrayLike<unknown>): { start: number; endA: number; endB: number } {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  return { start, endA, endB };
}

/**
 * Where Vim puts the cursor after undo or redo (u_undoredo in undo.c): back where it was before
 * the change when that is in or right next to the changed lines, else the first changed line.
 */
function cursorAfterStep(before: readonly string[], after: readonly string[], saved: Pos | null): Pos {
  const { start, endA, endB } = changedRange(before, after);
  if (start === endA && start === endB) return saved ?? { line: 0, ch: 0 };
  // A new line next to equal ones (o above an empty line) could be any of them: the first one counts too.
  const [longer, size] = endA > start ? [before, endA - start] : [after, endB - start];
  let first = start;
  if (start === endA || start === endB) while (first > 0 && longer[first - 1] === longer[first - 1 + size]) first--;
  const at = saved && saved.line >= first - 1 && saved.line <= endB ? saved : { line: start, ch: -1 };
  const line = Math.min(at.line, after.length - 1);
  const text = after[line]!;
  const ch = at.ch >= 0 && line === at.line ? at.ch : Math.max(0, text.search(/\S/));
  return { line, ch: Math.max(0, Math.min(ch, text.length - 1)) };
}

/** Changes made by the engine itself (undo, recorder typing) skip the input guard. */
let internal = 0;
function internally(change: () => void): void {
  internal++;
  try {
    change();
  } finally {
    internal--;
  }
}
const dispatchInternal = (view: EditorView, spec: Parameters<EditorView['dispatch']>[0]) => internally(() => view.dispatch(spec));

export type EngineMode = 'normal' | 'insert' | 'prompt' | 'confirm' | 'visual' | 'visual line' | 'visual block';

export interface Engine {
  view: EditorView;
  mode(): EngineMode;
  /** True when Vim has no command in progress. */
  idle(): boolean;
  prompt(): { kind: ':' | '/'; text: string } | null;
  /** The register a macro is being recorded into, or null. */
  recording(): string | null;
  /** Something undone can be brought back. */
  canRedo(): boolean;
  /** What a command needs that has not happened yet, like the search before `gn`, or null. */
  missing(command: string): Needs | null;
  cursor(): Pos;
  lines(): string[];
  /** The clipboard, in levels that use it. */
  clipboard(): string | undefined;
  /** How many times :wq has run. */
  wqCount(): number;
  /** Call before a Normal-mode key reaches Vim (for undo steps). */
  beforeNormalKey(key: Key): void;
  /** Give Vim a Ctrl command directly, so the browser never acts on it. */
  pressCtrl(key: Key): void;
  /** Whether the page is no text field any more (an input method was on). */
  direct(): boolean;
  goDirect(): void;
  /** Type one key. */
  press(key: Key): void;
  onWq(fn: () => void): void;
  destroy(): void;
}

function offsetOf(text: readonly string[], p: Pos): number {
  let o = 0;
  for (let i = 0; i < p.line; i++) o += text[i]!.length + 1;
  return o + p.ch;
}

/**
 * Once an input method shows itself, the page stops being a text field: browsers then leave the input
 * method out. For as long as the page is open.
 */
let directKeys = false;

export function createEngine(parent: HTMLElement, setup: EngineSetup): Engine {
  patchVim();
  resetVimGlobals(setup.clipboard);
  const { text, start } = setup.before ?? setup;
  const startOffset = offsetOf(text, start);
  const editable = new Compartment();
  const undo = new UndoSteps(
    [
      ...(setup.undoFrom ? [{ doc: setup.undoFrom.join('\n'), cursor: setup.start }] : []),
      ...(setup.history?.undo ?? []).map((t) => ({ doc: t.join('\n'), cursor: null })),
    ],
    (setup.history?.redo ?? []).map((t) => ({ doc: t.join('\n'), cursor: null })).reverse(),
  );
  let wq = 0;
  let promptKind: ':' | '/' = ':';
  const wqListeners: (() => void)[] = [];
  let cmRef: any = null;
  /** The change being made is a c on whole lines (cj, cip). */
  const changesLines = () => {
    const input = cmRef?.state?.vim?.lastEditInputState;
    return input?.operator === 'change' && !!input.operatorArgs?.linewise;
  };

  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: text.join('\n'),
      selection: { anchor: startOffset },
      extensions: [
        vim({ status: false }),
        // Visual block mode is one selection per line.
        EditorState.allowMultipleSelections.of(true),
        // Visual mode needs a drawn selection: the browser's own one is hidden.
        drawSelection({ cursorBlinkRate: 0 }),
        // Backspace in Insert mode is the editor's job. Left to the browser, one on an empty last
        // line (o<BS>) made the next letter bring the line back.
        keymap.of([{ key: 'Backspace', run: (v) => !!cmRef?.state?.vim?.insertMode && deleteBefore(v) }]),
        setup.editable ? [] : EditorState.readOnly.of(true),
        editable.of(EditorView.editable.of(!directKeys)),
        // Only Vim and the game's own typing (feedKey) change the text. What the browser types by itself does not:
        // paste, drop, input methods, dictation.
        Prec.highest(EditorView.domEventHandlers({ paste: () => true, drop: () => true })),
        EditorState.transactionFilter.of((tr) => {
          // Nor does the browser move the cursor. Its own selection can arrive late: a block then shrank to one line.
          if (tr.isUserEvent('select')) return [];
          // Esc after 3ix writes the other two x outside a Vim operation, but while Vim handles the key.
          return !tr.docChanged || internal > 0 || !cmRef || cmRef.curOp || vimHandling() ? tr : [];
        }),
        EditorView.updateListener.of((u) => {
          if (!u.docChanged) return;
          moveJumps(u);
          const typing = !!cmRef?.state?.vim?.insertMode;
          noteChange(u, typing, undo.onChange(u, typing, changesLines()));
        }),
        EditorView.contentAttributes.of({
          tabindex: '0',
          'aria-label': 'Vim editor',
          spellcheck: 'false',
          autocorrect: 'off',
          autocapitalize: 'off',
          // Grammarly ignores spellcheck and lays its button over the text. It has changed the name it reads before.
          'data-gramm': 'false',
          'data-gramm_editor': 'false',
          'data-enable-grammarly': 'false',
        }),
        setup.extensions ?? [],
      ],
    }),
  });
  const cm = getCM(view) as any;
  cmRef = cm;
  registerHooks(view, {
    undo: () => undo.undo(view),
    redo: () => undo.redo(view),
    wq: () => {
      wq++;
      wqListeners.forEach((f) => f());
    },
  });

  const state = () => cm.state.vim;
  const pressPrompt = { kind: ':' as ':' | '/' | '?' };
  // After typing on every line of a Visual block (I or A), Vim goes back to the block's first corner.
  let blockStart: (Pos & { doc: string }) | null = null;
  let typed = false;
  cm.on('vim-mode-change', (e: { mode: string }) => {
    // `.` and macros leave Insert mode without an Esc of their own: the cursor has just stepped back from where typing ended.
    if (e.mode === 'normal' && typed) {
      const { line, ch } = cm.getCursor();
      noteTyped(view, { line, ch: Math.min(ch + 1, cm.getLine(line).length) });
    }
    typed = e.mode === 'insert';
    if (typed) noteTyping(view);
  });
  cm.on('vim-mode-change', (e: { mode: string }) => {
    if (e.mode !== 'normal' || !blockStart) return;
    // With nothing typed, Esc steps back as always.
    cm.setCursor(blockStart.line, view.state.doc.toString() === blockStart.doc ? Math.max(0, blockStart.ch - 1) : blockStart.ch);
    blockStart = null;
  });
  /** `:s` with the c flag is asking about a match. */
  const asking = () => (cm.state.dialog as HTMLElement | null)?.textContent?.startsWith(ASK_LABEL) ?? false;
  const dialogInput = (): HTMLInputElement | null => (cm.state.dialog as HTMLElement | null)?.querySelector('input') ?? null;

  /** Browsers only look again at whether this is a text field (and wants the input method) when it gets the focus. */
  const focusAgain = () => {
    const at = document.activeElement;
    if (!(at instanceof HTMLElement) || !view.dom.contains(at)) return;
    at.blur();
    at.focus({ preventScroll: true });
  };

  /** "recording @a" stays until q, as in Vim. In codemirror-vim a search, a `:` command or an error took it away for good. */
  const keepRecordingShown = (before: unknown) => {
    const macro = (Vim as any).getVimGlobalState_().macroModeState;
    const now = cm.state.dialog as HTMLElement | null;
    // An error is read first: the next key brings the line back.
    if (!macro.isRecording || (now && (now !== before || dialogInput() || asking() || now.textContent?.startsWith('recording')))) return;
    const label = document.createElement('span');
    label.className = 'cm-vim-message';
    label.textContent = `recording @${macro.latestRegister}`;
    macro.onRecordingDone = cm.openDialog(label, () => {}, { bottom: true });
  };

  const engine: Engine = {
    view,
    mode: () => {
      if (dialogInput()) return asking() ? 'confirm' : 'prompt';
      const v = state();
      if (v?.insertMode) return 'insert';
      if (v?.visualMode) return v.visualBlock ? 'visual block' : v.visualLine ? 'visual line' : 'visual';
      return 'normal';
    },
    idle: () => {
      const s = state()?.inputState;
      return !s || (!s.operator && !s.motion && s.keyBuffer.length === 0 && s.prefixRepeat.length === 0 && s.motionRepeat.length === 0);
    },
    prompt: () => {
      const input = dialogInput();
      if (!input) return null;
      const label = input.parentElement?.textContent ?? '';
      if (asking()) return { kind: ':', text: label.trim() };
      const l = label.trim();
      promptKind = l.startsWith('/') || l.startsWith('?') ? '/' : l.startsWith(':') ? ':' : promptKind;
      return { kind: promptKind, text: input.value };
    },
    recording: () => {
      const macro = (Vim as any).getVimGlobalState_().macroModeState;
      return macro.isRecording ? macro.latestRegister : null;
    },
    canRedo: () => undo.canRedo(),
    missing: (command) => {
      const global = (Vim as any).getVimGlobalState_();
      const vim = cm.state.vim;
      const empty = (register: string) => !global.registerController.getRegister(register).toString();
      if (command === '<C-o>') return hasJumped(view) ? null : 'jump';
      if (command === '<C-i>') return 'back';
      if (command === 'g;') return hasChanged(view) ? null : 'changed';
      if (command === 'gi') return hasTyped(view) ? null : 'typed';
      const [, before, last] = /(.?)(.)$/.exec(command) ?? [];
      if (!last || (before && /[fFtTr"]/.test(before))) return null;
      if (before === '@' && last === '@') return global.macroModeState.latestRegister ? null : 'played';
      if (before === '@') return last === ':' ? (empty(':') ? 'colon' : null) : /[a-z]/.test(last) && empty(last) ? 'macro' : null;
      if (before === "'") return /[a-z]/.test(last) && !vim.marks[last] ? 'mark' : null;
      if (before === 'g' && last === 'v') return vim.lastSelection ? null : 'selection';
      if (last === 'n' || last === 'N') return global.query ? null : 'search';
      if (last === ';' || last === ',') return global.lastCharacterSearch.selectedCharacter ? null : 'find';
      if (last === '.') return vim.lastEditInputState ? null : 'change';
      return last === 'p' || last === 'P' ? (empty('"') ? 'copy' : null) : null;
    },
    cursor: () => {
      // The match that `:s` asks about is selected; the cursor stands on its first letter. Any other
      // selection ends after its last letter, and the cursor stands on that letter.
      const v = state();
      const c = asking() ? cm.getCursor('start') : v?.visualMode ? v.sel.head : cm.getCursor();
      // $ on a block goes to the end of every line.
      return { line: c.line, ch: Math.min(c.ch, view.state.doc.line(c.line + 1).length) };
    },
    lines: () => view.state.doc.toString().split('\n'),
    clipboard: () => (setup.clipboard === undefined ? undefined : clipboardText()),
    wqCount: () => wq,
    beforeNormalKey: (key) => {
      const v = state();
      blockStart = null;
      if (v?.visualBlock && v.visualMode && (key === 'I' || key === 'A')) {
        const { anchor, head } = v.sel;
        blockStart = { line: Math.min(anchor.line, head.line), ch: Math.min(anchor.ch, head.ch, view.state.doc.line(head.line + 1).length), doc: view.state.doc.toString() };
      }
      undo.beforeNormalKey(view);
    },
    pressCtrl: (key) => {
      const shown = cm.state.dialog;
      handleVimKey(cm, key);
      keepRecordingShown(shown);
    },
    direct: () => directKeys,
    goDirect: () => {
      directKeys = true;
      const input = dialogInput();
      if (input) input.type = 'button';
      view.dispatch({ effects: editable.reconfigure(EditorView.editable.of(false)) });
      focusAgain();
    },
    press: (key) => {
      const shown = cm.state.dialog;
      feedKey(engine, key, pressPrompt);
      keepRecordingShown(shown);
      const input = directKeys ? dialogInput() : null;
      if (!input || input.type === 'button') return;
      // Not a text field any more, but it still shows its value. WebKit gives a read-only field to the input method.
      input.type = 'button';
      focusAgain();
    },
    onWq: (fn) => wqListeners.push(fn),
    destroy: () => {
      // A < typed just before could still start a <C-...> name for Vim: its timer must not look for this editor.
      const v = state();
      if (v) v.inputState.keyBuffer.length = 0;
      view.destroy();
    },
  };
  // What the player did before the level starts: really pressed, so u, `.`, g; and gi know about it.
  setup.before?.keys.forEach((k) => feedKey(engine, k, pressPrompt));
  return engine;
}

/** Hand a key to Vim the way its own key listener does (Visual block needs the multi-selection version). */
function handleVimKey(cm: any, key: Key): void {
  (Vim as any).multiSelectHandleKey(cm, key, 'user');
}

/** Feed one game key to an engine the way the live game would. Used by the recorder and the test harness. */
export function feedKey(engine: Engine, key: Key, promptState: { kind: ':' | '/' | '?' }): void {
  const view = engine.view;
  const cm = getCM(view) as any;
  const mode = engine.mode();
  if (mode === 'prompt' || mode === 'confirm') {
    const input = (cm.state.dialog as HTMLElement).querySelector('input')!;
    const fire = (name: string, code: number) => {
      const e = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
      Object.defineProperty(e, 'keyCode', { get: () => code });
      Object.defineProperty(e, 'which', { get: () => code });
      input.dispatchEvent(e);
    };
    if (mode === 'confirm') fire(key === '<Esc>' ? 'Escape' : key, key === '<Esc>' ? 27 : key.toUpperCase().charCodeAt(0));
    else if (key === '<CR>') fire('Enter', 13);
    else if (key === '<Esc>') fire('Escape', 27);
    else if (key === '<BS>') {
      if (input.value === '') fire('Escape', 27);
      else input.value = input.value.slice(0, -1);
    } else input.value += key === '<Space>' ? ' ' : key;
    void promptState;
    return;
  }
  if (mode === 'insert') {
    // Ctrl-u, Ctrl-r, and the register after it, are Vim's; the rest is typed.
    if (key === '<Esc>' || key === '<C-r>' || key === '<C-u>' || cm.state.vim.inputState.keyBuffer.length > 0) {
      handleVimKey(cm, key);
      return;
    }
    if (key === '<BS>') {
      // Vim notes a Backspace from its key event, to repeat it with `.`.
      internally(() => view.contentDOM.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true })));
      return;
    }
    const text = key === '<CR>' ? '\n' : key === '<Space>' ? ' ' : key;
    // After a Visual block I or A there is one cursor per line.
    dispatchInternal(view, {
      ...view.state.changeByRange((r) => ({ range: EditorSelection.cursor(r.head + text.length), changes: { from: r.head, insert: text } })),
      userEvent: 'input.type',
    });
    return;
  }
  engine.beforeNormalKey(key);
  handleVimKey(cm, key);
  if (key === ':' || key === '/' || key === '?') promptState.kind = key;
}

export function snapshot(engine: Engine, promptState: { kind: ':' | '/' | '?' }, wqBefore = engine.wqCount()): Frame {
  const mode = engine.mode();
  const prompt = mode === 'prompt' || mode === 'confirm' ? engine.prompt() : null;
  return {
    text: engine.lines(),
    cursor: engine.cursor(),
    mode,
    ...(prompt ? { prompt: (mode === 'prompt' ? promptState.kind : '') + prompt.text } : {}),
    ...(engine.clipboard() !== undefined ? { clipboard: engine.clipboard()! } : {}),
    ...(engine.wqCount() > wqBefore ? { wq: true } : {}),
  };
}

/** How a level's editor starts. */
export const setupOf = (level: Level): EngineSetup => ({
  text: level.text,
  start: level.start,
  editable: level.kind === 'edit',
  ...(level.kind === 'edit' && level.undoFrom ? { undoFrom: level.undoFrom } : {}),
  ...(level.kind === 'edit' && level.history ? { history: level.history } : {}),
  ...(level.kind === 'edit' && level.clipboard !== undefined ? { clipboard: level.clipboard } : {}),
  ...(level.kind === 'edit' && level.before ? { before: level.before } : {}),
});

/** Run keys through a hidden real editor and record a frame after each key. `each` can look at the editor then. */
export function recordFrames(setup: EngineSetup, keys: readonly Key[], each?: (engine: Engine) => void): Frame[] {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.dataset.replay = '';
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:600px;height:400px;overflow:hidden;';
  document.body.appendChild(host);
  const engine = createEngine(host, setup);
  const ps = { kind: ':' as ':' | '/' | '?' };
  const frames: Frame[] = [snapshot(engine, ps)];
  each?.(engine);
  try {
    for (const k of keys) {
      const wqBefore = engine.wqCount();
      try {
        feedKey(engine, k, ps);
      } catch {
        // codemirror-vim drops the command and goes on, and so did the live game.
      }
      frames.push(snapshot(engine, ps, wqBefore));
      each?.(engine);
    }
  } finally {
    engine.destroy();
    host.remove();
  }
  return frames;
}
