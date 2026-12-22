import type { StatEvent } from './anonStats';
import { migrate, type KeyValueStore, type SaveData } from './storage';
import { mergeSaves } from './merge';
import type { ScorePlay } from './scores';

/**
 * Client for the account and cloud-save server (stage 7). The game works the
 * same without it: localStorage stays the main save, and the cloud copy is
 * merged in when the player is signed in.
 */

export const ACCOUNT_KEY = 'vim-path-coach/account';

/** The API address from the build (VITE_API_URL). Empty: no accounts, no feedback form. */
export const API_URL: string = (import.meta.env?.VITE_API_URL ?? '').replace(/\/+$/, '');

export interface LevelBoard {
  level: string;
  version: number;
  rows: { username: string; keys: number; verified: boolean; at: number }[];
  me: { keys: number; verified: boolean; rank: number } | null;
}

export interface ProgressBoard {
  total: number;
  rows: { username: string; done: number; furthest: string | null }[];
  /** The signed-in name, if any. */
  me: string | null;
}

export interface Account {
  username: string;
  token: string;
}

export function loadAccount(store: KeyValueStore | null): Account | null {
  try {
    const v = JSON.parse(store?.getItem(ACCOUNT_KEY) ?? 'null');
    return v && typeof v.username === 'string' && typeof v.token === 'string' ? { username: v.username, token: v.token } : null;
  } catch {
    return null;
  }
}

export function saveAccount(store: (KeyValueStore & { removeItem?(key: string): void }) | null, account: Account | null): void {
  try {
    if (account) store?.setItem(ACCOUNT_KEY, JSON.stringify(account));
    else store?.removeItem?.(ACCOUNT_KEY);
  } catch {
    // The account only lasts this visit.
  }
}

/** A failed request: `code` is the server's error ("badLogin", "usernameTaken"...), or "offline". */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public body: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

/** A reset that has not reached the server yet: the account whose cloud copy must be replaced, not merged. */
const RESET_KEY = 'vim-path-coach/reset-pending';

export function resetPending(store: KeyValueStore | null): string | null {
  try {
    return store?.getItem(RESET_KEY) || null;
  } catch {
    return null;
  }
}

export function setResetPending(store: KeyValueStore | null, username: string | null): void {
  try {
    store?.setItem(RESET_KEY, username ?? '');
  } catch {
    // The reset still goes up now, if the server can be reached.
  }
}

export type Fetch = typeof fetch;

export class Api {
  constructor(
    private base: string,
    private fetchFn: Fetch = (...a) => fetch(...a),
  ) {}

  async request(method: string, path: string, opts: { token?: string | undefined; body?: unknown; ifMatch?: number } = {}): Promise<Record<string, any>> {
    const headers: Record<string, string> = {};
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    if (opts.ifMatch !== undefined) headers['If-Match'] = `"${opts.ifMatch}"`;
    let res: Response;
    try {
      res = await this.fetchFn(this.base + path, { method, headers, ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}) });
    } catch {
      throw new ApiError(0, 'offline');
    }
    const body = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok) throw new ApiError(res.status, typeof body.error === 'string' ? body.error : 'server', body);
    return body;
  }

  signup(username: string, password: string) {
    return this.request('POST', '/signup', { body: { username, password } }) as Promise<{ token: string; username: string; recovery: string }>;
  }
  login(username: string, password: string) {
    return this.request('POST', '/login', { body: { username, password } }) as Promise<{ token: string; username: string }>;
  }
  logout(token: string) {
    return this.request('POST', '/logout', { token });
  }
  changePassword(token: string, password: string, newPassword: string) {
    return this.request('POST', '/password', { token, body: { password, newPassword } });
  }
  recover(username: string, recovery: string, newPassword: string) {
    return this.request('POST', '/password', { body: { username, recovery, newPassword } }) as Promise<{ token: string; username: string; recovery: string }>;
  }
  deleteAccount(token: string, password: string) {
    return this.request('DELETE', '/account', { token, body: { password } });
  }
  feedback(token: string | undefined, f: { kind: string; message: string; level?: string; lang?: string }) {
    return this.request('POST', '/feedback', { token, body: f });
  }
  submitScores(token: string, scores: readonly ScorePlay[], done?: readonly string[]) {
    return this.request('POST', '/scores', { token, body: done ? { scores, done } : { scores } }) as Promise<{ verified: string[]; unverified: string[]; rejected: string[]; old: string[] }>;
  }
  /** Anonymous: no token, even when signed in. */
  sendStats(events: readonly StatEvent[]) {
    return this.request('POST', '/stats', { body: { events } });
  }
  levelBoard(level: string, token?: string) {
    return this.request('GET', `/leaderboard/${encodeURIComponent(level)}`, { token }) as Promise<LevelBoard>;
  }
  progressBoard(token?: string) {
    return this.request('GET', '/leaderboard', { token }) as Promise<ProgressBoard>;
  }

  /**
   * Merge this device's save with the cloud copy and upload the result.
   * Another device writing in between makes the upload fail with a conflict:
   * then download, merge and try again.
   */
  async sync(token: string, local: SaveData): Promise<SaveData> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const got = await this.request('GET', '/save', { token });
      const remote = got.save ? migrate(got.save) : null;
      const merged = remote ? mergeSaves(local, remote) : local;
      if (remote && sameSave(merged, remote)) return merged;
      try {
        await this.request('PUT', '/save', { token, body: merged, ifMatch: Number(got.version) || 0 });
        return merged;
      } catch (e) {
        if (!(e instanceof ApiError && e.code === 'conflict')) throw e;
      }
    }
    throw new ApiError(409, 'conflict');
  }

  /** Make the cloud copy this save, with no merge: after "reset progress" or an import. */
  async replace(token: string, save: SaveData): Promise<void> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const got = await this.request('GET', '/save', { token });
      try {
        await this.request('PUT', '/save', { token, body: save, ifMatch: Number(got.version) || 0 });
        return;
      } catch (e) {
        if (!(e instanceof ApiError && e.code === 'conflict')) throw e;
      }
    }
    throw new ApiError(409, 'conflict');
  }
}

/** Equal saves, ignoring the order of growth lists. */
export function sameSave(a: SaveData, b: SaveData): boolean {
  return canonical(setsSorted(a)) === canonical(setsSorted(b));
}

/** Growth lists are sets: their order differs between devices and does not matter. */
function setsSorted(s: SaveData): SaveData {
  const g = s.growth;
  const sorted = (x: readonly string[]) => [...x].sort();
  return {
    ...s,
    growth: {
      ...g,
      dailies: sorted(g.dailies),
      reviews: sorted(g.reviews),
      achieved: sorted(g.achieved),
      quests: sorted(g.quests),
      uses: Object.fromEntries(Object.entries(g.uses).map(([k, v]) => [k, sorted(v)])),
    },
  };
}

/** JSON with object keys sorted, so two equal values give the same text. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
    return `{${entries
      .sort(([x], [y]) => (x < y ? -1 : 1))
      .map(([k, x]) => `${JSON.stringify(k)}:${canonical(x)}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}
