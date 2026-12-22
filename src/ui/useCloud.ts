import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { API_URL, Api, ApiError, loadAccount, resetPending, saveAccount, sameSave, setResetPending, type Account } from '../core/cloud';
import { mergeSaves } from '../core/merge';
import type { KeyValueStore, SaveData } from '../core/storage';
import { strings } from '../i18n';
import { LEVELS } from '../levels';
import { PLAYS_PER_UPLOAD, bestPlays, doneChanged, finishedLevels, forgetSent, golfPlays, markSent, unsentPlays } from '../core/scores';
import { addDays, utcDate } from '../core/daily';

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'offline' | 'error';

/** While signed in and online: pull other devices' progress this often, and retry a failed sync sooner. */
export const SYNC_EVERY_MS = 60_000;
export const RETRY_EVERY_MS = 15_000;
/** After the leaderboard refused an upload (too many this hour): trying again at once only keeps it refusing. */
export const SCORES_WAIT_MS = 10 * 60_000;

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
  /** After a reset: the cloud copy becomes the save of this device, with no merge. */
  replace(): void;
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
  /** No leaderboard uploads before this time (ms). */
  const scoresFrom = useRef(0);
  /** Goes up with every reset: a sync that started before one must not bring the old progress back. */
  const resets = useRef(0);

  const setAccount = useCallback(
    (a: Account | null) => {
      accountRef.current = a;
      setAccountState(a);
      saveAccount(store, a);
    },
    [store],
  );

  /**
   * The session ended on the server (expired, or the password changed elsewhere). A wrong password is
   * a 401 too, but not this; nor is a late answer to a session the player already left.
   */
  const lost = useCallback(
    (e: unknown, token: string | undefined) => {
      if (e instanceof ApiError && e.code === 'unauthorized') {
        if (accountRef.current?.token !== token) return true;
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
    let token: string | undefined;
    try {
      // A few rounds at most: each one only adds what changed meanwhile.
      for (let round = 0; round < 3 && (round === 0 || again.current); round++) {
        again.current = false;
        const a: Account | null = accountRef.current;
        if (!a) break;
        token = a.token;
        const reset = resets.current;
        if (resetPending(store) === a.username) {
          await api.replace(a.token, saveRef.current);
          if (resets.current === reset) setResetPending(store, null);
        }
        const merged = await api.sync(a.token, saveRef.current);
        if (resets.current !== reset || accountRef.current?.token !== a.token) {
          again.current = true;
          continue;
        }
        // The player may have finished a level while the request ran: keep that too.
        const next = mergeSaves(saveRef.current, merged);
        if (!sameSave(next, saveRef.current)) applyRef.current(next);
        if (!sameSave(next, merged)) again.current = true;
      }
      // Then the leaderboard: best plays not sent yet (all of them the first time).
      const a = accountRef.current;
      if (a && Date.now() >= scoresFrom.current) {
        token = a.token;
        const plays = unsentPlays(store, a.username, [
          ...bestPlays(saveRef.current, LEVELS),
          ...golfPlays(saveRef.current, [utcDate(new Date()), addDays(utcDate(new Date()), -1)]),
        ]);
        // Also the finished-levels list, for the progress board (old versions count there too).
        const done = finishedLevels(saveRef.current, LEVELS);
        if (plays.length > 0 || doneChanged(store, a.username, done)) {
          try {
            for (let i = 0; i === 0 || i < plays.length; i += PLAYS_PER_UPLOAD) {
              const part = plays.slice(i, i + PLAYS_PER_UPLOAD);
              await api.submitScores(a.token, part, done);
              markSent(store, a.username, part, done);
            }
          } catch (e) {
            // The progress itself is saved by now. Only a lost connection or session concerns the sync.
            if (!(e instanceof ApiError) || e.code === 'offline' || e.code === 'unauthorized') throw e;
            scoresFrom.current = Date.now() + SCORES_WAIT_MS;
          }
        }
      }
      setStatus('ok');
      last.current = { at: Date.now(), failed: false };
    } catch (e) {
      if (!lost(e, token)) setStatus(e instanceof ApiError && e.code === 'offline' ? 'offline' : 'error');
      last.current = { at: Date.now(), failed: true };
    } finally {
      running.current = false;
      // Another account signed in while this ran, and its own sync had to wait.
      if (accountRef.current && accountRef.current.token !== token) window.setTimeout(() => void syncRef.current());
    }
  }, [api, saveRef, lost, store]);
  const syncRef = useRef(sync);
  syncRef.current = sync;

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
      forgetSent(store, r.username);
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
        lost(e, a.token);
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
        lost(e, a.token);
        throw e;
      }
      forgetSent(store, a.username);
      if (resetPending(store) === a.username) setResetPending(store, null);
      setAccount(null);
      setStatus('idle');
      setNotice(strings.account.deleted);
    },
    sync: () => void sync(),
    replace() {
      const a = accountRef.current;
      if (!a) return;
      resets.current++;
      // Remembered until it worked, so a reset made offline is not undone by the next sync.
      setResetPending(store, a.username);
      void sync();
    },
  };
}
