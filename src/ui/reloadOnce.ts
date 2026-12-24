const RELOADED = 'vim-path-coach/reloaded-for-update';

/**
 * After an app update the old file names are gone, so loading a chunk fails.
 * Reload once to get the new version. Returns false when a reload already
 * happened (or cannot be tracked), so the caller shows an error instead of looping.
 */
export function reloadOnceForUpdate(): boolean {
  // Without a connection it is no update, and a reload could lose the page that is open.
  if (!navigator.onLine) return false;
  let first = false;
  try {
    first = !sessionStorage.getItem(RELOADED);
    sessionStorage.setItem(RELOADED, '1');
  } catch {
    // No sessionStorage: do not risk a reload loop.
  }
  if (first) location.reload();
  return first;
}

let leaving = false;
if (typeof addEventListener === 'function') {
  addEventListener('beforeunload', () => {
    leaving = true;
  });
}

/**
 * Wait before blaming an update for a file that did not load. When the player opens another address
 * while a page is still loading, Firefox drops the files on their way, and a reload would bring the
 * player back here. The page is gone long before the wait ends, unless the player stayed after all.
 */
export async function unlessLeaving(ms = 10_000): Promise<void> {
  if (!leaving) return;
  await new Promise((done) => setTimeout(done, ms));
  leaving = false;
}

/** A chunk loaded fine: a later failure may reload again. */
export function loadedOk(): void {
  try {
    sessionStorage.removeItem(RELOADED);
  } catch {
    // Ignore.
  }
}
