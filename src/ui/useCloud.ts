import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ACCOUNT_KEY, API_URL, Api, ApiError, loadAccount, saveAccount, sameSave, type Account } from '../core/cloud';
import { knowingReset, mergeSaves, withoutReset } from '../core/merge';
import type { KeyValueStore, SaveData } from '../core/storage';
import { strings } from '../i18n';
import { LEVELS } from '../levels/outline';
import { PLAYS_PER_UPLOAD, bestPlays, doneChanged, finishedLevels, forgetSent, golfPlays, markSent, unsentPlays } from '../core/scores';
import { addDays, utcDate } from '../core/daily';
import { SWAP_KEY, forgetParked, hasProgress, isJoining, loadLast, loadOwner, loadParked, park, saveLast, saveOwner, setJoining, type LastAccount } from '../core/whoPlayed';
import { emptySave } from '../core/storage';
import { loadEndless } from '../core/endlessSync';

/** Only players with an account need it, so the home screen does not wait for it. */
const loadMerge = () => import('../core/endlessMerge');
type Merge = Awaited<ReturnType<typeof loadMerge>>;

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'offline' | 'error';

/**
 * While signed in and online: pull other devices' progress this often, and retry a failed sync sooner.
 * Each time in a row that brings nothing new, or fails, the next wait is twice as long, up to `LONGEST_WAIT_MS`:
 * an open tab would otherwise use up the server's daily requests, most of all while it is in trouble.
 * Finishing a level, coming back to the tab or to the internet always syncs at once.
 */
