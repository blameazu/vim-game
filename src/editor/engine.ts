import { EditorState, Prec, type Extension } from '@codemirror/state';
import { EditorView, drawSelection, keymap } from '@codemirror/view';
import { Vim, getCM, vim } from '@replit/codemirror-vim';
import type { Key, Pos } from '../core/types';
import type { Frame } from '../core/motions';
import { deleteBefore, patchVim, registerHooks, resetVimGlobals, vimHandling } from './vimSetup';

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface EngineSetup {
  text: readonly string[];
  start: Pos;
  /** Edit levels allow changes; move levels are read-only. */
  editable: boolean;
  /** Text to put in the undo history before the level starts. */
  undoFrom?: readonly string[];
  extensions?: Extension[];
}

interface Snapshot {
  doc: string;
  head: number;
}

/**
 * The game's undo: one step per Normal-mode command (including the Insert-mode
 * text it leads to), like Vim. A snapshot is taken before each Normal-mode key;
 * the first change after it pushes the snapshot.
 */
class UndoSteps {
  private stack: Snapshot[];
  private candidate: Snapshot | null = null;
  private applying = false;

  constructor(initial: Snapshot | null) {
    this.stack = initial ? [initial] : [];
  }

  beforeNormalKey(view: EditorView): void {
    this.candidate = { doc: view.state.doc.toString(), head: view.state.selection.main.head };
  }

  onChange(): void {
    if (this.applying) return;
    if (this.candidate) {
      this.stack.push(this.candidate);
      this.candidate = null;
    }
  }

  undo(view: EditorView): void {
    const snap = this.stack.pop();
    this.candidate = null;
    if (!snap) return;
    const cur = view.state.doc.toString();
    let from = 0;
    while (from < cur.length && from < snap.doc.length && cur[from] === snap.doc[from]) from++;
    let endCur = cur.length;
    let endSnap = snap.doc.length;
    while (endCur > from && endSnap > from && cur[endCur - 1] === snap.doc[endSnap - 1]) {
      endCur--;
      endSnap--;
    }
    this.applying = true;
    dispatchInternal(view, {
      changes: { from, to: endCur, insert: snap.doc.slice(from, endSnap) },
      selection: { anchor: Math.min(from, snap.doc.length) },
    });
    this.applying = false;
  }
}

/** Changes made by the engine itself (undo, recorder typing) skip the input guard. */
let internal = 0;
function dispatchInternal(view: EditorView, spec: Parameters<EditorView['dispatch']>[0]): void {
  internal++;
  try {
    view.dispatch(spec);
  } finally {
    internal--;
  }
}

export type EngineMode = 'normal' | 'insert' | 'prompt' | 'visual' | 'visual line';

export interface Engine {
  view: EditorView;
  mode(): EngineMode;
  /** True when Vim has no command in progress. */
  idle(): boolean;
  prompt(): { kind: ':' | '/'; text: string } | null;
  cursor(): Pos;
  lines(): string[];
  /** How many times :wq has run. */
  wqCount(): number;
  /** Call before a Normal-mode key reaches Vim (for undo steps). */
  beforeNormalKey(): void;
  onWq(fn: () => void): void;
  destroy(): void;
}

function offsetOf(text: readonly string[], p: Pos): number {
  let o = 0;
  for (let i = 0; i < p.line; i++) o += text[i]!.length + 1;
  return o + p.ch;
}

