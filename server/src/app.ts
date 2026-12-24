import { RANKS, type LevelStats, type Score, type Store } from './store';
import { LEVELS } from '../../src/levels';
import { checkScore } from '../../src/core/verify';
import { golfDate, golfForDate } from '../../src/levels/golf';
import type { Level } from '../../src/core/types';
import { addressKey, type BoardCache, type BurstLimit } from './limits';
import { isCommonPassword } from './passwords';
import { hashSecret, newRecoveryCode, newToken, normalizeCode, sha256, verifySecret } from './crypto';

/**
 * The account and cloud-save API (stage 7). The server only stores a save as
 * JSON with a version number: the game merges saves itself.
 */

export interface Config {
  /** Origins allowed to call the API (the game's address and local development). */
  origins: readonly string[];
  /** PBKDF2 iterations for passwords and recovery codes. */
  iterations: number;
  /** Secret for reading feedback (GET /feedback). Unset: nobody can read it through the API. */
  adminToken?: string;
  /** Counts requests in memory, before any database query. Unset: no such limit. */
  burst?: BurstLimit;
  /** Keeps boards for a short while. Unset: every look asks the database. */
  boards?: BoardCache;
  now?: () => number;
}

export const LIMITS = {
  /** D1 rows hold 2 MB. */
  saveBytes: 1_900_000,
  /** Requests without a save or scores. */
  bodyBytes: 20_000,
  sessionDays: 180,
  /** Wrong passwords for one username from one address, so a stranger alone cannot lock a player out. */
  loginFails: 10,
  /** Wrong passwords for one username from everywhere, before it is locked for a while. */
  loginFailsAll: 30,
  failWindowMs: 15 * 60_000,
  lockMs: 15 * 60_000,
  /** Per IP: sign-ups per hour, and logins or resets per 15 minutes. */
  signupsPerHour: 5,
  signupTriesPerHour: 30,
  signupsPerDay: 20,
  loginsPer15Min: 30,
  feedbackPerHour: 5,
  feedbackChars: 2000,
  /** Score uploads per player per hour (counted in memory), plays per upload, and upload size. */
  scoresPerHour: 60,
  scoresPerRequest: 100,
  scoreBytes: 200_000,
  boardSize: 20,
  progressSize: 100,
  /** Anonymous stats: uploads per IP per hour, events per upload. */
  statsPerHour: 30,
  statsPerRequest: 100,
  /** Per minute, counted in memory (see BurstLimit): requests per address, and saves per player. */
  requestsPerMinute: 300,
  savesPerMinute: 30,
  /**
   * How often one account may ever save: this many, and more for each day since it was made. The save's own
   * version number counts them, so it costs nothing. It keeps one person from using up the day's writes for everyone.
   */
  savesAtFirst: 1000,
  savesPerDay: 500,
  /**
   * The free plan's database holds 500 MB. From here on a save may still be replaced or start small, but a large
   * one may hardly grow, so that a few accounts cannot take the room everyone else needs.
   */
  tightBytes: 400_000_000,
  tightSaveBytes: 300_000,
  tightGrowth: 20_000,
} as const;

/** Only the main path is ranked: everyone plays the same levels in the same order. */
const MAIN = new Map<string, { level: Level; index: number; place: number }>();
/**
 * How far a player is, is stored as a place in this list. It leaves out the stops and the other
 * levels that were added between older ones: every stored place after them would suddenly mean an earlier level.
 * A new level that is not at the end of the path belongs in ADDED_BETWEEN.
 */
const ADDED_BETWEEN: ReadonlySet<string> = new Set(['edit-redo', 'obj-brackets', 'obj-tick', 'jump-typing', 'jump-changes', 'insert-restart']);
const hasPlace = (l: Level) => !l.stop && !ADDED_BETWEEN.has(l.id);
const PLACES = LEVELS.filter(hasPlace);
{
  let place = -1;
  LEVELS.forEach((level, index) => {
    if (hasPlace(level)) place++;
    // One without a place counts as the level before it.
    MAIN.set(level.id, { level, index, place });
  });
}

