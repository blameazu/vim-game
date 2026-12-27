import { IN_FRAME } from './address';
import { keepProgress } from './install';
import { watchForUpdate } from './update';

let asked = false;

/**
 * Stores the game for offline play. The browser then downloads every file there is, so this waits until the
 * first screen, and what the player most likely opens next, are here (stage 100). Only in production builds.
 */
export function storeForOffline() {
  if (asked || IN_FRAME || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  asked = true;
  keepProgress();
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).then(watchForUpdate, () => {
    // Offline mode is optional; the game still works online.
  });
}