export function createEngine(parent: HTMLElement, setup: EngineSetup): Engine {
  patchVim();
  resetVimGlobals();
  const startOffset = offsetOf(setup.text, setup.start);
  const undo = new UndoSteps(
    setup.undoFrom ? { doc: setup.undoFrom.join('\n'), head: offsetOf(setup.undoFrom, setup.start) } : null,
  );
  let wq = 0;
  let promptKind: ':' | '/' = ':';
  const wqListeners: (() => void)[] = [];
  // Text changes allowed by key presses in Insert mode that have not reached the text yet.
  // Firefox (and a busy page) can deliver the text of several fast keys later than the next
  // tick, or in one change, so this is a budget rather than a one-tick flag.
  let typedKeys = 0;
  let lastTypedAt = 0;
  const TYPED_KEY_WINDOW_MS = 1000;
  let cmRef: any = null;
  let viewRef: EditorView | null = null;

  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: setup.text.join('\n'),
      selection: { anchor: startOffset },
      extensions: [
        vim({ status: false }),
        // Visual mode needs a drawn selection: the browser's own one is hidden.
        drawSelection({ cursorBlinkRate: 0 }),
        // Backspace in Insert mode is the editor's job. Left to the browser, one on an empty last
        // line (o<BS>) made the next letter bring the line back.
        keymap.of([{ key: 'Backspace', run: (v) => !!cmRef?.state?.vim?.insertMode && deleteBefore(v) }]),
        setup.editable ? [] : EditorState.readOnly.of(true),
        // Text changes that do not come from Vim itself only get in while editing in Insert
        // mode, once per key press that reached the editor (so it was counted). Paste, drop and
        // input methods never change the text.
        Prec.highest(
          EditorView.domEventHandlers({
            keydown(e) {
              // Only keys pressed while already in Insert mode may type (not the i that enters it).
              if (!e.isComposing && e.key !== 'Process' && e.keyCode !== 229 && !!cmRef?.state?.vim?.insertMode) {
                const now = performance.now();
                if (now - lastTypedAt > TYPED_KEY_WINDOW_MS) typedKeys = 0;
                typedKeys++;
                lastTypedAt = now;
              } else if (!cmRef?.state?.vim?.insertMode) {
                // A key outside Insert mode ends the typing: no budget is carried over.
                typedKeys = 0;
              }
              return false;
            },
            paste: () => true,
            drop: () => true,
          }),
        ),
        EditorState.transactionFilter.of((tr) => {
          // Esc after 3ix writes the other two x outside a Vim operation, but while Vim handles the key.
          if (!tr.docChanged || internal > 0 || !cmRef || cmRef.curOp || vimHandling()) return tr;
          const fresh = typedKeys > 0 && performance.now() - lastTypedAt <= TYPED_KEY_WINDOW_MS;
          const ok = setup.editable && fresh && !!cmRef.state?.vim?.insertMode && !viewRef?.composing;
          if (ok) typedKeys--;
          return ok ? tr : [];
        }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) undo.onChange();
        }),
        EditorView.contentAttributes.of({ 'aria-label': 'Vim editor', spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off' }),
        setup.extensions ?? [],
      ],
    }),
  });
  const cm = getCM(view) as any;
  cmRef = cm;
  viewRef = view;
  registerHooks(view, {
    undo: () => undo.undo(view),
    wq: () => {
      wq++;
      wqListeners.forEach((f) => f());
    },
  });

  const state = () => cm.state.vim;
  const dialogInput = (): HTMLInputElement | null => (cm.state.dialog as HTMLElement | null)?.querySelector('input') ?? null;

  return {
    view,
    mode: () => {
      if (dialogInput()) return 'prompt';
      const v = state();
      if (v?.insertMode) return 'insert';
      if (v?.visualMode) return v.visualLine ? 'visual line' : 'visual';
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
      const l = label.trim();
      promptKind = l.startsWith('/') || l.startsWith('?') ? '/' : l.startsWith(':') ? ':' : promptKind;
      return { kind: promptKind, text: input.value };
    },
    cursor: () => {
      const c = cm.getCursor();
      return { line: c.line, ch: c.ch };
    },
    lines: () => view.state.doc.toString().split('\n'),
    wqCount: () => wq,
    beforeNormalKey: () => undo.beforeNormalKey(view),
    onWq: (fn) => wqListeners.push(fn),
    destroy: () => view.destroy(),
  };
}

const VIM_KEY: Record<string, string> = { '<Space>': '<Space>' };

/** Feed one game key to an engine the way the live game would. Used by the recorder and the test harness. */
export function feedKey(engine: Engine, key: Key, promptState: { kind: ':' | '/' }): void {
  const view = engine.view;
  const cm = getCM(view) as any;
  const mode = engine.mode();
  if (mode === 'prompt') {
    const input = (cm.state.dialog as HTMLElement).querySelector('input')!;
    const fire = (name: string, code: number) => {
      const e = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
      Object.defineProperty(e, 'keyCode', { get: () => code });
      Object.defineProperty(e, 'which', { get: () => code });
      input.dispatchEvent(e);
    };
    if (key === '<CR>') fire('Enter', 13);
    else if (key === '<Esc>') fire('Escape', 27);
    else if (key === '<BS>') {
      if (input.value === '') fire('Escape', 27);
      else input.value = input.value.slice(0, -1);
    } else input.value += key === '<Space>' ? ' ' : key;
    void promptState;
    return;
  }
  if (mode === 'insert') {
    if (key === '<Esc>') {
      Vim.handleKey(cm, '<Esc>', 'user');
      return;
    }
    const head = view.state.selection.main.head;
    if (key === '<BS>') {
      // Vim notes a Backspace from its key event, to repeat it with `.`.
      view.contentDOM.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));
      return;
    }
    const text = key === '<CR>' ? '\n' : key === '<Space>' ? ' ' : key;
    dispatchInternal(view, { changes: { from: head, insert: text }, selection: { anchor: head + text.length }, userEvent: 'input.type' });
    return;
  }
  engine.beforeNormalKey();
  Vim.handleKey(cm, VIM_KEY[key] ?? key, 'user');
  if (key === ':' || key === '/') promptState.kind = key;
  if (key === '?') promptState.kind = '/';
}

export function snapshot(engine: Engine, promptState: { kind: ':' | '/' }, wqBefore = engine.wqCount()): Frame {
  const mode = engine.mode();
  const prompt = mode === 'prompt' ? engine.prompt() : null;
  return {
    text: engine.lines(),
    cursor: engine.cursor(),
    mode,
    ...(prompt ? { prompt: promptState.kind + prompt.text } : {}),
    ...(engine.wqCount() > wqBefore ? { wq: true } : {}),
  };
}

/** Run keys through a hidden real editor and record a frame after each key. */
export function recordFrames(setup: EngineSetup, keys: readonly Key[]): Frame[] {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:600px;height:400px;overflow:hidden;';
  document.body.appendChild(host);
  const engine = createEngine(host, setup);
  const ps = { kind: ':' as ':' | '/' };
  const frames: Frame[] = [snapshot(engine, ps)];
  try {
    for (const k of keys) {
      const wqBefore = engine.wqCount();
      try {
        feedKey(engine, k, ps);
      } catch {
        // codemirror-vim drops the command and goes on, and so did the live game.
      }
      frames.push(snapshot(engine, ps, wqBefore));
    }
  } finally {
    engine.destroy();
    host.remove();
  }
  return frames;
}
