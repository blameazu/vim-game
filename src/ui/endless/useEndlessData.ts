import { useCallback, useEffect, useRef, useState } from 'react';
import { STORAGE_KEY, type EndlessData } from '../../core/endless';
import { ownAfter } from '../../core/endlessMerge';
import { SYNC_KEY, loadEndless } from '../../core/endlessSync';
import type { KeyValueStore } from '../../core/storage';

/** The player's endless practice: loaded, saved at every change, and shared with other tabs. */
export function useEndlessData(store: KeyValueStore | null) {
  // `all` is this device's practice (`own`) and the player's other devices' together: what is shown and played on.
  const [atStart] = useState(() => loadEndless(store));
  const practice = useRef(atStart);
  const [data, setDataState] = useState<EndlessData>(atStart.all);
  const dataRef = useRef(data);
  const [storeOk, setStoreOk] = useState(store !== null);
  /** The browser had no room for the last round: what is stored is older than what this tab has. */
  const unsaved = useRef(false);
  const setData = useCallback(
    (next: EndlessData) => {
      const { own, all } = practice.current;
      practice.current = { own: ownAfter(own, all, next), all: next };
      dataRef.current = next;
      setDataState(next);
      try {
        store?.setItem(STORAGE_KEY, JSON.stringify(practice.current.own));
        unsaved.current = false;
        setStoreOk(store !== null);
      } catch {
        unsaved.current = true;
        setStoreOk(false);
      }
    },
    [store],
  );

  /** The latest saved data: another tab may have saved since its storage event reached this one. */
  const latest = useCallback((): EndlessData => {
    if (unsaved.current) return dataRef.current;
    try {
      if (store?.getItem(STORAGE_KEY)) {
        practice.current = loadEndless(store);
        dataRef.current = practice.current.all;
      }
    } catch {
      // Keep what this tab has.
    }
    return dataRef.current;
  }, [store]);

  // Another tab saved rounds: go on from there. Every change here is saved at once, so nothing is lost.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY && e.key !== SYNC_KEY) return;
      practice.current = loadEndless(store);
      dataRef.current = practice.current.all;
      setDataState(dataRef.current);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [store]);

  return { data, dataRef, setData, latest, storeOk };
}