const HOUR = 3_600_000;
const DAY = 86_400_000;
/** A recovery code is 100 random bits: nobody can guess it, so it does not need the slow hash a password needs. */
const CODE_ITERATIONS = 1000;
export const USERNAME = /^[a-z0-9_]{3,20}$/;
export const MIN_PASSWORD = 8;
const MAX_PASSWORD = 200;

type Json = Record<string, unknown>;

class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    public extra: Json = {},
  ) {
    super(code);
  }
}

const fail = (status: number, code: string, extra: Json = {}): never => {
  throw new HttpError(status, code, extra);
};

export async function handle(req: Request, store: Store, config: Config): Promise<Response> {
  const origin = req.headers.get('Origin');
  const cors: Record<string, string> =
    origin && config.origins.includes(origin)
      ? {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-Match',
          'Access-Control-Expose-Headers': 'ETag',
          'Access-Control-Max-Age': '86400',
          Vary: 'Origin',
        }
      : { Vary: 'Origin' };
  /** `body` can be finished JSON text. */
  const json = (status: number, body: Json | string, headers: Record<string, string> = {}) =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...cors, ...headers } });

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  // Browsers on other sites may not use the API.
  if (origin && !config.origins.includes(origin)) return json(403, { error: 'origin' });

  const route = `${req.method} ${new URL(req.url).pathname.replace(/\/+$/, '') || '/'}`;
  try {
    const now = (config.now ?? Date.now)();
    const ip = addressKey(req.headers.get('CF-Connecting-IP') ?? 'local');
    if (config.burst && !config.burst.take(`all|${ip}`, now, LIMITS.requestsPerMinute)) fail(429, 'rateLimited');
    const api = new Api(store, config, now, ip);
    switch (route) {
      case 'GET /':
        return json(200, { ok: true });
      case 'POST /signup':
        return json(200, await api.signup(await body(req)));
      case 'POST /login':
        return json(200, await api.login(await body(req)));
      case 'POST /logout':
        await api.logout(req);
        return json(200, {});
      case 'POST /password':
        return json(200, await api.password(req, await body(req)));
      case 'DELETE /account':
        await api.deleteAccount(req, await body(req));
        return json(200, {});
      case 'POST /feedback':
        await api.feedback(req, await body(req));
        return json(200, {});
      case 'GET /feedback':
        return json(200, await api.readFeedback(req));
      case 'GET /save': {
        const s = await api.getSave(req);
        return json(200, s.text, { ETag: `"${s.tag}"` });
      }
      case 'PUT /save': {
        const s = await api.putSave(req);
        return json(200, { version: s.version }, { ETag: `"${s.tag}"` });
      }
      case 'POST /scores':
        return json(200, await api.postScores(req));
      case 'GET /leaderboard':
        return json(200, await api.progressBoard(req));
      case 'POST /stats':
        return json(200, await api.postStats(await body(req)));
      case 'GET /stats':
        return json(200, await api.readStats(req));
      default:
        if (route.startsWith('GET /leaderboard/')) return json(200, await api.levelBoard(req, decodeURIComponent(route.slice('GET /leaderboard/'.length))));
        return json(404, { error: 'notFound' });
    }
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.code, ...e.extra });
    // A broken % code in the address.
    if (e instanceof URIError) return json(400, { error: 'badRequest' });
    // For `wrangler tail`. Only the route and the error: no body, token, address or name.
    console.error('request failed', route.slice(0, 100), e instanceof Error ? `${e.name}: ${e.message}` : 'unknown');
    return json(500, { error: 'server' });
  }
}

/** The body as text, up to `max` bytes. Stops reading there: the length header can be missing or wrong. */
async function readText(req: Request, max: number): Promise<string> {
  if (Number(req.headers.get('Content-Length') ?? 0) > max) fail(413, 'tooLarge');
  if (!req.body) return '';
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    bytes += value.byteLength;
    if (bytes > max) {
      await reader.cancel().catch(() => undefined);
      fail(413, 'tooLarge');
    }
    text += decoder.decode(value, { stream: true });
  }
}

