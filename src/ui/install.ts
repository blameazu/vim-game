import { useSyncExternalStore } from 'react';

/** Chrome and Edge say so when the site can be installed as an app. Other browsers have it in their menu only. */
interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}

let offer: InstallEvent | null = null;
const listeners = new Set<() => void>();
const set = (e: InstallEvent | null) => {
  offer = e;
  listeners.forEach((call) => call());
};

// It comes once, early: before the settings are open. The browser's own banner on a phone is not shown.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  set(e as InstallEvent);
});
window.addEventListener('appinstalled', () => set(null));

/** Asks the browser to install the game as an app, or null when it cannot. */
export function useInstall(): (() => void) | null {
  const e = useSyncExternalStore(
    (call) => {
      listeners.add(call);
      return () => void listeners.delete(call);
    },
    () => offer,
  );
  // The browser takes each offer once; it makes a new one if the player says no and comes back later.
  return e && (() => (set(null), void e.prompt().catch(() => {})));
}

const isApp = () => matchMedia('(display-mode: standalone)').matches;

/** Safari, but not as an installed app, may delete what a site stored after seven days of use without a visit to it. */
export const forgetsAfterAWeek = () => /Version\/\d.*Safari/.test(navigator.userAgent) && !/Chrome|Android/.test(navigator.userAgent) && !isApp();

/** Ask the browser not to clear the progress when the disk is full. Firefox would ask the player, the others decide by themselves. */
export function keepProgress() {
  if (!/Firefox/.test(navigator.userAgent)) void navigator.storage?.persist?.().catch(() => {});
}
