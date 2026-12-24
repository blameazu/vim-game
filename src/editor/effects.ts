import type { EditorView } from '@codemirror/view';

/**
 * Short effects drawn over the editor (stage 32). They live in one layer on the
 * page, not in the editor, so they never touch its text or layout, and they keep
 * playing when the editor is replaced (endless practice makes a new one per target).
 */
const quiet = () =>
  document.documentElement.dataset.terminal === 'true' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

function layer(): HTMLElement {
  let el = document.getElementById('fx');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fx';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  return el;
}

function add(el: HTMLElement): void {
  layer().appendChild(el);
  // The timer is a net for a hidden tab, where the animation may never end.
  const remove = () => el.remove();
  el.addEventListener('animationend', (e) => e.target === el && remove());
  window.setTimeout(remove, 1500);
}

/** Eight directions; the diagonals are shorter, so the squares form a ring. */
const RAYS = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]] as const;

export interface BurstOptions {
  /** A few characters that float up, like "×3". */
  label?: string;
  /** Finishing with 3 stars is bigger than reaching a target; a target reached with wasted keys is smaller. */
  size?: 'small' | 'big';
}

/** Pixel squares fly out of the character at `pos` (a document offset). */
export function burst(view: EditorView, pos: number, { label, size }: BurstOptions = {}): void {
  if (quiet()) return;
  const at = view.coordsAtPos(Math.min(pos, view.state.doc.length), 1);
  if (!at) return;
  const el = document.createElement('div');
  el.className = size ? `fx-burst fx-burst-${size}` : 'fx-burst';
  el.style.left = `${at.left + view.defaultCharacterWidth / 2}px`;
  el.style.top = `${(at.top + at.bottom) / 2}px`;
  for (const [x, y] of RAYS) {
    const bit = document.createElement('i');
    bit.style.setProperty('--x', String(x));
    bit.style.setProperty('--y', String(y));
    el.appendChild(bit);
  }
  if (label) {
    const text = document.createElement('b');
    text.textContent = label;
    el.appendChild(text);
  }
  add(el);
}

/** A light runs over a line that now matches the target (0-based line). */
export function lineGlow(view: EditorView, line: number): void {
  if (quiet() || line >= view.state.doc.lines) return;
  const at = view.coordsAtPos(view.state.doc.line(line + 1).from, 1);
  if (!at) return;
  const box = view.scrollDOM.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'fx-line';
  el.style.left = `${box.left}px`;
  el.style.width = `${box.width}px`;
  el.style.top = `${at.top}px`;
  el.style.height = `${at.bottom - at.top}px`;
  add(el);
}

/**
 * A key that does nothing here: the editor's frame turns dashed for a moment, where the player is looking.
 * It does not move, so it also shows with reduced motion.
 */
export function refused(target: EventTarget | null): void {
  // A key typed after a click beside the editor has the page as its target.
  const editor = target === document.body ? document.querySelector('.game .cm-editor') : (target as HTMLElement | null)?.closest?.('.cm-editor');
  if (!editor) return;
  const box = editor.getBoundingClientRect();
  let el = document.getElementById('fx-refused');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fx-refused';
    layer().appendChild(el);
  }
  el.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
  window.clearTimeout(refusedTimer);
  refusedTimer = window.setTimeout(() => el.remove(), REFUSED_MS);
}
const REFUSED_MS = 220;
let refusedTimer = 0;
