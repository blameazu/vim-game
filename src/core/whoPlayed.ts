import { mergeSaves } from './merge';
import { migrate, type KeyValueStore, type SaveData } from './storage';

/**
 * Who played in this browser, so an account never seems lost and two players on one computer
 * do not end up with each other's progress. Only names and saves already kept here; nothing is sent.
 */

type Store = (KeyValueStore & { removeItem?(key: string): void }) | null;

export const LAST_KEY = 'vim-path-coach/account-last';
export const OWNER_KEY = 'vim-path-coach/save-owner';
/** Written just before another player's save takes over: other open tabs start again instead of mixing the two. */
export const SWAP_KEY = 'vim-path-coach/save-swapped';
const parkedKey = (username: string) => `vim-path-coach/parked/${username}`;

export interface LastAccount {
  username: string;
  /** The server ended the session: the player did not sign out, so say it until they sign in again. */
  expired: boolean;
}

function read(store: Store, key: string): string | null {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(store: Store, key: string, value: string | null): void {
  try {
    if (value === null) store?.removeItem?.(key);
    else store?.setItem(key, value);
  } catch {
    // Only a help for next time.
  }
}

export function loadLast(store: Store): LastAccount | null {
  try {
    const v = JSON.parse(read(store, LAST_KEY) ?? 'null');
    return v && typeof v.username === 'string' ? { username: v.username, expired: v.expired === true } : null;
  } catch {
    return null;
  }
}

export const saveLast = (store: Store, last: LastAccount | null) => write(store, LAST_KEY, last && JSON.stringify(last));

/** The account the progress in this browser belongs to; null before the first sign-in. */
export const loadOwner = (store: Store) => read(store, OWNER_KEY);
export const saveOwner = (store: Store, username: string | null) => write(store, OWNER_KEY, username);

/**
 * Progress from before this player used an account here, not in their account yet. A reset of that account on another
 * device was never about it, so it must survive the first sync, which may come much later when the connection is bad.
 */
const joiningKey = (username: string) => `vim-path-coach/joining/${username}`;
export const isJoining = (store: Store, username: string) => read(store, joiningKey(username)) !== null;
export const setJoining = (store: Store, username: string, on: boolean) => write(store, joiningKey(username), on ? '1' : null);

export const hasProgress = (s: SaveData) => s.records.length > 0 || Object.keys(s.best).length > 0;

export function loadParked(store: Store, username: string): SaveData | null {
  try {
    const v = read(store, parkedKey(username));
    return v ? migrate(JSON.parse(v)) : null;
  } catch {
    return null;
  }
}

/** Put a player's progress aside until they sign in here again. False when the browser has no room for it. */
export function park(store: Store, username: string, save: SaveData): boolean {
  const before = loadParked(store, username);
  const text = JSON.stringify(before ? mergeSaves(before, save) : save);
  try {
    store?.setItem(parkedKey(username), text);
    return store?.getItem(parkedKey(username)) === text;
  } catch {
    return false;
  }
}

export const forgetParked = (store: Store, username: string) => write(store, parkedKey(username), null);