async function body(req: Request): Promise<Json> {
  try {
    const v = JSON.parse(await readText(req, LIMITS.bodyBytes));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : fail(400, 'badRequest');
  } catch (e) {
    if (e instanceof HttpError) throw e;
    return fail(400, 'badRequest');
  }
}

const str = (b: Json, k: string): string => {
  const v = b[k];
  return typeof v === 'string' ? v : fail(400, 'badRequest', { field: k });
};

/** Without control characters: feedback is read in a terminal, where they could move the cursor or hide text. */
const plain = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '');

/** Names one stored copy. The time is part of it: after a backup is restored, version numbers start over. */
const tag = (s: { version: number; updated: number }) => `${s.version}.${s.updated}`;

function checkPassword(p: string, username: string) {
  if (p.length < MIN_PASSWORD) fail(400, 'weakPassword');
  if (p.length > MAX_PASSWORD) fail(400, 'badRequest', { field: 'password' });
  if (isCommonPassword(p, username)) fail(400, 'commonPassword');
}

class Api {
  constructor(
    private store: Store,
    private config: Config,
    private now: number,
    private ip: string,
  ) {}

  private async limit(kind: string, max: number, windowMs: number) {
    if (!(await this.store.hit(`${kind}|${this.ip}`, this.now, this.now - windowMs, max))) fail(429, 'rateLimited');
  }

  private async newSession(userId: number) {
    const token = newToken();
    await this.store.createSession(await sha256(token), userId, this.now + LIMITS.sessionDays * DAY);
    return token;
  }

  /** The signed-in user and their session hash, from `Authorization: Bearer <token>`. */
  private async auth(req: Request): Promise<{ userId: number; session: string; expires: number; created: number }> {
    const m = /^Bearer (\S+)$/.exec(req.headers.get('Authorization') ?? '');
    if (!m) return fail(401, 'unauthorized');
    const session = await sha256(m[1]!);
    const s = await this.store.sessionUser(session, this.now);
    if (!s) return fail(401, 'unauthorized');
    return { ...s, session };
  }

  async signup(b: Json) {
    const username = str(b, 'username').trim().toLowerCase();
    const password = str(b, 'password');
    if (!USERNAME.test(username)) fail(400, 'badUsername');
    checkPassword(password, username);
    // Trying names that are taken must not use up the few sign-ups an address gets.
    await this.limit('signupTry', LIMITS.signupTriesPerHour, HOUR);
    if (await this.store.userByName(username)) fail(409, 'usernameTaken');
    await this.limit('signup', LIMITS.signupsPerHour, HOUR);
    await this.limit('signupDay', LIMITS.signupsPerDay, DAY);
    const recovery = newRecoveryCode();
    const id = await this.store.createUser(
      username,
      await hashSecret(password, this.config.iterations),
      await hashSecret(normalizeCode(recovery), CODE_ITERATIONS),
      this.now,
    );
    if (id === null) fail(409, 'usernameTaken');
    return { token: await this.newSession(id!), username, recovery };
  }

  /**
   * Check a username and password. Every try is counted before the password is looked at, so many tries
   * at the same moment cannot all pass as the first one; the right password clears the counts.
   */
  private async checkLogin(username: string, password: string) {
    const user = await this.store.userByName(username.trim().toLowerCase());
    if (!user) return fail(401, 'badLogin');
    if (user.lockedUntil > this.now) fail(429, 'locked', { retryAfter: Math.ceil((user.lockedUntil - this.now) / 1000) });
    const from = this.now - LIMITS.failWindowMs;
    const key = `pass|${user.id}|${this.ip}`;
    if (!(await this.store.hit(key, this.now, from, LIMITS.loginFails))) fail(429, 'locked', { retryAfter: LIMITS.failWindowMs / 1000 });
    const tries = await this.store.countTry(user.id, this.now, from);
    if (tries > LIMITS.loginFailsAll) fail(429, 'locked', { retryAfter: LIMITS.lockMs / 1000 });
    if (await verifySecret(password, user.pass)) {
      await this.store.clearTries(user.id, key);
      return user;
    }
    if (tries >= LIMITS.loginFailsAll) await this.store.lock(user.id, this.now + LIMITS.lockMs);
    return fail(401, 'badLogin');
  }

