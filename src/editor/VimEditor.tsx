import { useEffect, useRef } from 'react';
import { StateEffect, StateField, type Extension, type Range } from '@codemirror/state';
import { Decoration, EditorView, lineNumbers, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { getCM } from '@replit/codemirror-vim';
import type { Level, Pos } from '../core/types';
import { samePos, SCREEN_ROWS } from '../core/motions';
import { isTouchOnly } from '../core/device';
import { classifyInLevel } from '../core/keys';
import { newlyMatched } from '../core/feel';
import { toChange } from '../core/diff';
import { goalAt } from '../core/goals';
import { isTinyWindow } from '../ui/game/layout';
import { sfx } from '../ui/sound';
import { burst, lineGlow, type BurstOptions } from './effects';
import '../styles/07-feel.css';
import { searchHop } from './vimSetup';
import { createEngine, type Engine, type EngineMode } from './engine';

export type KeyDecision = 'pass' | 'block';

export interface VimEditorProps {
  level: Level;
  /** Called for every keydown before Vim sees it. Return 'block' to stop it. */
  filterKey: (e: KeyboardEvent, engine: Engine) => KeyDecision;
  /** Move levels: goals reached so far. Returning a short text makes it float up from the target ("×3"). */
  onGoalsDone: (done: number) => BurstOptions | void;
  /** There is a mission above to read before the first key. Endless rounds follow each other: there the cursor comes first. */
  missionFirst?: boolean;
  /** Edit levels: a change made these target lines right (0-based). */
  onLinesFixed?: (lines: number[]) => void;
  /** Move levels: the cursor landed on a later target (1-based) before the current one. */
  onLaterGoal?: (goal: number) => void;
  /** Called after any change: current text and mode. */
  onState: (lines: string[], mode: EngineMode) => void;
  onWq: (lines: string[]) => void;
  onFocusChange: (focused: boolean) => void;
  onMouse: (mode: EngineMode) => void;
  onComposition: () => void;
  /** Where the ghost of the best finish is, or null to hide it. */
  ghost?: Pos | null;
}

const setGhost = StateEffect.define<Pos | null>();

/**
 * The motion trail (stage 14): after a jump of two or more characters in Normal mode,
 * the text the cursor passed over lights up for half a second, so the player sees what
 * `w`, `}` or `f` did. Text changes and Visual mode (which has its own selection) leave no trail.
 */
const setTrail = StateEffect.define<{ from: number; to: number } | null>();
const TRAIL_MS = 500;
const trailField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    for (const e of tr.effects) {
      if (e.is(setTrail)) {
        const v = e.value;
        return v && v.to > v.from && v.to <= tr.state.doc.length
          ? Decoration.set([Decoration.mark({ class: 'cm-trail', attributes: { 'data-testid': 'trail' } }).range(v.from, v.to)])
          : Decoration.none;
      }
    }
    return tr.docChanged ? Decoration.none : deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});
const trailPlugin = ViewPlugin.fromClass(
  class {
    private show = 0;
    private hide = 0;
    constructor(private view: EditorView) {}
    update(u: ViewUpdate) {
      if (!u.selectionSet || u.docChanged) return;
      if (u.transactions.some((t) => t.effects.some((e) => e.is(setTrail)))) return;
      const sel = u.state.selection.main;
      if (u.state.selection.ranges.length > 1 || (!sel.empty && sel.to - sel.from > 1)) return;
      const a = u.startState.selection.main.head;
      const b = sel.head;
      if (Math.abs(a - b) < 2) return;
      const span = { from: Math.min(a, b), to: Math.max(a, b) + 1 };
      window.clearTimeout(this.show);
      window.clearTimeout(this.hide);
      // A view cannot be updated from inside its own update.
      this.show = window.setTimeout(() => this.view.dispatch({ effects: setTrail.of({ from: span.from, to: Math.min(span.to, this.view.state.doc.length) }) }));
      this.hide = window.setTimeout(() => this.view.dispatch({ effects: setTrail.of(null) }), TRAIL_MS);
    }
    destroy() {
      window.clearTimeout(this.show);
      window.clearTimeout(this.hide);
    }
  },
);

/** The ghost: a dashed box (not only a color) where the best finish was at this key count. */
class GhostWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = 'cm-ghost cm-ghost-end';
    el.dataset.testid = 'ghost';
    el.textContent = ' ';
    return el;
  }
}