export const SYNC_EVERY_MS = 60_000;
export const RETRY_EVERY_MS = 15_000;
export const LONGEST_WAIT_MS = 5 * 60_000;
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
  /** The account last used in this browser, and whether the server ended its session. */
  last: LastAccount | null;
  /** Signed in as `username`, but the progress in this browser is another player's: `choose` says what to do with it. */
  mixed: { username: string; owner: string; done: number; rounds: number } | null;
  /** Bring the progress in this browser along (true), or put it aside for its owner (false). False when there is no room for that. */
  choose(bring: boolean): boolean;
  signIn(username: string, password: string): Promise<void>;
  /** Returns the recovery code to show once. */
  signUp(username: string, password: string): Promise<string>;
  recover(username: string, code: string, newPassword: string): Promise<string>;
  /** Replace a lost recovery code; returns the new one to show once. */
  newRecovery(password: string): Promise<string>;
  signOut(): Promise<void>;
  changePassword(password: string, newPassword: string): Promise<void>;
  deleteAccount(password: string): Promise<void>;
  sync(): void;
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
  const [lastAccount, setLastState] = useState<LastAccount | null>(() => loadLast(store));
  const setLast = useCallback(
    (l: LastAccount | null) => {
      setLastState(l);
      saveLast(store, l);
    },
    [store],
  );
  const [waiting, setWaiting] = useState<{ account: Account; owner: string } | null>(null);
  /** Levels finished before signing in: after the first sync, say what the account brought. */
  const doneBefore = useRef<number | null>(null);
  const accountRef = useRef(account);
  // The caller passes a new function each render; keep the latest without restarting the sync effect.
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const merge = useRef<Merge | null>(null);
  const ready = useCallback(async () => {
    merge.current ??= await loadMerge().catch(() => null);
  }, []);
  const running = useRef(false);
  const again = useRef(false);
  /** When the last sync finished (ms), whether it failed, and how long to wait for the next. */
  const last = useRef({ at: 0, failed: false, wait: SYNC_EVERY_MS });
  /** No leaderboard uploads before this time (ms). */
  const scoresFrom = useRef(0);

  const setAccount = useCallback(
    (a: Account | null) => {
      accountRef.current = a;
      setAccountState(a);
      saveAccount(store, a);
    },
    [store],
  );

  /** Take over the account another tab wrote, without writing it again. */
  const adopt = useCallback(
    (a: Account | null) => {
      accountRef.current = a;
      setAccountState(a);
      setLastState(loadLast(store));
      setWaiting(null);
      setNotice(null);
      setStatus('idle');
    },
    [store],
  );

  /** The session of an account whose deletion got no answer. */
  const deleting = useRef<string | null>(null);
  const deleted = useCallback(
    (username: string) => {
      deleting.current = null;
      forgetSent(store, username);
      // The progress here belongs to nobody's account now: the next one takes it without a question.
      saveOwner(store, null);
      setLast(null);
      setAccount(null);
      setStatus('idle');
      setNotice(strings.account.deleted);
    },
    [setAccount, setLast, store],
  );

  /**
   * The session ended on the server (expired, or the password changed elsewhere). A wrong password is
   * a 401 too, but not this; nor is a late answer to a session the player already left.
   */
  const lost = useCallback(
    (e: unknown, token: string | undefined) => {
      if (e instanceof ApiError && e.code === 'unauthorized') {
        if (accountRef.current?.token !== token) return true;
        // Another tab signed in again meanwhile: only this tab's session is over, so go on with the new one.
        const stored = loadAccount(store);
        if (stored && stored.token !== token) {
          adopt(stored);
          window.setTimeout(() => void syncRef.current());
          return true;
        }
        // It was deleted after all, only the answer got lost.
        if (accountRef.current && token && deleting.current === token) {
          deleted(accountRef.current.username);
          return true;
        }
        setLast(accountRef.current ? { username: accountRef.current.username, expired: true } : null);
        setAccount(null);
        setStatus('idle');
        return true;
      }
      return false;
    },
    [adopt, deleted, setAccount, setLast, store],
  );

  /** Another player's progress took over in another tab, and this one is about to start again: send nothing more. */
  const swapped = useRef(false);
  /** `auto`: on the clock, not because the player did something. */
  const sync = useCallback(async (auto = false) => {
    if (!accountRef.current || swapped.current) return;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    setStatus('syncing');
    let token: string | undefined;
    let takenBack = false;
    let news = false;
    try {
      // A few rounds at most: each one only adds what changed meanwhile.
      for (let round = 0; round < 3 && (round === 0 || again.current); round++) {
        again.current = false;
        const a: Account | null = accountRef.current;
        if (!a) break;
        token = a.token;
        // Progress reset while signed out, or in another account, must not empty this one.
        const mine = () => withoutReset(saveRef.current, a.username);
        // Without it (a new version came out while this tab was open) the levels still sync.
        await ready();
        // Practice this player left here while someone else was signed in.
        takenBack = merge.current?.unparkEndless(store, a.username) ?? false;
        const endless = merge.current?.endlessSync(store);
        const joining = isJoining(store, a.username);
        const merged = await api.sync(a.token, mine(), endless, joining);
        // The account is still there: whatever ends this session later, it was not that deletion.
        if (deleting.current === a.token) deleting.current = null;
        if (accountRef.current?.token !== a.token) {
          again.current = true;
          continue;
        }
        // Another player's practice may be in this browser by now.
        if (swapped.current) break;
        endless?.done();
        // The player may have finished a level while the request ran: keep that too.
        const next = mergeSaves(joining ? knowingReset(mine(), merged.reset) : mine(), merged);
        if (!sameSave(next, saveRef.current)) {
          news = true;
          applyRef.current(next);
        }
        if (!sameSave(next, merged)) again.current = true;
      }
      // Then the leaderboard: best plays not sent yet (all of them the first time).
      const a = accountRef.current;
      if (a && a.token === token) {
        // Safe in the account now.
        saveOwner(store, a.username);
        setJoining(store, a.username, false);
        forgetParked(store, a.username);
        if (takenBack) merge.current?.forgetParkedEndless(store, a.username);
        if (doneBefore.current !== null) {
          const added = finishedLevels(saveRef.current, LEVELS).length - doneBefore.current;
          doneBefore.current = null;
          if (added > 0) setNotice(strings.account.brought(added));
        }
      }
      if (a && Date.now() >= scoresFrom.current) {
        token = a.token;
        const today = utcDate(new Date());
        const plays = unsentPlays(store, a.username, [...bestPlays(saveRef.current, LEVELS), ...golfPlays(saveRef.current, [today, addDays(today, -1)])], today);
        // Also the finished-levels list, for the progress board (old versions count there too).
        const done = finishedLevels(saveRef.current, LEVELS);
        if (plays.length > 0 || doneChanged(store, a.username, done)) {
          try {
            let list: string[] | undefined = done;
            for (let i = 0; i === 0 || i < plays.length; i += PLAYS_PER_UPLOAD) {
              const part = plays.slice(i, i + PLAYS_PER_UPLOAD);
              const answer = await api.submitScores(a.token, part, list).catch((e: unknown) => {
                // A server older than the game refuses a list longer than the levels it knows: the plays still count.
                if (!list || !(e instanceof ApiError) || e.code !== 'badRequest') throw e;
                list = undefined;
                return api.submitScores(a.token, part);
              });
              markSent(store, a.username, part, new Set([...answer.verified, ...answer.unverified]), today, done);
            }
          } catch (e) {
            // The progress itself is saved by now. Only a lost connection or session concerns the sync.
            if (!(e instanceof ApiError) || e.code === 'offline' || e.code === 'unauthorized') throw e;
            scoresFrom.current = Date.now() + SCORES_WAIT_MS;
          }
        }
      }
      setStatus('ok');
      const quiet = auto && !news && !last.current.failed;
      last.current = { at: Date.now(), failed: false, wait: quiet ? Math.min(last.current.wait * 2, LONGEST_WAIT_MS) : SYNC_EVERY_MS };
    } catch (e) {
      if (!lost(e, token)) setStatus(e instanceof ApiError && e.code === 'offline' ? 'offline' : 'error');
      last.current = { at: Date.now(), failed: true, wait: last.current.failed ? Math.min(last.current.wait * 2, LONGEST_WAIT_MS) : RETRY_EVERY_MS };
    } finally {
      running.current = false;
      // Another account signed in while this ran, and its own sync had to wait.
      if (accountRef.current && accountRef.current.token !== token) window.setTimeout(() => void syncRef.current());
    }
  }, [api, saveRef, lost, store, ready]);
  const syncRef = useRef(sync);
  syncRef.current = sync;

  // Signed in before the game kept track of whose progress is here: it is this account's.
  useEffect(() => {
    if (accountRef.current && !loadOwner(store)) saveOwner(store, accountRef.current.username);
  }, [store]);
  // Another tab signed in or out: every tab is the same player.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SWAP_KEY) swapped.current = true;
      if (e.key !== ACCOUNT_KEY || !enabled || swapped.current) return;
      const a = loadAccount(store);
      if (a?.token === accountRef.current?.token) return;
      adopt(a);
      if (a) void syncRef.current();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [store, enabled, adopt]);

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
      if (Date.now() - last.current.at >= last.current.wait) void sync(true);
    }, RETRY_EVERY_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
      window.clearInterval(timer);
    };
  }, [sync]);

  const started = useCallback(
    (a: Account) => {
      setWaiting(null);
      doneBefore.current = finishedLevels(saveRef.current, LEVELS).length;
      if (loadOwner(store) !== a.username && (hasProgress(saveRef.current) || loadEndless(store).all.totalRounds > 0)) setJoining(store, a.username, true);
      // Progress this player left here while someone else was signed in.
      const parked = loadParked(store, a.username);
      // A reset made by the other player since then is not about it.
      if (parked) applyRef.current(mergeSaves(withoutReset(saveRef.current, a.username), parked));
      saveOwner(store, a.username);
      setLast({ username: a.username, expired: false });
      setAccount(a);
      setNotice(null);
      void sync();
    },
    [setAccount, setLast, sync, store, saveRef],
  );
  /** Start at once, or ask first when the progress in this browser came from another account. */
  const enter = (a: Account) => {
    const owner = loadOwner(store);
    if (owner && owner !== a.username && (hasProgress(saveRef.current) || loadEndless(store).all.totalRounds > 0)) setWaiting({ account: a, owner });
    else started(a);
  };

  return {
    enabled,
    api,
    account,
    status,
    notice,
    last: lastAccount,
    mixed: waiting && { username: waiting.account.username, owner: waiting.owner, done: finishedLevels(saveRef.current, LEVELS).length, rounds: loadEndless(store).all.totalRounds },
    choose(bring) {
      if (!waiting) return true;
      if (!bring) {
        if (!merge.current?.parkEndless(store, waiting.owner) || !park(store, waiting.owner, saveRef.current)) return false;
        merge.current.clearEndless(store);
        try {
          store?.setItem(SWAP_KEY, String(Date.now()));
        } catch {
          // Other tabs, if any, notice at their next start.
        }
        applyRef.current(emptySave());
      }
      started(waiting.account);
      return true;
    },
    async signIn(username, password) {
      const [r] = await Promise.all([api.login(username, password), ready()]);
      enter({ username: r.username, token: r.token });
    },
    async signUp(username, password) {
      const [r] = await Promise.all([api.signup(username, password), ready()]);
      forgetSent(store, r.username);
      enter({ username: r.username, token: r.token });
      return r.recovery;
    },
    async recover(username, code, newPassword) {
      const [r] = await Promise.all([api.recover(username, code, newPassword), ready()]);
      enter({ username: r.username, token: r.token });
      return r.recovery;
    },
    async newRecovery(password) {
      const a = accountRef.current;
      if (!a) throw new ApiError(401, 'unauthorized');
      try {
        return (await api.newRecovery(a.token, password)).recovery;
      } catch (e) {
        lost(e, a.token);
        throw e;
      }
    },
    async signOut() {
      const a = accountRef.current;
      if (a) setLast({ username: a.username, expired: false });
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
        if (e instanceof ApiError && e.code === 'offline') deleting.current = a.token;
        const again = deleting.current === a.token;
        if (lost(e, a.token) && again) return;
        throw e;
      }
      deleted(a.username);
    },
    sync: () => void sync(),
  };
}
