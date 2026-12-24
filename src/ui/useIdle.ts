import { useEffect, useState } from 'react';

/** True once nothing was pressed for `ms`. A new value of `key` starts the wait over; time in another tab does not count. */
export function useIdle(ms: number, key: unknown): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    setIdle(false);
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