const ghostField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    for (const e of tr.effects) {
      if (!e.is(setGhost)) continue;
      const p = e.value;
      if (!p || p.line >= tr.state.doc.lines) return Decoration.none;
      const line = tr.state.doc.line(p.line + 1);
      const from = line.from + Math.min(p.ch, line.length);
      if (p.ch >= line.length) return Decoration.set([Decoration.widget({ widget: new GhostWidget(), side: 2 }).range(from)]);
      return Decoration.set([Decoration.mark({ class: 'cm-ghost', attributes: { 'data-testid': 'ghost' } }).range(from, from + 1)]);
    }
    return deco.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

/** Tracks how many goals were reached, in order, from cursor moves. */
function goalField(goals: readonly Pos[]) {
  return StateField.define<number>({
    create: () => 0,
    update(done, tr) {
      if (!tr.selection || tr.annotation(searchHop) || done >= goals.length) return done;
      const head = tr.state.selection.main.head;
      const line = tr.state.doc.lineAt(head);
      return samePos({ line: line.number - 1, ch: head - line.from }, goals[done]!) ? done + 1 : done;
    },
  });
}

/** A target on an empty line has no character to mark, so it is drawn as a one-column box. */
class EmptyGoalWidget extends WidgetType {
  constructor(
    readonly n: string,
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
    el.dataset.goal = this.n;
    el.setAttribute('aria-label', `target ${this.n ? `${this.n} ` : ''}${this.status} (empty line)`);
    el.textContent = ' ';
    return el;
  }
}

function goalDecorations(goals: readonly Pos[], field: StateField<number>): Extension {
  return EditorView.decorations.compute([field], (state): DecorationSet => {
    const done = state.field(field);
    const ranges = goals.flatMap((g, i) => {
      if (goalAt(goals, g, done) !== i) return [];
      const line = state.doc.line(g.line + 1);
      const from = line.from + g.ch;
      const status = i < done ? 'done' : i === done ? 'current' : 'later';
      // The number only tells several targets apart; a lone target is just ▼ (stage 90).
      const n = goals.length > 1 ? String(i + 1) : '';
      if (g.ch >= line.length) return Decoration.widget({ widget: new EmptyGoalWidget(n, status), side: 1 }).range(from);
      return Decoration.mark({
        class: `cm-goal cm-goal-${status}`,
        attributes: { 'data-goal': n, 'aria-label': `target ${n ? `${n} ` : ''}${status}` },
      }).range(from, from + 1);
    });
    ranges.sort((a, b) => a.from - b.from);
    return Decoration.set(ranges);
  });
}

/** Mark lines that differ from the target text, and the letters in them that have to change (edit levels). */
function diffDecorations(target: readonly string[]): Extension {
  return EditorView.decorations.compute(['doc'], (state): DecorationSet => {
    const out: Range<Decoration>[] = [];
    toChange(state.doc.toJSON(), target).forEach((changes, i) => {
      if (changes.length === 0) return;
      const { from } = state.doc.line(i + 1);
      out.push(Decoration.line({ class: 'cm-line-diff' }).range(from));
      for (const c of changes) if (c.to > c.from) out.push(Decoration.mark({ class: 'cm-to-change' }).range(from + c.from, from + c.to));
    });
    return Decoration.set(out);
  });
}

