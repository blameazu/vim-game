import { useEffect, useRef, useState } from 'react';
import { isReplayed } from './stillTyping';

/** How long after the last key the rest of the page stays quiet. */
const REST_MS = 2500;

/** True while the player is typing: from a key press until a short rest, or until the mouse moves. */
export function useTyping(): boolean {
  const [typing, setTyping] = useState(false);
  const timer = useRef(0);
  useEffect(() => {
    const stop = () => {
      window.clearTimeout(timer.current);
      setTyping(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (isReplayed(e)) return;
      // Tab walks the buttons: whoever does that wants to see them.
      if (e.key === 'Tab' || !(e.target as HTMLElement | null)?.closest?.('.cm-editor')) return stop();
      setTyping(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(stop, REST_MS);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointermove', stop);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointermove', stop);
      window.clearTimeout(timer.current);
    };
  }, []);
  return typing;
}
