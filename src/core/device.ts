/** A phone or tablet with nothing but its screen: its keyboard only shows for a text field, and reports every key as an input method would. */
export function isTouchOnly(): boolean {
  if (typeof matchMedia !== 'function') return false;
  return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
}

const SEEN = 'vim-path-coach/keyboard';
const listeners = new Set<() => void>();
let seen = false;
try {
  seen = sessionStorage.getItem(SEEN) !== null;
} catch {
  // No storage: a real key says it again.
}

/** A keyboard drawn on the screen names no physical key: its `code` is empty. */
export const isPhysicalKey = (e: { code?: string }): boolean => !!e.code && e.code !== 'Unidentified';

/** A touch screen on which no real key was pressed yet. No browser tells a page that a keyboard is connected, only its keys do. */
export const needsKeyboard = (): boolean => !seen && isTouchOnly();

/** For useSyncExternalStore: calls back once, when the first real key is pressed. */
export function onKeyboardFound(call: () => void): () => void {
  listeners.add(call);
  return () => void listeners.delete(call);
}

/** Watch for the first real key, before the editor gets it. */
export function watchForKeyboard(target: Window = window): void {
  if (!needsKeyboard()) return;
  const onKey = (e: KeyboardEvent) => {
    if (!isPhysicalKey(e)) return;
    target.removeEventListener('keydown', onKey, { capture: true });
    seen = true;
    try {
      sessionStorage.setItem(SEEN, '1');
    } catch {
      // Only this page remembers it then.
    }
    for (const call of [...listeners]) call();
  };
  target.addEventListener('keydown', onKey, { capture: true });
}
