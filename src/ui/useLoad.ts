import { useEffect, useState } from 'react';
import { ApiError } from '../core/cloud';

export type Load<T> = { state: 'loading' } | { state: 'ok'; data: T } | { state: 'error'; offline: boolean };

/** Load once per change of deps; null when there is nothing to load. */
export function useLoad<T>(load: (() => Promise<T>) | null, deps: unknown[]): Load<T> | null {
  const [v, setV] = useState<Load<T> | null>(null);
  useEffect(() => {
    if (!load) {
      setV(null);
      return;
    }
    let live = true;
    setV({ state: 'loading' });
    load().then(
      (data) => live && setV({ state: 'ok', data }),
      (e) => live && setV({ state: 'error', offline: e instanceof ApiError && e.code === 'offline' }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return v;
}
