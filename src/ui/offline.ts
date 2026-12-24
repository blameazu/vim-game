let asked = false;

/**
 * Stores the game for offline play. The browser then downloads every file there is, so this waits until the
 * first screen, and what the player most likely opens next, are here (stage 100). Only in production builds.
 */
export function storeForOffline() {
  if (asked || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  asked = true;
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
    // Offline mode is optional; the game still works online.
  });
}
