import type { StatEvent } from './anonStats';
import { migrate, type Growth, type KeyValueStore, type SaveData } from './storage';
import { knowingReset, mergeSaves } from './merge';
import type { ScorePlay } from './scores';
import type { EndlessSync } from './endlessMerge';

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
  /** The rank is null when too many players are ahead to count. */
  me: { keys: number; verified: boolean; rank: number | null } | null;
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

export type Fetch = typeof fetch;

interface RequestOptions {
  token?: string | undefined;
  body?: unknown;
  ifMatch?: number;
}

/**
 * A request without an answer after this long is given up: one that hangs would keep every later sync waiting
 * until the page is loaded again. Long enough for a save of a megabyte on a slow connection.
 */
export const REQUEST_MS = 60_000;

/** Boards seen this recently are shown again: a level and its result each show the same one. */
const BOARD_MS = 5 * 60_000;

export class Api {
  constructor(
    private base: string,
    private fetchFn: Fetch = (...a) => fetch(...a),
  ) {}

  /**
   * The account's save as this tab last saw it on the server, so that most syncs take one small request:
   * nothing new is a short answer, and a finished level goes up without downloading everything first.
   */
  private seen: { token: string; tag: string; version: number; save: string } | null = null;

  async request(method: string, path: string, opts: RequestOptions = {}): Promise<Record<string, any>> {
    return (await this.send(method, path, opts)).body;
  }

