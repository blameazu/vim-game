import { useEffect, useRef } from 'react';
import { StateField, type Extension } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view';
import { getCM } from '@replit/codemirror-vim';
import type { Level, Pos } from '../core/types';
import { samePos } from '../core/motions';
import { createEngine, type Engine, type EngineMode } from './engine';

export type KeyDecision = 'pass' | 'block';

export interface VimEditorProps {
  level: Level;
  /** Called for every keydown before Vim sees it. Return 'block' to stop it. */
  filterKey: (e: KeyboardEvent, engine: Engine) => KeyDecision;
  /** Move levels: goals reached so far. */
  onGoalsDone: (done: number) => void;
  /** Called after any change: current text and mode. */
  onState: (lines: string[], mode: EngineMode) => void;
  onWq: (lines: string[]) => void;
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
      return samePos({ line: line.number - 1, ch: head - line.from }, goals[done]!) ? done + 1 : done;
    },
  });
}

/** A target on an empty line has no character to mark, so it is drawn as a one-column box. */
class EmptyGoalWidget extends WidgetType {
  constructor(
    readonly n: number,
    readonly status: string,
  ) {
    super();
  }
  eq(other: EmptyGoalWidget) {
    return other.n === this.n && other.status === this.status;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = `cm-goal cm-goal-${this.status} cm-goal-empty`;
    el.dataset.goal = String(this.n);
    el.setAttribute('aria-label', `target ${this.n} ${this.status} (empty line)`);
    el.textContent = ' ';
    return el;
  }
}

function goalDecorations(goals: readonly Pos[], field: StateField<number>): Extension {
  return EditorView.decorations.compute([field], (state): DecorationSet => {
    const done = state.field(field);
    const ranges = goals.map((g, i) => {
      const line = state.doc.line(g.line + 1);
      const from = line.from + g.ch;
      const status = i < done ? 'done' : i === done ? 'current' : 'later';
      if (g.ch >= line.length) return Decoration.widget({ widget: new EmptyGoalWidget(i + 1, status), side: 1 }).range(from);
      return Decoration.mark({
        class: `cm-goal cm-goal-${status}`,
        attributes: { 'data-goal': String(i + 1), 'aria-label': `target ${i + 1} ${status}` },
      }).range(from, from + 1);
    });
    ranges.sort((a, b) => a.from - b.from);
    return Decoration.set(ranges);
  });
}

/** Mark lines that differ from the target text (edit levels). */
function diffDecorations(target: readonly string[]): Extension {
  return EditorView.decorations.compute(['doc'], (state): DecorationSet => {
    const out = [];
    for (let i = 1; i <= state.doc.lines; i++) {
      const line = state.doc.line(i);
      if (line.text !== target[i - 1]) out.push(Decoration.line({ class: 'cm-line-diff' }).range(line.from));
    }
    return Decoration.set(out);
  });
}

export function VimEditor(props: VimEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const cb = useRef(props);
  cb.current = props;

  useEffect(() => {
    const host = hostRef.current!;
    const { level } = props;
    const extensions: Extension[] = [];
    let field: StateField<number> | null = null;
    if (level.kind === 'move') {
      field = goalField(level.goals);
      extensions.push(field, goalDecorations(level.goals, field));
    } else {
      extensions.push(diffDecorations(level.target));
    }
    let engine: Engine | null = null;
    extensions.push(
      EditorView.updateListener.of((u) => {
        if (field) {
          const before = u.startState.field(field);
          const after = u.state.field(field);
          if (after !== before) cb.current.onGoalsDone(after);
        }
        // A change can land before Vim switches mode (c deletes, then enters Insert), so
        // report the state once Vim has finished handling the key.
        if (u.docChanged && engine) {
          const eng = engine;
          window.setTimeout(() => cb.current.onState(eng.lines(), eng.mode()));
        }
      }),
    );
    engine = createEngine(host, {
      text: level.text,
      start: level.start,
      editable: level.kind === 'edit',
      ...(level.kind === 'edit' && level.undoFrom ? { undoFrom: level.undoFrom } : {}),
      extensions,
    });
    const eng = engine;
    (window as unknown as { __gameView?: EditorView }).__gameView = eng.view;
    getCM(eng.view)?.on('vim-mode-change', () => cb.current.onState(eng.lines(), eng.mode()));
    eng.onWq(() => cb.current.onWq(eng.lines()));
    cb.current.onState(eng.lines(), 'normal');

    const onKeyDown = (e: KeyboardEvent) => {
      if (cb.current.filterKey(e, eng) === 'block') e.stopPropagation();
    };
    const onMouseDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('.cm-vim-panel')) return;
      e.preventDefault();
      e.stopPropagation();
      if (!eng.view.hasFocus) eng.view.focus();
      else cb.current.onMouse();
    };
    const onComposition = (e: Event) => {
      e.stopPropagation();
      cb.current.onComposition();
    };
    // Focus counts if it is anywhere in the editor, including the : and / prompt.
    const onFocus = () => window.setTimeout(() => cb.current.onFocusChange(host.contains(document.activeElement)));
    host.addEventListener('focusin', onFocus);
    host.addEventListener('focusout', onFocus);
    host.addEventListener('keydown', onKeyDown, true);
    host.addEventListener('mousedown', onMouseDown, true);
    host.addEventListener('compositionstart', onComposition, true);
    eng.view.focus();
    cb.current.onFocusChange(true);

    return () => {
      host.removeEventListener('focusin', onFocus);
      host.removeEventListener('focusout', onFocus);
      host.removeEventListener('keydown', onKeyDown, true);
      host.removeEventListener('mousedown', onMouseDown, true);
      host.removeEventListener('compositionstart', onComposition, true);
      eng.destroy();
    };
    // The editor is created once per mount; the parent remounts it to restart.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div className="editor-host" ref={hostRef} data-testid="editor" />;
}
