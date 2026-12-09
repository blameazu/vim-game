import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { API_URL, Api, ApiError, loadAccount, saveAccount, sameSave, type Account } from '../core/cloud';
import { mergeSaves } from '../core/merge';
import type { KeyValueStore, SaveData } from '../core/storage';
import { strings } from '../i18n';
import { LEVELS } from '../levels';
import { bestPlays, doneChanged, finishedLevels, golfPlays, markSent, unsentPlays } from '../core/scores';
import { addDays, utcDate } from '../core/daily';

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'offline' | 'error';

/** While signed in and online: pull other devices' progress this often, and retry a failed sync sooner. */
export const SYNC_EVERY_MS = 60_000;
export const RETRY_EVERY_MS = 15_000;

export interface Cloud {
  /** False when the build has no API address: no account area, no feedback form. */
  enabled: boolean;
  api: Api;
  account: Account | null;
  status: SyncStatus;
  /** A one-line note for the account area ("Signed out..."). */
  notice: string | null;
  signIn(username: string, password: string): Promise<void>;
  /** Returns the recovery code to show once. */
  signUp(username: string, password: string): Promise<string>;
  recover(username: string, code: string, newPassword: string): Promise<string>;
  signOut(): Promise<void>;
  changePassword(password: string, newPassword: string): Promise<void>;
  deleteAccount(password: string): Promise<void>;
  sync(): void;
  /** After a reset or an import: the cloud copy becomes this save. */
  replace(save: SaveData): void;
}

/**
 * Accounts and cloud sync for the app. The save in localStorage stays the
 * main one: `apply` gets every merged save, and failures never stop play.
 */
export function useCloud(store: (KeyValueStore & { removeItem?(key: string): void }) | null, saveRef: { readonly current: SaveData }, apply: (next: SaveData) => void): Cloud {
  const api = useMemo(() => new Api(API_URL), []);
  const enabled = API_URL !== '';
  const [account, setAccountState] = useState<Account | null>(() => (enabled ? loadAccount(store) : null));
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [notice, setNotice] = useState<string | null>(null);
  const accountRef = useRef(account);
  // The caller passes a new function each render; keep the latest without restarting the sync effect.
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const running = useRef(false);
  const again = useRef(false);
  /** When the last sync finished (ms), and whether it failed. */
  const last = useRef({ at: 0, failed: false });

  const setAccount = useCallback(
    (a: Account | null) => {
      accountRef.current = a;
      setAccountState(a);
      saveAccount(store, a);
    },
    [store],
  );

  /** The session ended on the server (expired, or the password changed elsewhere). */
  const lost = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) {
        setAccount(null);
        setNotice(strings.account.expired);
        setStatus('idle');
        return true;
      }
      return false;
    },
    [setAccount],
  );

  const sync = useCallback(async () => {
    if (!accountRef.current) return;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    setStatus('syncing');
    try {
      // A few rounds at most: each one only adds what changed meanwhile.
      for (let round = 0; round < 3 && (round === 0 || again.current); round++) {
        again.current = false;
        const a = accountRef.current;
        if (!a) break;
        const merged = await api.sync(a.token, saveRef.current);
        // The player may have finished a level while the request ran: keep that too.
        const next = mergeSaves(saveRef.current, merged);
        if (!sameSave(next, saveRef.current)) applyRef.current(next);
        if (!sameSave(next, merged)) again.current = true;
      }
      // Then the leaderboard: best plays not sent yet (all of them the first time).
      const a = accountRef.current;
      if (a) {
        const plays = unsentPlays(store, a.username, [
          ...bestPlays(saveRef.current, LEVELS),
          ...golfPlays(saveRef.current, [utcDate(new Date()), addDays(utcDate(new Date()), -1)]),
        ]);
        // Also the finished-levels list, for the progress board (old versions count there too).
        const done = finishedLevels(saveRef.current, LEVELS);
        if (plays.length > 0 || doneChanged(store, a.username, done)) {
          for (let i = 0; i === 0 || i < plays.length; i += 100) {
            const part = plays.slice(i, i + 100);
            await api.submitScores(a.token, part, done);
            markSent(store, a.username, part, done);
          }
        }
      }
      setStatus('ok');
      last.current = { at: Date.now(), failed: false };
    } catch (e) {
      if (!lost(e)) setStatus(e instanceof ApiError && e.code === 'offline' ? 'offline' : 'error');
      last.current = { at: Date.now(), failed: true };
    } finally {
      running.current = false;
    }
  }, [api, saveRef, lost, store]);

  // Sync when the game opens, and when the player comes back to the tab.
  useEffect(() => {
    void sync();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void sync();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    // And on its own while the tab is open and the browser is online: no "sync now" button needed.
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      const wait = last.current.failed ? RETRY_EVERY_MS : SYNC_EVERY_MS;
      if (Date.now() - last.current.at >= wait) void sync();
    }, RETRY_EVERY_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
      window.clearInterval(timer);
    };
  }, [sync]);

  const started = useCallback(
    (a: Account) => {
      setAccount(a);
      setNotice(null);
      void sync();
    },
    [setAccount, sync],
  );

  return {
    enabled,
    api,
    account,
    status,
    notice,
    async signIn(username, password) {
      const r = await api.login(username, password);
      started({ username: r.username, token: r.token });
    },
    async signUp(username, password) {
      const r = await api.signup(username, password);
      started({ username: r.username, token: r.token });
      return r.recovery;
    },
    async recover(username, code, newPassword) {
      const r = await api.recover(username, code, newPassword);
      started({ username: r.username, token: r.token });
      return r.recovery;
    },
    async signOut() {
      const a = accountRef.current;
      setAccount(null);
      setStatus('idle');
      setNotice(strings.account.signedOut);
      // Signing out works offline too; the server session just expires.
      if (a) await api.logout(a.token).catch(() => undefined);
    },
    async changePassword(password, newPassword) {
      const a = accountRef.current;
      if (!a) return;
      try {
        await api.changePassword(a.token, password, newPassword);
      } catch (e) {
        lost(e);
        throw e;
      }
      setNotice(strings.account.passwordChanged);
    },
    async deleteAccount(password) {
      const a = accountRef.current;
      if (!a) return;
      try {
        await api.deleteAccount(a.token, password);
      } catch (e) {
        lost(e);
        throw e;
      }
      setAccount(null);
      setStatus('idle');
      setNotice(strings.account.deleted);
    },
    sync: () => void sync(),
    replace(save) {
      const a = accountRef.current;
      if (!a) return;
      setStatus('syncing');
      api.replace(a.token, save).then(
        () => setStatus('ok'),
        (e) => {
          if (!lost(e)) setStatus(e instanceof ApiError && e.code === 'offline' ? 'offline' : 'error');
        },
      );
    },
  };
}