  /** The password again, from a player who is signed in. Strangers guessing at the login cannot block this. */
  private async confirmPassword(userId: number, password: string) {
    const user = (await this.store.userById(userId)) ?? fail(401, 'unauthorized');
    const key = `confirm|${userId}`;
    if (!(await this.store.hit(key, this.now, this.now - LIMITS.failWindowMs, LIMITS.loginFails))) fail(429, 'locked', { retryAfter: LIMITS.failWindowMs / 1000 });
    if (!(await verifySecret(password, user.pass))) fail(401, 'badLogin');
    await this.store.clearHits(key);
    return user;
  }

  async login(b: Json) {
    await this.limit('login', LIMITS.loginsPer15Min, 15 * 60_000);
    const user = await this.checkLogin(str(b, 'username'), str(b, 'password'));
    return { token: await this.newSession(user.id), username: user.username };
  }

  async logout(req: Request) {
    const { session } = await this.auth(req);
    await this.store.deleteSession(session);
  }

  /**
   * Change the password: signed in with the old password, or with the
   * username and recovery code. Other devices are logged out, and the
   * recovery code is replaced when it was used. `newRecovery` only replaces a lost
   * recovery code: signed in, with the password.
   */
  async password(req: Request, b: Json) {
    if (b.newRecovery === true) {
      const { userId } = await this.auth(req);
      const user = await this.confirmPassword(userId, str(b, 'password'));
      const recovery = newRecoveryCode();
      await this.store.setSecrets(userId, user.pass, await hashSecret(normalizeCode(recovery), CODE_ITERATIONS));
      return { recovery };
    }
    const newPassword = str(b, 'newPassword');
    if (typeof b.recovery === 'string') {
      const username = str(b, 'username').trim().toLowerCase();
      checkPassword(newPassword, username);
      await this.limit('login', LIMITS.loginsPer15Min, 15 * 60_000);
      const user = await this.store.userByName(username);
      if (!user || !(await verifySecret(normalizeCode(b.recovery), user.recovery))) return fail(401, 'badRecovery');
      const recovery = newRecoveryCode();
      await this.store.setSecrets(user.id, await hashSecret(newPassword, this.config.iterations), await hashSecret(normalizeCode(recovery), CODE_ITERATIONS));
      await this.store.lock(user.id, 0);
      await this.store.deleteSessionsExcept(user.id, null);
      return { token: await this.newSession(user.id), username: user.username, recovery };
    }
    const { userId, session } = await this.auth(req);
    const user = await this.confirmPassword(userId, str(b, 'password'));
    checkPassword(newPassword, user.username);
    await this.store.setSecrets(userId, await hashSecret(newPassword, this.config.iterations), user.recovery);
    await this.store.deleteSessionsExcept(userId, session);
    return {};
  }

  async deleteAccount(req: Request, b: Json) {
    const { userId } = await this.auth(req);
    await this.confirmPassword(userId, str(b, 'password'));
    await this.store.deleteUser(userId);
    // The name leaves the boards now, not when the kept copies run out.
    this.config.boards?.clear();
  }

