import { useEffect, useRef } from 'react';
import { EditorState, Prec, StateField, type Extension } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { getCM, vim } from '@replit/codemirror-vim';
import type { Pos } from '../core/types';
import { samePos } from '../core/motions';
import { patchVim } from './vimSetup';

export type KeyDecision = 'pass' | 'block';

export interface VimEditorProps {
  text: readonly string[];
  start: Pos;
  goals: readonly Pos[];
  /** Called for every keydown before Vim sees it. Return 'block' to stop it. */
  filterKey: (e: KeyboardEvent) => KeyDecision;
  onGoalsDone: (done: number) => void;
  onModeChange: (mode: string) => void;
  onFocusChange: (focused: boolean) => void;
  onMouse: () => void;
  onComposition: () => void;
}

/** Tracks how many goals were reached, in order, from cursor moves. */
function goalField(goals: readonly Pos[]) {
  return StateField.define<number>({
    create: () => 0,
    update(done, tr) {
      if (!tr.selection || done >= goals.length) return done;
      const head = tr.state.selection.main.head;
      const line = tr.state.doc.lineAt(head);
      const pos = { line: line.number - 1, ch: head - line.from };
      return samePos(pos, goals[done]!) ? done + 1 : done;
    },
  });
}

function goalDecorations(goals: readonly Pos[], field: StateField<number>): Extension {
  return EditorView.decorations.compute([field], (state): DecorationSet => {
    const done = state.field(field);
    const ranges = goals.map((g, i) => {
      const from = state.doc.line(g.line + 1).from + g.ch;
      const status = i < done ? 'done' : i === done ? 'current' : 'later';
      return Decoration.mark({
        class: `cm-goal cm-goal-${status}`,
        attributes: { 'data-goal': String(i + 1), 'aria-label': `target ${i + 1} ${status}` },
      }).range(from, from + 1);
    });
    ranges.sort((a, b) => a.from - b.from);
    return Decoration.set(ranges);
  });
}

export function VimEditor(props: VimEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  // Keep the latest callbacks without recreating the editor.
  const cb = useRef(props);
  cb.current = props;

  useEffect(() => {
    patchVim();
    const host = hostRef.current!;
    const doc = props.text.join('\n');
    const field = goalField(props.goals);
    let startOffset = 0;
    for (let i = 0; i < props.start.line; i++) startOffset += props.text[i]!.length + 1;
    startOffset += props.start.ch;

    const view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc,
        selection: { anchor: startOffset },
        extensions: [
          vim({ status: false }),
          EditorState.readOnly.of(true),
          // Never let typed or composed text into the document.
          Prec.highest(EditorView.inputHandler.of(() => true)),
          field,
          goalDecorations(props.goals, field),
          EditorView.contentAttributes.of({ 'aria-label': 'Vim editor', spellcheck: 'false', autocorrect: 'off' }),
          EditorView.updateListener.of((u) => {
            const before = u.startState.field(field);
            const after = u.state.field(field);
            if (after !== before) cb.current.onGoalsDone(after);
            if (u.focusChanged) cb.current.onFocusChange(u.view.hasFocus);
          }),
        ],
      }),
    });
    viewRef.current = view;
    (window as unknown as { __gameView?: EditorView }).__gameView = view;

    const cm = getCM(view);
    cm?.on('vim-mode-change', (e: { mode: string }) => cb.current.onModeChange(e.mode));
    cb.current.onModeChange('normal');

    const onKeyDown = (e: KeyboardEvent) => {
      if (cb.current.filterKey(e) === 'block') e.stopPropagation();
    };
    const onMouseDown = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!view.hasFocus) view.focus();
      else cb.current.onMouse();
    };
    const onComposition = (e: Event) => {
      e.stopPropagation();
      cb.current.onComposition();
    };
    host.addEventListener('keydown', onKeyDown, true);
    host.addEventListener('mousedown', onMouseDown, true);
    host.addEventListener('compositionstart', onComposition, true);
    view.focus();
    cb.current.onFocusChange(true);

    return () => {
      host.removeEventListener('keydown', onKeyDown, true);
      host.removeEventListener('mousedown', onMouseDown, true);
      host.removeEventListener('compositionstart', onComposition, true);
      view.destroy();
      viewRef.current = null;
    };
    // The editor is created once per mount; the parent remounts it to restart.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div className="editor-host" ref={hostRef} data-testid="editor" />;
}
