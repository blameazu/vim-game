import { useCallback, useEffect, useRef, useState } from 'react';
import { pathOf, screenOf, type Screen } from './routes';

const BASE = import.meta.env.BASE_URL ?? '/';

interface HistoryState {
  screen: Screen;
  /** This entry was opened from the home screen, so "back to levels" can go back in history. */
  fromHome: boolean;
}

function here(): string {
  const p = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : '';
  return p + location.search;
}

function current(): Screen {
  const st = (history.state as HistoryState | null)?.screen;
  if (st && pathOf(st) === here()) return st;
  const p = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : '';
  return screenOf(p, location.search);
}

/** The current screen, kept in the address bar and the browser history. */
export function useRouter() {
  const [screen, setScreen] = useState<Screen>(current);
  const screenRef = useRef(screen);
  screenRef.current = screen;

  /** When a step back in history was asked for: it happens a little later. */
  const goingBack = useRef(0);

  useEffect(() => {
    // An address that is not a page (or a result page without its play) gets its real address.
    const s = current();
    if (pathOf(s) !== here()) history.replaceState({ screen: s, fromHome: false } satisfies HistoryState, '', BASE + pathOf(s));
    // The address can change between the first drawing and this effect, when nothing listens yet.
    if (pathOf(s) !== pathOf(screenRef.current)) setScreen(s);
    const onPop = () => {
      goingBack.current = 0;
      setScreen(current());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = useCallback((s: Screen, how: 'push' | 'replace' = 'push') => {
    const prev = history.state as HistoryState | null;
    const state: HistoryState = { screen: s, fromHome: how === 'push' ? screenRef.current.name === 'select' : !!prev?.fromHome };
    if (how === 'push') history.pushState(state, '', BASE + pathOf(s));
    else history.replaceState(state, '', BASE + pathOf(s));
    screenRef.current = s;
    setScreen(s);
    if (how === 'push') window.scrollTo(0, 0);
  }, []);

  /** Back to the home screen: a step back in history when that is where the player came from. */
  const home = useCallback(() => {
    // The second click of a double click would go back once more, out of the game.
    if (goingBack.current && performance.now() - goingBack.current < 1000) return;
    if ((history.state as HistoryState | null)?.fromHome) {
      goingBack.current = performance.now();
      history.back();
    } else go({ name: 'select' });
  }, [go]);

  return { screen, go, home };
}

/** The site's own address (for share text): origin plus base, no page path. */
export const siteUrl = () => `${location.origin}${BASE}`;
