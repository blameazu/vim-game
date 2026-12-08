const RELOADED = 'vim-path-coach/reloaded-for-update';

/**
 * After an app update the old file names are gone, so loading a chunk fails.
 * Reload once to get the new version. Returns false when a reload already
 * happened (or cannot be tracked), so the caller shows an error instead of looping.
 */
export function reloadOnceForUpdate(): boolean {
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

/** A chunk loaded fine: a later failure may reload again. */
export function loadedOk(): void {
  try {
    sessionStorage.removeItem(RELOADED);
  } catch {
    // Ignore.
  }
}