  /** Feedback from the in-game form. Signed-in players are linked; nobody has to sign in. */
  async feedback(req: Request, b: Json) {
    await this.limit('feedback', LIMITS.feedbackPerHour, HOUR);
    const kind = str(b, 'kind');
    if (!['bug', 'idea', 'other'].includes(kind)) fail(400, 'badRequest', { field: 'kind' });
    const message = plain(str(b, 'message')).trim();
    if (!message) fail(400, 'badRequest', { field: 'message' });
    if (message.length > LIMITS.feedbackChars) fail(400, 'tooLong');
    const opt = (k: string, max: number) => (typeof b[k] === 'string' && b[k] ? plain(b[k] as string).slice(0, max) : null);
    let userId: number | null = null;
    if (req.headers.get('Authorization')) userId = await this.auth(req).then((a) => a.userId, () => null);
    await this.store.addFeedback({ at: this.now, kind, message, level: opt('level', 80), lang: opt('lang', 10), agent: plain(req.headers.get('User-Agent') ?? '').slice(0, 300) || null, userId });
  }

  async readFeedback(req: Request) {
    await this.admin(req);
    return { feedback: await this.store.listFeedback(200) };
  }

  private async admin(req: Request) {
    const m = /^Bearer (\S+)$/.exec(req.headers.get('Authorization') ?? '');
    const admin = this.config.adminToken;
    if (!admin || !m || (await sha256(m[1]!)) !== (await sha256(admin))) fail(401, 'unauthorized');
  }

  /**
   * Anonymous level stats from players who said yes (stage 13):
   * `{ events: [{ level, version, kind: 'start' | 'finish' | 'quit', keys?, stars?, hint? }] }`.
   * Only totals per main level version are kept; the request is never linked to an account.
   */
  async postStats(b: Json) {
    await this.limit('stats', LIMITS.statsPerHour, HOUR);
    const list = Array.isArray(b.events) ? (b.events as unknown[]) : fail(400, 'badRequest');
    if (list.length > LIMITS.statsPerRequest) fail(400, 'tooMany');
    const sums = new Map<string, LevelStats>();
    for (const item of list) {
      const x = (item && typeof item === 'object' ? item : {}) as Json;
      const main = typeof x.level === 'string' ? MAIN.get(x.level) : undefined;
      const version = x.version;
      if (!main || typeof version !== 'number' || !Number.isInteger(version) || version < 1 || version > main.level.version) continue;
      const k = `${main.level.id}|${version}`;
      const s = sums.get(k) ?? { level: main.level.id, version, starts: 0, finishes: 0, quits: 0, keys: 0, hints: 0, stars3: 0 };
      if (x.kind === 'start') s.starts++;
      else if (x.kind === 'quit') s.quits++;
      else if (x.kind === 'finish') {
        const keys = typeof x.keys === 'number' && Number.isInteger(x.keys) && x.keys > 0 && x.keys <= 2000 ? x.keys : 0;
        if (!keys) continue;
        s.finishes++;
        s.keys += keys;
        if (x.hint === true) s.hints++;
        if (x.stars === 3) s.stars3++;
      } else continue;
      sums.set(k, s);
    }
    await this.store.addStats([...sums.values()]);
    return { counted: [...sums.values()].reduce((n, s) => n + s.starts + s.finishes + s.quits, 0) };
  }

  /** The stats in main-path order, with the share of starts that finished (admin only). */
  async readStats(req: Request) {
    await this.admin(req);
    const rows = await this.store.listStats();
    const order = (id: string) => MAIN.get(id)?.index ?? Infinity;
    return {
      levels: rows
        .sort((a, b) => order(a.level) - order(b.level) || a.version - b.version)
        .map((r) => ({ ...r, finishRate: r.starts ? Math.round((100 * r.finishes) / r.starts) : null, avgKeys: r.finishes ? Math.round((10 * r.keys) / r.finishes) / 10 : null })),
    };
  }

  /** The signed-in user, or null (boards work without an account). */
  private async maybeUser(req: Request): Promise<number | null> {
    if (!req.headers.get('Authorization')) return null;
    return this.auth(req).then((a) => a.userId, () => null);
  }

