import { useEffect, useRef } from 'react';
import type { Screen } from './routes';

/**
 * How a new version reaches a page that stays open for days (stage 112). The page asks for it now and then; the
 * service worker stores it next to the old one; and the page starts again with it at a moment when nothing is
 * lost: when another screen opens, or while the tab is out of sight. Nobody is asked.
 */

/** Ask at most this often, when the player comes back to the tab or on the clock. */
const ASK_EVERY_MS = 30 * 60_000;
/** Start again at most this often: a server that still gives the old page must not make a loop. */
const AGAIN_AFTER_MS = 10 * 60_000;
const UPDATED_AT = 'vim-path-coach/updated-at';

/** Screens with nothing to lose. Not settings, where an account form may be half filled in. */
const QUIET: ReadonlySet<Screen['name']> = new Set(['select', 'chapters', 'realVim', 'leaderboard']);

let newer = false;
let registration: ServiceWorkerRegistration | null = null;
let askedAt = 0;

/** This page's first file. Its name changes with every change in the game. */
const startFile = () => document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src.split('/').pop();

/** Does the server have another version than this page? Only once its files are stored: then starting again is quick. */
async function compare() {
  const start = startFile();
  if (!start || !registration || registration.installing || registration.waiting) return;
  try {
    // The question mark keeps the service worker from answering with the page it has stored.
    const html = await (await fetch(`${import.meta.env.BASE_URL}?latest`, { cache: 'no-cache' })).text();
    newer = html.includes('type="module"') && !html.includes(start);
    if (newer && document.visibilityState === 'hidden') whenHidden();
  } catch {
    // No connection: ask again another time.
  }
}

async function ask() {
  if (!registration || !navigator.onLine || Date.now() - askedAt < ASK_EVERY_MS) return;
  askedAt = Date.now();
  try {
    await registration.update();
    await compare();
  } catch {
    // No connection: the next time will do.
    askedAt = 0;
  }
}

/** Called once, with the service worker of the site. */
export function watchForUpdate(reg: ServiceWorkerRegistration) {
  registration = reg;
  const onVisible = () => {
    if (document.visibilityState === 'visible') void ask();
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onVisible);
  window.setInterval(onVisible, ASK_EVERY_MS);
  // Another tab, or this one, brought a new version.
  navigator.serviceWorker.addEventListener('controllerchange', () => void compare());
  void ask();
}

function startAgain() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(UPDATED_AT) ?? 0) < AGAIN_AFTER_MS) return;
    sessionStorage.setItem(UPDATED_AT, String(Date.now()));
  } catch {
    return; // It could not be stopped from doing it again and again.
  }
  location.reload();
}

let whenHidden = () => {};

/** Start again with a newer version when another screen opens, or the player leaves the tab on a quiet one. */
export function useUpdate(screen: Screen, saved: boolean) {
  const before = useRef(screen);
  const { name } = screen;
  useEffect(() => {
    const opened = before.current !== screen && (QUIET.has(name) || (name === 'play' ? screen.attempt === 0 : name === 'endless' && before.current.name !== name));
    // Progress that is only in this tab would be gone.
    if (!saved) return;
    // A moment later: leaving a level saves it, and that may have failed just now.
    const timer = window.setTimeout(() => {
      before.current = screen;
      if (newer && opened) startAgain();
    });
    whenHidden = () => {
      const typed = [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type=checkbox], [type=radio]), textarea')].some((e) => e.value);
      // The result stays: it is kept in the browser's history.
      if (newer && (QUIET.has(name) || name === 'result') && !typed) startAgain();
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden') whenHidden();
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onHidden);
      whenHidden = () => {};
    };
  }, [screen, name, saved]);
}
