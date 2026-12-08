import type { Score, Store } from './store';
import { LEVELS } from '../../src/levels';
import { checkScore } from '../../src/core/verify';
import { golfDate, golfForDate } from '../../src/levels/golf';
import type { Level } from '../../src/core/types';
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
  now?: () => number;
}

export const LIMITS = {
  /** D1 rows hold about 2 MB. */
  saveBytes: 1_900_000,
  bodyBytes: 2_000_000,
  sessionDays: 180,
  /** Wrong passwords for one username before it is locked for a while. */
  loginFails: 10,
  failWindowMs: 15 * 60_000,
  lockMs: 15 * 60_000,
  /** Per IP: sign-ups per hour, and logins or resets per 15 minutes. */
  signupsPerHour: 5,
  loginsPer15Min: 30,
  feedbackPerHour: 5,
  feedbackChars: 2000,
  /** Score uploads per player per hour, plays per upload, and upload size. */
  scoresPerHour: 60,
  scoresPerRequest: 100,
  scoreBytes: 200_000,
  boardSize: 20,
  progressSize: 100,
} as const;

/** Only the main path is ranked: everyone plays the same levels in the same order. */
const MAIN = new Map<string, { level: Level; index: number }>(LEVELS.map((level, index) => [level.id, { level, index }]));

const DAY = 86_400_000;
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
  const json = (status: number, body: Json, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors, ...headers } });

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  // Browsers on other sites may not use the API.
  if (origin && !config.origins.includes(origin)) return json(403, { error: 'origin' });

  try {
    const now = (config.now ?? Date.now)();
    const route = `${req.method} ${new URL(req.url).pathname.replace(/\/+$/, '') || '/'}`;
    const ip = req.headers.get('CF-Connecting-IP') ?? 'local';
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
        return json(200, s, { ETag: `"${s.version}"` });
      }
      case 'PUT /save': {
        const s = await api.putSave(req);
        return json(200, s, { ETag: `"${s.version}"` });
      }
      case 'POST /scores':
        return json(200, await api.postScores(req));
      case 'GET /leaderboard':
        return json(200, await api.progressBoard(req));
      default:
        if (route.startsWith('GET /leaderboard/')) return json(200, await api.levelBoard(req, decodeURIComponent(route.slice('GET /leaderboard/'.length))));
        return json(404, { error: 'notFound' });
    }
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.code, ...e.extra });
    return json(500, { error: 'server' });
  }
}

async function readText(req: Request, max: number): Promise<string> {
  const length = Number(req.headers.get('Content-Length') ?? 0);
  if (length > max) fail(413, 'tooLarge');
  const text = await req.text();
  if (text.length > max) fail(413, 'tooLarge');
  return text;
}

