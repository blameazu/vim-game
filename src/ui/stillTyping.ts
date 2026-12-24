/**
 * A level can end in the middle of a run of keys: tapping `l` past the last target. Those keys belong to the
 * level, not to the result screen, where `l` leaves for the level list. Each key of the run keeps it going. A
 * short rest or Enter ends it, so a key pressed on purpose works at once.
 */
const REST_MS = 300;
let last = 0;
let ofTheRun: Event | null = null;

// On the window, so keys that arrive while the result screen is still loading count too.
function onKey(e: KeyboardEvent): void {
  if (e.key === 'Enter' || e.timeStamp - last >= REST_MS) {
    window.removeEventListener('keydown', onKey, true);
    return;
  }
  last = e.timeStamp;
  ofTheRun = e;
}

/** The level was just finished by a key: the keys that follow without a rest are still its own. */
export function followRun(): void {
  last = performance.now();
  window.addEventListener('keydown', onKey, true);
}

/** Whether this key is only the end of that run. */
export const stillTyping = (e: Event): boolean => e === ofTheRun;