  /**
   * Finished plays of main levels: `{ scores: [{ level, version, keys: string[] }], done?: string[] }`.
   * Movement levels are replayed here; editing levels are kept as unverified.
   * Each player keeps their best play per level.
   * `done` lists every main level the player has finished in any version (the game's own count). Old
   * versions cannot be replayed, so this list is taken on trust and only feeds the progress board.
   */
  async postScores(req: Request) {
    const { userId } = await this.auth(req);
    if (this.config.burst && !this.config.burst.take(`scores|${userId}`, this.now, LIMITS.scoresPerHour, HOUR)) fail(429, 'rateLimited');
    let b: Json;
    try {
      b = JSON.parse(await readText(req, LIMITS.scoreBytes)) as Json;
    } catch (e) {
      if (e instanceof HttpError) throw e;
      return fail(400, 'badRequest');
    }
    const list = b && Array.isArray(b.scores) ? (b.scores as unknown[]) : fail(400, 'badRequest');
    if (list.length > LIMITS.scoresPerRequest) fail(400, 'tooMany');
    const claimed = b.done === undefined ? [] : Array.isArray(b.done) && b.done.length <= MAIN.size && b.done.every((d) => typeof d === 'string') ? (b.done as string[]) : fail(400, 'badRequest');
    const result = { verified: [] as string[], unverified: [] as string[], rejected: [] as string[], old: [] as string[] };
    const ranked: Score[] = [];
    for (const item of list) {
      const x = (item && typeof item === 'object' ? item : {}) as Json;
      const id = typeof x.level === 'string' ? x.level : '';
      const golf = this.golfLevel(id);
      const main = MAIN.get(id) ?? (golf ? { level: golf } : undefined);
      const keys = Array.isArray(x.keys) && x.keys.every((k) => typeof k === 'string') ? (x.keys as string[]) : null;
      if (!main || !keys) {
        result.rejected.push(id);
        continue;
      }
      // A play of an older version of the level is not ranked.
      if (x.version !== main.level.version) {
        result.old.push(id);
        continue;
      }
      const check = checkScore(main.level, keys);
      // The daily shortest is a movement puzzle: only a replayed finish counts.
      // An editing play cannot be replayed here, but no real one beats the best one known by more than a quarter.
      const best = main.level.best.keys.length;
      const tooShort = check === 'unverified' && keys.length < best - Math.max(1, Math.floor(best / 4));
      if (check === 'rejected' || tooShort || (golf && check !== 'verified')) {
        result.rejected.push(id);
        continue;
      }
      ranked.push({ level: id, version: main.level.version, keys: keys.length, verified: check === 'verified', at: this.now });
      result[check].push(id);
    }
    await this.store.putScores(userId, ranked);
    // Progress counts every finished main level, whatever its version: ranked plays plus the game's own list.
    const finished = new Set([...(await this.store.scores(userId)).map((s) => s.level), ...claimed].filter((id) => MAIN.has(id)));
    const furthest = Math.max(-1, ...[...finished].map((id) => MAIN.get(id)!.place));
    await this.store.setProgress(userId, finished.size, furthest, this.now);
    for (const s of ranked) this.config.boards?.forget(s.level);
    this.config.boards?.forget('');
    return result;
  }

  /** The daily shortest of today or yesterday (UTC), so a play across midnight still counts. Older days are closed. */
  private golfLevel(id: string): Level | undefined {
    const date = golfDate(id);
    if (!date) return undefined;
    const today = new Date(this.now).toISOString().slice(0, 10);
    const yesterday = new Date(this.now - DAY).toISOString().slice(0, 10);
    return date === today || date === yesterday ? golfForDate(date) : undefined;
  }

  /** `id` is a level, or '' for the progress board. */
  private board<T>(id: string, load: () => Promise<T>): Promise<T> {
    return this.config.boards ? this.config.boards.get(id, this.now, load) : load();
  }