async function body(req: Request): Promise<Json> {
  try {
    const v = JSON.parse(await readText(req, 10_000));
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

function checkPassword(p: string) {
  if (p.length < MIN_PASSWORD) fail(400, 'weakPassword');
  if (p.length > MAX_PASSWORD) fail(400, 'badRequest', { field: 'password' });
}

class Api {
  constructor(
    private store: Store,
    private config: Config,
    private now: number,
    private ip: string,
  ) {}

  private async limit(kind: string, max: number, windowMs: number) {
    const n = await this.store.hit(`${kind}|${this.ip}`, this.now, this.now - windowMs);
    if (n > max) fail(429, 'rateLimited');
  }

  private async newSession(userId: number) {
    const token = newToken();
    await this.store.createSession(await sha256(token), userId, this.now + LIMITS.sessionDays * DAY);
    return token;
  }

  /** The signed-in user and their session hash, from `Authorization: Bearer <token>`. */
  private async auth(req: Request): Promise<{ userId: number; session: string }> {
    const m = /^Bearer (\S+)$/.exec(req.headers.get('Authorization') ?? '');
    if (!m) return fail(401, 'unauthorized');
    const session = await sha256(m[1]!);
    const userId = await this.store.sessionUser(session, this.now);
    if (userId === null) return fail(401, 'unauthorized');
    return { userId, session };
  }

  async signup(b: Json) {
    await this.limit('signup', LIMITS.signupsPerHour, 60 * 60_000);
    const username = str(b, 'username').trim().toLowerCase();
    const password = str(b, 'password');
    if (!USERNAME.test(username)) fail(400, 'badUsername');
    checkPassword(password);
    const recovery = newRecoveryCode();
    const id = await this.store.createUser(
      username,
      await hashSecret(password, this.config.iterations),
      await hashSecret(normalizeCode(recovery), this.config.iterations),
      this.now,
    );
    if (id === null) fail(409, 'usernameTaken');
    return { token: await this.newSession(id!), username, recovery };
  }

  /** Check a username and password, counting wrong passwords toward a short lock. */
  private async checkLogin(username: string, password: string) {
    const user = await this.store.userByName(username.trim().toLowerCase());
    if (!user) return fail(401, 'badLogin');
    if (user.lockedUntil > this.now) fail(429, 'locked', { retryAfter: Math.ceil((user.lockedUntil - this.now) / 1000) });
    if (await verifySecret(password, user.pass)) {
      if (user.fails) await this.store.setFails(user.id, 0, 0, 0);
      return user;
    }
    const fresh = this.now - user.failFrom > LIMITS.failWindowMs;
    const fails = fresh ? 1 : user.fails + 1;
    const locked = fails >= LIMITS.loginFails;
    await this.store.setFails(user.id, locked ? 0 : fails, fresh ? this.now : user.failFrom, locked ? this.now + LIMITS.lockMs : 0);
    return fail(401, 'badLogin');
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
   * recovery code is replaced when it was used.
   */
  async password(req: Request, b: Json) {
    const newPassword = str(b, 'newPassword');
    checkPassword(newPassword);
    if (typeof b.recovery === 'string') {
      await this.limit('login', LIMITS.loginsPer15Min, 15 * 60_000);
      const user = await this.store.userByName(str(b, 'username').trim().toLowerCase());
      if (!user || !(await verifySecret(normalizeCode(b.recovery), user.recovery))) return fail(401, 'badRecovery');
      const recovery = newRecoveryCode();
      await this.store.setSecrets(user.id, await hashSecret(newPassword, this.config.iterations), await hashSecret(normalizeCode(recovery), this.config.iterations));
      await this.store.setFails(user.id, 0, 0, 0);
      await this.store.deleteSessionsExcept(user.id, null);
      return { token: await this.newSession(user.id), username: user.username, recovery };
    }
    const { userId, session } = await this.auth(req);
    const user = (await this.store.userById(userId)) ?? fail(401, 'unauthorized');
    await this.checkLogin(user.username, str(b, 'password'));
    await this.store.setSecrets(userId, await hashSecret(newPassword, this.config.iterations), user.recovery);
    await this.store.deleteSessionsExcept(userId, session);
    return {};
  }

  async deleteAccount(req: Request, b: Json) {
    const { userId } = await this.auth(req);
    const user = (await this.store.userById(userId)) ?? fail(401, 'unauthorized');
    await this.checkLogin(user.username, str(b, 'password'));
    await this.store.deleteUser(userId);
  }

  /** Feedback from the in-game form. Signed-in players are linked; nobody has to sign in. */
  async feedback(req: Request, b: Json) {
    await this.limit('feedback', LIMITS.feedbackPerHour, 60 * 60_000);
    const kind = str(b, 'kind');
    if (!['bug', 'idea', 'other'].includes(kind)) fail(400, 'badRequest', { field: 'kind' });
    const message = str(b, 'message').trim();
    if (!message) fail(400, 'badRequest', { field: 'message' });
    if (message.length > LIMITS.feedbackChars) fail(400, 'tooLong');
    const opt = (k: string, max: number) => (typeof b[k] === 'string' && b[k] ? (b[k] as string).slice(0, max) : null);
    let userId: number | null = null;
    if (req.headers.get('Authorization')) userId = await this.auth(req).then((a) => a.userId, () => null);
    await this.store.addFeedback({ at: this.now, kind, message, level: opt('level', 80), lang: opt('lang', 10), agent: (req.headers.get('User-Agent') ?? '').slice(0, 300) || null, userId });
  }

  async readFeedback(req: Request) {
    const m = /^Bearer (\S+)$/.exec(req.headers.get('Authorization') ?? '');
    const admin = this.config.adminToken;
    if (!admin || !m || (await sha256(m[1]!)) !== (await sha256(admin))) fail(401, 'unauthorized');
    return { feedback: await this.store.listFeedback(200) };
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
    const n = await this.store.hit(`scores|${userId}`, this.now, this.now - 60 * 60_000);
    if (n > LIMITS.scoresPerHour) fail(429, 'rateLimited');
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
      if (check === 'rejected' || (golf && check !== 'verified')) {
        result.rejected.push(id);
        continue;
      }
      await this.store.putScore(userId, { level: id, version: main.level.version, keys: keys.length, verified: check === 'verified', at: this.now });
      result[check].push(id);
    }
    // Progress counts every finished main level, whatever its version: ranked plays plus the game's own list.
    const finished = new Set([...(await this.store.scores(userId)).map((s) => s.level), ...claimed].filter((id) => MAIN.has(id)));
    const furthest = Math.max(-1, ...[...finished].map((id) => MAIN.get(id)!.index));
    await this.store.setProgress(userId, finished.size, furthest, this.now);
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

  /** The fewest-keys board of one main level or daily shortest, and the player's own place. */
  async levelBoard(req: Request, id: string) {
    const golf = this.golfLevel(id);
    const main = MAIN.get(id) ?? (golf ? { level: golf } : fail(404, 'notFound'));
    const version = main.level.version;
    const rows = await this.store.levelBoard(id, version, LIMITS.boardSize);
    const userId = await this.maybeUser(req);
    let me: (Score & { rank: number }) | null = null;
    if (userId !== null) {
      const s = (await this.store.scores(userId)).find((x) => x.level === id && x.version === version);
      if (s) me = { ...s, rank: (await this.store.rankBefore(id, version, s)) + 1 };
    }
    return { level: id, version, rows, me };
  }

  /** Who got furthest along the main path. */
  async progressBoard(req: Request) {
    const rows = await this.store.progressBoard(LIMITS.progressSize);
    const userId = await this.maybeUser(req);
    const user = userId === null ? null : await this.store.userById(userId);
    return {
      total: LEVELS.length,
      rows: rows.map((r) => ({ username: r.username, done: r.done, furthest: LEVELS[r.furthest]?.id ?? null })),
      me: user?.username ?? null,
    };
  }

  async getSave(req: Request) {
    const { userId, session } = await this.auth(req);
    // Using the game keeps the session alive.
    await this.store.extendSession(session, this.now + LIMITS.sessionDays * DAY);
    const s = await this.store.getSave(userId);
    return s ? { version: s.version, save: JSON.parse(s.data) as unknown } : { version: 0, save: null };
  }

  async putSave(req: Request) {
    const { userId } = await this.auth(req);
    const m = /^"?(\d+)"?$/.exec(req.headers.get('If-Match') ?? '');
    if (!m) fail(428, 'versionRequired');
    const text = await readText(req, LIMITS.saveBytes);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      fail(400, 'badRequest');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail(400, 'badRequest');
    const version = await this.store.putSave(userId, text, Number(m![1]), this.now);
    if (version === null) {
      const cur = await this.store.getSave(userId);
      return fail(409, 'conflict', { version: cur?.version ?? 0 });
    }
    return { version };
  }
}
