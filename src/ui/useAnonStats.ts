import { useCallback, useEffect, useRef } from 'react';
import type { Api } from '../core/cloud';
import type { KeyValueStore } from '../core/storage';
import { dropStats, queueStat, queuedStats, type StatEvent } from '../core/anonStats';

/**
 * Anonymous level stats (stage 13), only when the player said yes. Events wait in
 * localStorage and go up after a finish or a quit, when the game opens, and when the
 * connection comes back. Failures are silent: stats never get in the way of playing.
 */
export function useAnonStats(api: Api, store: KeyValueStore | null, on: boolean): (e: StatEvent) => void {
  const running = useRef(false);

  const send = useCallback(async () => {
    if (!on || running.current) return;
    const events = queuedStats(store).slice(0, 100);
    if (events.length === 0) return;
    running.current = true;
    try {
      await api.sendStats(events);
      dropStats(store, events.length);
    } catch {
      // Sent next time.
    } finally {
      running.current = false;
    }
  }, [api, store, on]);

  useEffect(() => {
    void send();
    const online = () => void send();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [send]);

  return useCallback(
    (e: StatEvent) => {
      if (!on) return;
      queueStat(store, e);
      if (e.kind !== 'start') void send();
    },
    [on, store, send],
  );
}