  private async send(method: string, path: string, opts: RequestOptions): Promise<{ body: Record<string, any>; tag: string }> {
    const headers: Record<string, string> = {};
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    if (opts.ifMatch !== undefined) headers['If-Match'] = `"${opts.ifMatch}"`;
    let res: Response;
    let body: Record<string, any> | null;
    const giveUp = new AbortController();
    const timer = setTimeout(() => giveUp.abort(), REQUEST_MS);
    try {
      res = await this.fetchFn(this.base + path, { method, headers, signal: giveUp.signal, ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}) });
      body = await res.json().catch(() => null);
    } catch {
      throw new ApiError(0, 'offline');
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new ApiError(res.status, typeof body?.error === 'string' ? body.error : 'server', body ?? {});
    // The server always answers with an object: without one, the connection broke halfway.
    if (!body) throw new ApiError(0, 'offline');
    return { body, tag: (res.headers.get('ETag') ?? '').replace(/^W\/|"/g, '') };
  }

  /**
   * Requests about an account that got no answer. The server may have done them, and then refuses the same one the
   * next time: the name is taken (by this player), the recovery code or the old password is no longer right.
   * So after such a refusal `otherwise` looks whether it was done.
   */
  private unanswered = new Set<string>();
  private async once<T>(what: readonly string[], refusal: string, work: () => Promise<T>, otherwise: () => Promise<T>): Promise<T> {
    const key = JSON.stringify(what);
    let answer: T;
    try {
      answer = await work();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      if (code === 'offline') this.unanswered.add(key);
      if (code !== refusal || !this.unanswered.has(key)) throw e;
      answer = await otherwise().catch((e2: unknown) => {
        throw e2 instanceof ApiError && e2.code === 'badLogin' ? e : e2;
      });
    }
    this.unanswered.delete(key);
    return answer;
  }
  /** Into an account that this password opens, with a new recovery code: nobody saw the last one. */
  private async loginWithCode(username: string, password: string) {
    const r = await this.login(username, password);
    return { ...r, ...(await this.newRecovery(r.token, password)) };
  }

  signup(username: string, password: string) {
    return this.once(
      ['signup', username, password],
      'usernameTaken',
      () => this.request('POST', '/signup', { body: { username, password } }) as Promise<{ token: string; username: string; recovery: string }>,
      () => this.loginWithCode(username, password),
    );
  }
  login(username: string, password: string) {
    return this.request('POST', '/login', { body: { username, password } }) as Promise<{ token: string; username: string }>;
  }
  logout(token: string) {
    return this.request('POST', '/logout', { token });
  }
  changePassword(token: string, password: string, newPassword: string) {
    const change = (from: string) => this.request('POST', '/password', { token, body: { password: from, newPassword } });
    return this.once(['password', token, newPassword], 'badLogin', () => change(password), () => change(newPassword));
  }
  newRecovery(token: string, password: string) {
    return this.request('POST', '/password', { token, body: { password, newRecovery: true } }) as Promise<{ recovery: string }>;
  }
  recover(username: string, recovery: string, newPassword: string) {
    return this.once(
      ['recover', username, newPassword],
      'badRecovery',
      () => this.request('POST', '/password', { body: { username, recovery, newPassword } }) as Promise<{ token: string; username: string; recovery: string }>,
      () => this.loginWithCode(username, newPassword),
    );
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
  private boards = new Map<string, { until: number; board: Promise<LevelBoard> }>();
  levelBoard(level: string, token?: string): Promise<LevelBoard> {
    const key = `${level} ${token ?? ''}`;
    const have = this.boards.get(key);
    if (have && have.until > Date.now()) return have.board;
    const board = this.request('GET', `/leaderboard/${encodeURIComponent(level)}`, { token }) as Promise<LevelBoard>;
    this.boards.set(key, { until: Date.now() + BOARD_MS, board });
    board.catch(() => this.boards.delete(key));
    return board;
  }
  progressBoard(token?: string) {
    return this.request('GET', '/leaderboard', { token }) as Promise<ProgressBoard>;
  }

  /**
   * Merge this device's save with the cloud copy and upload the result.
   * Another device writing in between makes the upload fail with a conflict:
   * then download, merge and try again. Endless practice (stage 71) travels next to the save.
   * `joining`: this progress is new to the account, so the account's last reset does not apply to it.
   */
  async sync(token: string, local: SaveData, endless?: EndlessSync, joining = false): Promise<SaveData> {
    let known = this.seen?.token === token ? this.seen : null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const got = known ? { version: known.version, save: JSON.parse(known.save) } : await this.download(token);
      const remote = got.save ? migrate(got.save) : null;
      const merged = remote ? mergeSaves(joining ? knowingReset(local, remote.reset) : local, remote) : local;
      const before: unknown = got.save?.endless;
      const practice = endless ? endless.upload(before, merged.reset?.at, joining) : before;
      if (remote && sameSave(merged, remote) && equal(practice, before)) {
        // Nothing to send. Compared with an earlier copy, ask whether another device sent something since.
        if (!known || (await this.unchanged(token, known.tag))) return merged;
        known = this.seen;
        continue;
      }
      const put = async (extra: unknown) => {
        const body = extra ? { ...merged, endless: extra } : merged;
        this.seen = null;
        const { body: answer, tag } = await this.send('PUT', '/save', { token, body, ifMatch: Number(got.version) || 0 });
        if (tag) this.seen = { token, tag, version: Number(answer.version), save: JSON.stringify(body) };
      };
      try {
        await put(practice).catch((e: unknown) => {
          // No room for more practice in the account: the levels still go in, and the practice stays on this device.
          if (!(e instanceof ApiError) || e.code !== 'tooLarge' || practice === before) throw e;
          return put(before);
        });
        return merged;
      } catch (e) {
        if (!(e instanceof ApiError && e.code === 'conflict')) throw e;
        known = null;
      }
    }
    throw new ApiError(409, 'conflict');
  }

  /** The save on the server, kept as `seen`. */
  private async download(token: string, have?: string): Promise<Record<string, any>> {
    const { body, tag } = await this.send('GET', have ? `/save?have=${encodeURIComponent(have)}` : '/save', { token });
    if (!body.same) this.seen = tag && body.save ? { token, tag, version: Number(body.version), save: JSON.stringify(body.save) } : null;
    return body;
  }

  /** Is the copy with this tag still the newest? If not, the new one is in `seen` (or nothing is, when it is gone). */
  private async unchanged(token: string, tag: string): Promise<boolean> {
    return (await this.download(token, tag)).same === true;
  }
}

/** Equal saves, ignoring the order of growth lists: they are sets, and their order differs between devices. */
export function sameSave(a: SaveData, b: SaveData): boolean {
  return equal({ ...a, growth: null }, { ...b, growth: null }) && equal(setsSorted(a.growth), setsSorted(b.growth));
}

function setsSorted(g: Growth): Growth {
  const sorted = (x: readonly string[]) => [...x].sort();
  return {
    ...g,
    dailies: sorted(g.dailies),
    reviews: sorted(g.reviews),
    achieved: sorted(g.achieved),
    quests: sorted(g.quests),
    uses: Object.fromEntries(Object.entries(g.uses).map(([k, v]) => [k, sorted(v)])),
  };
}

/**
 * Equal once stored as JSON, whatever the order of the fields; a field that is undefined is not there. It compares
 * the values themselves: writing out two saves with a year of plays stopped a slow computer for half a second.
 */
export function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return JSON.stringify(a) === JSON.stringify(b);
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => equal(x, b[i]));
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  for (const k in x) if (!equal(x[k], y[k])) return false;
  for (const k in y) if (y[k] !== undefined && x[k] === undefined) return false;
  return true;
}
