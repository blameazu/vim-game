/**
 * Getting Ctrl-W to the page (stage 50). On Windows and Linux the browser closes the tab with it, and
 * hands it over only in full screen with the keyboard locked: `navigator.keyboard.lock` in Chrome and
 * Edge, the `keyboardLock` option of requestFullscreen in Firefox 151 and later. On a Mac the browser
 * uses Cmd, so Ctrl-W is free. Esc is locked too: one press stays in the page, holding it leaves.
 */
export type LockSupport = 'free' | 'lock' | 'none';

interface KeyboardApi {
  lock?: (codes?: string[]) => Promise<void>;
  unlock?: () => void;
}
const keyboard = () => (navigator as Navigator & { keyboard?: KeyboardApi }).keyboard;

/** Whether requestFullscreen reads the keyboardLock option: a browser asks only for options it knows. */
function knowsLockOption(): boolean {
  let asked = false;
  const options = {
    get keyboardLock() {
      asked = true;
      return 'browser';
    },
  };
  try {
    // An element outside the page is always refused, so nothing goes full screen here.
    void document.createElement('div').requestFullscreen?.(options as FullscreenOptions)?.catch(() => {});
  } catch {
    return false;
  }
  return asked;
}

export function lockSupport(): LockSupport {
  if (/Mac/.test(navigator.platform)) return 'free';
  if (!document.fullscreenEnabled) return 'none';
  return typeof keyboard()?.lock === 'function' || knowsLockOption() ? 'lock' : 'none';
}

/** Go full screen and lock the keys. Call from a click or key press. False if the browser refused. */
export async function enterLock(): Promise<boolean> {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide', keyboardLock: 'browser' } as FullscreenOptions);
    await keyboard()?.lock?.();
    return document.fullscreenElement !== null;
  } catch {
    leaveLock();
    return false;
  }
}

export function leaveLock(): void {
  keyboard()?.unlock?.();
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
}