export function VimEditor(props: VimEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const cb = useRef(props);
  cb.current = props;

  useEffect(() => {
    const host = hostRef.current!;
    const { level } = props;
    const extensions: Extension[] = [ghostField, trailField, trailPlugin];
    if (level.scroll) extensions.push(lineNumbers());
    // The bar under the editor stays on screen, over the text: keep the cursor's line above it.
    else extensions.push(EditorView.scrollMargins.of(() => ({ bottom: host.closest('.game')?.querySelector<HTMLElement>('.dock')?.offsetHeight ?? 0 })));
    let field: StateField<number> | null = null;
    if (level.kind === 'move') {
      field = goalField(level.goals);
      extensions.push(field, goalDecorations(level.goals, field));
    } else if (!level.practice) {
      extensions.push(diffDecorations(level.target));
    }
    let engine: Engine | null = null;
    extensions.push(
      EditorView.updateListener.of((u) => {
        if (field) {
          const before = u.startState.field(field);
          const after = u.state.field(field);
          if (after !== before) {
            burst(u.view, u.state.selection.main.head, cb.current.onGoalsDone(after) ?? {});
          }
          else if (u.selectionSet && level.kind === 'move' && !u.transactions.some((t) => t.annotation(searchHop))) {
            const head = u.state.selection.main.head;
            const line = u.state.doc.lineAt(head);
            const at = { line: line.number - 1, ch: head - line.from };
            const later = level.goals.findIndex((g, i) => i > after && samePos(at, g));
            if (later > after) cb.current.onLaterGoal?.(later + 1);
          }
        }
        // A change can land before Vim switches mode (c deletes, then enters Insert), so
        // report the state once Vim has finished handling the key.
        if (u.docChanged && level.kind === 'edit' && !level.practice) {
          const fixed = newlyMatched(u.startState.doc.toJSON(), u.state.doc.toJSON(), level.target);
          if (fixed.length > 0) {
            fixed.forEach((line) => lineGlow(u.view, line));
            cb.current.onLinesFixed?.(fixed);
          }
        }
        if (u.docChanged && engine) {
          const eng = engine;
          // Not when the player has left by then: the result would open over the next page.
          window.setTimeout(() => viewRef.current === eng.view && cb.current.onState(eng.lines(), eng.mode()));
        }
      }),
    );
    engine = createEngine(host, {
      text: level.text,
      start: level.start,
      editable: level.kind === 'edit',
      ...(level.kind === 'edit' && level.undoFrom ? { undoFrom: level.undoFrom } : {}),
      ...(level.kind === 'edit' && level.history ? { history: level.history } : {}),
      ...(level.kind === 'edit' && level.clipboard !== undefined ? { clipboard: level.clipboard } : {}),
      extensions,
    });
    const eng = engine;
    (window as unknown as { __gameView?: EditorView }).__gameView = eng.view;
    viewRef.current = eng.view;
    eng.view.dispatch({ effects: setGhost.of(cb.current.ghost ?? null) });
    getCM(eng.view)?.on('vim-mode-change', () => cb.current.onState(eng.lines(), eng.mode()));
    eng.onWq(() => cb.current.onWq(eng.lines()));
    cb.current.onState(eng.lines(), 'normal');
    // Zoomed in, that would scroll the mission away before it is read: the first key brings the text instead.
    if (!props.missionFirst || (level.start.line > 0 && !isTinyWindow())) eng.view.dispatch({ effects: EditorView.scrollIntoView(eng.view.state.selection.main.head) });

    // A key still held from the page before (R on the result screen, F2) is not a key of this try.
    let pressed = false;
    // Typing a key, the engine sends events of its own.
    let typing = false;
    // The : and / line is a plain input. Only the engine writes in it: no paste, word delete or input method.
    let promptText = '';
    const promptInput = (e: Event) => (e.target instanceof HTMLInputElement && e.target.closest('.cm-vim-panel') ? e.target : null);
    /** In a small window the cursor may start below the edge, and d or : would seem to do nothing. */
    const showWhereKeysGo = () => {
      if (!host.isConnected) return;
      // The bar sticks to the bottom of the window and the : line stands on it, so both always show, but they cover what is there.
      const dock = host.closest('.game')?.querySelector<HTMLElement>('.dock');
      const bar = dock && getComputedStyle(dock).position === 'sticky' ? dock.offsetHeight : 0;
      const covered = bar + (host.querySelector('.cm-vim-panel')?.clientHeight ?? 0);
      const { head } = eng.view.state.selection.main;
      const at = eng.view.coordsAtPos(head);
      if (at && (at.top < 0 || at.bottom > window.innerHeight - covered)) eng.view.dispatch({ effects: EditorView.scrollIntoView(head, { yMargin: covered + 5 }) });
    };
    // Someone walking through the page with Tab passes through the editor like through any other control, until they type.
    let walking = false;
    const onPageKey = (e: KeyboardEvent) => {
      const outside = !host.contains(e.target as Node);
      if (e.key === 'Tab') walking ||= outside;
      else if (e.key !== 'Shift') walking = false;
      // Someone who clicked beside the text and types on means the text: the key goes there, and none is lost.
      if (outside && document.activeElement === document.body && /^\S$/.test(e.key) && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        eng.view.focus();
        return onKeyDown(e);
      }
      // Esc on a button brings the player back to the text. In a form it could cost what they wrote.
      if (e.key !== 'Escape' || !outside || (e.target as HTMLElement).closest?.('input, textarea, select')) return;
      e.preventDefault();
      e.stopPropagation();
      pressed = false;
      eng.view.focus();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (typing) return;
      // Only at rest: in the middle of a word or a command, Tab stays here.
      if (walking && e.key === 'Tab' && eng.mode() === 'normal' && eng.idle()) return e.stopPropagation();
      if (!e.repeat) pressed = true;
      else if (!pressed) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const c = classifyInLevel(e, level.allowed, eng.mode());
      if (!eng.direct() && (c.kind === 'ime' ? !isTouchOnly() : 'byCode' in c)) eng.goDirect();
      if (cb.current.filterKey(e, eng) === 'block') e.stopPropagation();
      else {
        if (c.kind === 'key' || c.kind === 'ctrl') sfx.key();
        if (c.kind === 'ctrl') {
          // The browser has its own use for this key (reload, bookmark, paste...): only Vim gets it.
          e.preventDefault();
          e.stopPropagation();
          eng.pressCtrl(c.key);
        }
        if (c.kind === 'key' || c.kind === 'ctrl') window.setTimeout(showWhereKeysGo);
        if (c.kind === 'key') {
          // The game types every key itself, the way a replay does. Left to the browser, text arrives a moment
          // after its key, and on a slow computer Vim had moved on by then: letters after I or : got lost.
          e.preventDefault();
          e.stopPropagation();
          typing = true;
          eng.press(c.key);
          typing = false;
          promptText = eng.mode() === 'prompt' ? (eng.prompt()?.text ?? '') : '';
        }
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('.cm-vim-panel')) return;
      e.preventDefault();
      e.stopPropagation();
      const prompt = host.querySelector<HTMLInputElement>('.cm-vim-panel input');
      if (prompt) prompt.focus();
      else if (!eng.view.hasFocus) eng.view.focus();
      else cb.current.onMouse(eng.mode());
    };
    const onBeforeInput = (e: InputEvent) => {
      if (promptInput(e) && !e.isComposing) e.preventDefault();
    };
    const onCompositionEnd = (e: Event) => {
      const input = promptInput(e);
      if (input) input.value = promptText;
    };
    const onComposition = (e: Event) => {
      e.stopPropagation();
      if (eng.direct()) return;
      cb.current.onComposition();
      if (!isTouchOnly()) eng.goDirect();
    };
    // Focus counts if it is anywhere in the editor, including the : and / prompt.
    const onFocus = () => window.setTimeout(() => cb.current.onFocusChange(host.contains(document.activeElement)));
    // Vim closes the : or / line when it loses focus. A click elsewhere is not a key, so the line stays.
    const onPromptBlur = (e: FocusEvent) => {
      const input = promptInput(e);
      if (input) queueMicrotask(() => input.isConnected && document.hasFocus() && ['prompt', 'confirm'].includes(eng.mode()) && input.focus());
    };
    host.addEventListener('focusout', onPromptBlur);
    host.addEventListener('focusin', onFocus);
    host.addEventListener('focusout', onFocus);
    window.addEventListener('keydown', onPageKey, true);
    host.addEventListener('keydown', onKeyDown, true);
    host.addEventListener('mousedown', onMouseDown, true);
    host.addEventListener('compositionstart', onComposition, true);
    host.addEventListener('compositionend', onCompositionEnd, true);
    host.addEventListener('beforeinput', onBeforeInput, true);
    // A long file may start with the cursor below the window.
    if (level.scroll) eng.view.dispatch({ effects: EditorView.scrollIntoView(eng.view.state.selection.main.head, { y: 'center' }) });
    eng.view.focus();
    cb.current.onFocusChange(true);

    return () => {
      host.removeEventListener('focusout', onPromptBlur);
      host.removeEventListener('focusin', onFocus);
      host.removeEventListener('focusout', onFocus);
      window.removeEventListener('keydown', onPageKey, true);
      host.removeEventListener('keydown', onKeyDown, true);
      host.removeEventListener('mousedown', onMouseDown, true);
      host.removeEventListener('compositionstart', onComposition, true);
      host.removeEventListener('compositionend', onCompositionEnd, true);
      host.removeEventListener('beforeinput', onBeforeInput, true);
      viewRef.current = null;
      eng.destroy();
    };
    // The editor is created once per mount; the parent remounts it to restart.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const g = props.ghost ?? null;
  useEffect(() => {
    viewRef.current?.dispatch({ effects: setGhost.of(g) });
  }, [g?.line, g?.ch, g === null]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div className="editor-host" ref={hostRef} data-testid="editor" data-scroll={props.level.scroll || undefined} style={{ '--screen-rows': SCREEN_ROWS } as React.CSSProperties} />;
}