  /** The fewest-keys board of one main level or daily shortest, and the player's own place. */
  async levelBoard(req: Request, id: string) {
    const golf = this.golfLevel(id);
    const main = MAIN.get(id) ?? (golf ? { level: golf } : fail(404, 'notFound'));
    const version = main.level.version;
    const rows = await this.board(id, () => this.store.levelBoard(id, version, LIMITS.boardSize));
    const userId = await this.maybeUser(req);
    /** The rank is null too far down to count. */
    let me: (Score & { rank: number | null }) | null = null;
    if (userId !== null) {
      const s = await this.store.score(userId, id);
      if (s?.version === version) {
        const before = await this.store.rankBefore(id, version, s);
        me = { ...s, rank: before < RANKS ? before + 1 : null };
      }
    }
    return { level: id, version, rows, me };
  }

  /** Who got furthest along the main path. */
  async progressBoard(req: Request) {
    const rows = await this.board('', () => this.store.progressBoard(LIMITS.progressSize));
    const userId = await this.maybeUser(req);
    const user = userId === null ? null : await this.store.userById(userId);
    return {
      total: LEVELS.length,
      rows: rows.map((r) => ({ username: r.username, done: r.done, furthest: PLACES[r.furthest]?.id ?? null })),
      me: user?.username ?? null,
    };
  }

  /**
   * The save as JSON text. `?have=<tag>` names the copy the game already has (the ETag of an earlier answer):
   * when that is still the newest, only `same` comes back. The game asks every few minutes, and a save can
   * be a megabyte. The save goes out as it is stored: reading and writing it again takes longer than a
   * request on the free plan may.
   */
  async getSave(req: Request) {
    const { userId, session, expires } = await this.auth(req);
    // Using the game keeps the session alive. At most one write a day, and none is needed to read a save.
    const until = this.now + LIMITS.sessionDays * DAY;
    if (expires <= until - DAY) await this.store.extendSession(session, until).catch(() => undefined);
    const have = new URL(req.url).searchParams.get('have');
    if (have) {
      const s = await this.store.saveInfo(userId);
      if (s && tag(s) === have) return { tag: have, text: JSON.stringify({ version: s.version, same: true }) };
    }
    const s = await this.store.getSave(userId);
    return s ? { tag: tag(s), text: `{"version":${s.version},"save":${s.data}}` } : { tag: '0', text: '{"version":0,"save":null}' };
  }

  async putSave(req: Request) {
    const { userId, created } = await this.auth(req);
    if (this.config.burst && !this.config.burst.take(`save|${userId}`, this.now, LIMITS.savesPerMinute)) fail(429, 'rateLimited');
    const m = /^"?(\d+)"?$/.exec(req.headers.get('If-Match') ?? '');
    if (!m) fail(428, 'versionRequired');
    const days = Math.max(0, this.now - created) / DAY;
    if (Number(m![1]) >= LIMITS.savesAtFirst + LIMITS.savesPerDay * days) fail(429, 'rateLimited');
    const text = await readText(req, LIMITS.saveBytes);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      fail(400, 'badRequest');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail(400, 'badRequest');
    // A game from before stage 71 does not know endless practice and sends the save without it: keep what is stored.
    // The same version as the upload, or the upload fails below anyway.
    let data = text;
    const save = parsed as Json;
    if (!('endless' in save)) {
      const cur = await this.store.getSave(userId);
      const endless = cur?.data.includes('"endless":') && (JSON.parse(cur.data) as { endless?: unknown }).endless;
      if (endless) data = JSON.stringify({ ...save, endless });
      if (new TextEncoder().encode(data).length > LIMITS.saveBytes) fail(413, 'tooLarge');
    }
    if (this.store.usedBytes() > LIMITS.tightBytes) {
      const bytes = new TextEncoder().encode(data).length;
      if (bytes > LIMITS.tightSaveBytes && bytes > (await this.store.saveBytes(userId)) + LIMITS.tightGrowth) fail(413, 'tooLarge');
    }
    const version = await this.store.putSave(userId, data, Number(m![1]), this.now);
    if (version === null) {
      const cur = await this.store.getSave(userId);
      return fail(409, 'conflict', { version: cur?.version ?? 0 });
    }
    return { version, tag: tag({ version, updated: this.now }) };
  }
}
