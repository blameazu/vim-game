import { useEffect, useRef, useState } from 'react';

/** True once nothing was pressed for `ms`. A new value of `key` starts the wait over; time in another tab does not count. */
export function useIdle(ms: number, key: unknown): boolean {
  const [idle, setIdle] = useState(false);
  const was = useRef(false);
  was.current = idle;
  useEffect(() => {
    // Only when it changes something: set after every key, it makes a run of quick keys on a slow computer look like an
    // endless loop to React, which then stops the game (stage 147).
    if (was.current) setIdle(false);
    let timer = 0;
    const wait = () => {
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(() => setIdle(true), ms);
    };
    wait();
    document.addEventListener('visibilitychange', wait);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wait);
    };
  }, [ms, key]);
  return idle;
}
