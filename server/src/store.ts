/** Where accounts and saves live: Cloudflare D1 in production, memory in tests. */

export interface User {
  id: number;
  username: string;
  pass: string;
  recovery: string;
  fails: number;
  failFrom: number;
  lockedUntil: number;
}

export interface Feedback {
  at: number;
  kind: string;
  message: string;
  level: string | null;
  lang: string | null;
  agent: string | null;
  userId: number | null;
}

export interface Score {
  level: string;
  version: number;
  keys: number;
  verified: boolean;
  at: number;
}

export interface BoardRow {
  username: string;
  keys: number;
  verified: boolean;
  at: number;
}

export interface ProgressRow {
  username: string;
  done: number;
  furthest: number;
}

/** Is `a` a better play than `b`: a newer level version, fewer keys, or the same keys and verified. */
export function better(a: Score, b: Score | undefined): boolean {
  if (!b) return true;
  if (a.version !== b.version) return a.version > b.version;
  if (a.keys !== b.keys) return a.keys < b.keys;
  return a.verified && !b.verified;
}

/** Board order: fewer keys, then verified first, then earlier. */
export function boardOrder(a: Score, b: Score): number {
  return a.keys - b.keys || Number(b.verified) - Number(a.verified) || a.at - b.at;
}

/** Anonymous totals of one level version (stage 13). */
export interface LevelStats {
  level: string;
  version: number;
  starts: number;
  finishes: number;
  quits: number;
  keys: number;
  hints: number;
  stars3: number;
}

export interface Session {
  userId: number;
  expires: number;
  created: number;
}

/**
 * How many rows a board looks at. On a well-known level nearly everyone ties at the fewest keys, and the
 * database counts every row it sorts: without a limit, one look costs as much as there are players.
 */
export const TIES = 100;
/** Places are counted up to here. */
export const RANKS = 1000;

export interface Store {
  /** Returns null when the username is taken. */
  createUser(username: string, pass: string, recovery: string, now: number): Promise<number | null>;
  userByName(username: string): Promise<User | null>;
  userById(id: number): Promise<User | null>;
  setSecrets(id: number, pass: string, recovery: string): Promise<void>;
  /**
   * Count a password try and return how many there were since `from` (or since the last right password).
   * One step in the database, so tries at the same moment each get their own number.
   */
  countTry(id: number, now: number, from: number): Promise<number>;
  /** The right password: forget the tries, also those counted by `hit` under `key`. */
  clearTries(id: number, key: string): Promise<void>;
  /** Refuse passwords until this time (0: open again), and start counting anew. */
  lock(id: number, until: number): Promise<void>;
  deleteUser(id: number): Promise<void>;

  createSession(token: string, userId: number, expires: number): Promise<void>;
  /** The user of a session that has not expired, when it ends, and when the account was made. */
  sessionUser(token: string, now: number): Promise<Session | null>;
  extendSession(token: string, expires: number): Promise<void>;
  deleteSession(token: string): Promise<void>;
  /** Log out every other device. */
  deleteSessionsExcept(userId: number, keep: string | null): Promise<void>;

  getSave(userId: number): Promise<{ data: string; version: number; updated: number } | null>;
  /** The same without the save itself. */
  saveInfo(userId: number): Promise<{ version: number; updated: number } | null>;
  /** How large the stored save is (0: none). */
  saveBytes(userId: number): Promise<number>;
  /** Bytes in the whole database, as far as this server instance knows (0: not yet). */
  usedBytes(): number;
  /** Write if the stored version is still `expected` (0 = no save yet). Returns the new version, or null on a conflict. */
  putSave(userId: number, data: string, expected: number, now: number): Promise<number | null>;

  addFeedback(f: Feedback): Promise<void>;
  /** Newest first. */
  listFeedback(limit: number): Promise<(Feedback & { id: number })[]>;

  /**
   * Count a hit for a rate limit: false when there were already `max` since `from`. A refused hit is not
   * counted, so a client that keeps trying gets through once the older ones are out of the window.
   */
  hit(key: string, now: number, from: number, max: number): Promise<boolean>;
  clearHits(key: string): Promise<void>;
  /** Forget hits before `hitsBefore` (they hold IP addresses) and sessions that ended. Runs once a day. */
  cleanUp(hitsBefore: number, now: number): Promise<void>;

  /** A player's best plays, one per level. */
  scores(userId: number): Promise<Score[]>;
  /** A player's best play of one level. */
  score(userId: number, level: string): Promise<Score | null>;
  /** Store plays that beat the player's current ones (see `better`; `scores` gives those). In one database call. */
  putScores(userId: number, list: readonly Score[]): Promise<void>;
  /** The best plays of one level version, in board order. Looks at `TIES` plays at most. */
  levelBoard(level: string, version: number, limit: number): Promise<BoardRow[]>;
  /** How many plays of this level version took fewer keys, up to `RANKS`: the same number of keys is the same place. */
  rankBefore(level: string, version: number, s: Score): Promise<number>;
  /** The time only changes with the progress: it breaks ties. */
  setProgress(userId: number, done: number, furthest: number, now: number): Promise<void>;
  /** Most levels first, then furthest, then whoever got there first. */
  progressBoard(limit: number): Promise<ProgressRow[]>;

  /** Add these counts to the totals. */
  addStats(rows: readonly LevelStats[]): Promise<void>;
  listStats(): Promise<LevelStats[]>;
}

export class MemoryStore implements Store {
  private users = new Map<number, User>();
  private sessions = new Map<string, { userId: number; expires: number }>();
  private saves = new Map<number, { data: string; version: number; updated: number }>();
  /** For tests: pretend the database is this large. */
  bytes = 0;
  private created = new Map<number, number>();
  private hits: { key: string; at: number }[] = [];
  private scoreRows = new Map<number, Map<string, Score>>();
  private progress = new Map<number, { done: number; furthest: number; updated: number }>();
  readonly feedback: (Feedback & { id: number })[] = [];
  private nextId = 1;

  async createUser(username: string, pass: string, recovery: string, now: number) {
    if ([...this.users.values()].some((u) => u.username === username)) return null;
    const id = this.nextId++;
    this.users.set(id, { id, username, pass, recovery, fails: 0, failFrom: 0, lockedUntil: 0 });
    this.created.set(id, now);
    return id;
  }
  async userByName(username: string) {
    return [...this.users.values()].find((u) => u.username === username) ?? null;
  }
  async userById(id: number) {
    return this.users.get(id) ?? null;
  }
  async setSecrets(id: number, pass: string, recovery: string) {
    const u = this.users.get(id);
    if (u) this.users.set(id, { ...u, pass, recovery });
  }
  async countTry(id: number, now: number, from: number) {
    const u = this.users.get(id);
    if (!u) return 0;
    const fresh = u.failFrom < from;
    const next = { ...u, fails: fresh ? 1 : u.fails + 1, failFrom: fresh ? now : u.failFrom };
    this.users.set(id, next);
    return next.fails;
  }
  async clearTries(id: number, key: string) {
    await this.lock(id, 0);
    await this.clearHits(key);
  }
  async lock(id: number, until: number) {
    const u = this.users.get(id);
    if (u) this.users.set(id, { ...u, fails: 0, failFrom: 0, lockedUntil: until });
  }
  async deleteUser(id: number) {
    this.users.delete(id);
    this.saves.delete(id);
    this.scoreRows.delete(id);
    this.progress.delete(id);
    // Feedback stays, but no longer points to the player.
    for (const f of this.feedback) if (f.userId === id) f.userId = null;
    for (const [t, s] of this.sessions) if (s.userId === id) this.sessions.delete(t);
    this.hits = this.hits.filter((h) => h.key !== `confirm|${id}` && !h.key.startsWith(`pass|${id}|`));
  }
  async createSession(token: string, userId: number, expires: number) {
    this.sessions.set(token, { userId, expires });
  }
  async sessionUser(token: string, now: number) {
    const s = this.sessions.get(token);
    return s && s.expires > now ? { ...s, created: this.created.get(s.userId) ?? 0 } : null;
  }
  async extendSession(token: string, expires: number) {
    const s = this.sessions.get(token);
    if (s) s.expires = expires;
  }
  async deleteSession(token: string) {
    this.sessions.delete(token);
  }
  async deleteSessionsExcept(userId: number, keep: string | null) {
    for (const [t, s] of this.sessions) if (s.userId === userId && t !== keep) this.sessions.delete(t);
  }
  async getSave(userId: number) {
    return this.saves.get(userId) ?? null;
  }
  async saveInfo(userId: number) {
    const s = this.saves.get(userId);
    return s ? { version: s.version, updated: s.updated } : null;
  }
  async saveBytes(userId: number) {
    return new TextEncoder().encode(this.saves.get(userId)?.data ?? '').length;
  }
  usedBytes() {
    return this.bytes;
  }
  async putSave(userId: number, data: string, expected: number, now: number) {
    const cur = this.saves.get(userId)?.version ?? 0;
    if (cur !== expected) return null;
    this.saves.set(userId, { data, version: cur + 1, updated: now });
    return cur + 1;
  }
  async addFeedback(f: Feedback) {
    this.feedback.push({ ...f, id: this.feedback.length + 1 });
  }
  async listFeedback(limit: number) {
    return [...this.feedback].reverse().slice(0, limit);
  }
  private stats = new Map<string, LevelStats>();
  async addStats(rows: readonly LevelStats[]) {
    for (const r of rows) {
      const k = `${r.level}|${r.version}`;
      const cur = this.stats.get(k) ?? { level: r.level, version: r.version, starts: 0, finishes: 0, quits: 0, keys: 0, hints: 0, stars3: 0 };
      this.stats.set(k, {
        ...cur,
        starts: cur.starts + r.starts,
        finishes: cur.finishes + r.finishes,
        quits: cur.quits + r.quits,
        keys: cur.keys + r.keys,
        hints: cur.hints + r.hints,
        stars3: cur.stars3 + r.stars3,
      });
    }
  }
  async listStats() {
    return [...this.stats.values()];
  }
  async hit(key: string, now: number, from: number, max: number) {
    this.hits = this.hits.filter((h) => h.at >= from || h.key !== key);
    if (this.hits.filter((h) => h.key === key).length >= max) return false;
    this.hits.push({ key, at: now });
    return true;
  }
  async clearHits(key: string) {
    this.hits = this.hits.filter((h) => h.key !== key);
  }
  async cleanUp(hitsBefore: number, now: number) {
    this.hits = this.hits.filter((h) => h.at >= hitsBefore);
    for (const [t, s] of this.sessions) if (s.expires <= now) this.sessions.delete(t);
  }
  async scores(userId: number) {
    return [...(this.scoreRows.get(userId)?.values() ?? [])];
  }
  async score(userId: number, level: string) {
    return this.scoreRows.get(userId)?.get(level) ?? null;
  }
  async putScores(userId: number, list: readonly Score[]) {
    const mine = this.scoreRows.get(userId) ?? new Map<string, Score>();
    this.scoreRows.set(userId, mine);
    for (const s of list) if (better(s, mine.get(s.level))) mine.set(s.level, s);
  }
  private ranked(level: string, version: number) {
    return [...this.scoreRows.entries()]
      .flatMap(([userId, m]) => {
        const s = m.get(level);
        return s && s.version === version ? [{ userId, ...s }] : [];
      })
      .sort(boardOrder);
  }
  async levelBoard(level: string, version: number, limit: number) {
    return this.ranked(level, version)
      .slice(0, limit)
      .map((s) => ({ username: this.users.get(s.userId)?.username ?? '?', keys: s.keys, verified: s.verified, at: s.at }));
  }
  async rankBefore(level: string, version: number, s: Score) {
    return this.ranked(level, version).filter((o) => o.keys < s.keys).slice(0, RANKS).length;
  }
  async setProgress(userId: number, done: number, furthest: number, now: number) {
    const cur = this.progress.get(userId);
    if (cur?.done !== done || cur.furthest !== furthest) this.progress.set(userId, { done, furthest, updated: now });
  }
  async progressBoard(limit: number) {
    return [...this.progress.entries()]
      .filter(([id, p]) => this.users.has(id) && p.done > 0)
      .sort(([, a], [, b]) => b.done - a.done || b.furthest - a.furthest || a.updated - b.updated)
      .slice(0, limit)
      .map(([id, p]) => ({ username: this.users.get(id)!.username, done: p.done, furthest: p.furthest }));
  }
  /** For tests: a backup came back (null: nothing did). */
  restore(userId: number, save: { data: string; version: number; updated: number } | null) {
    if (save) this.saves.set(userId, save);
    else this.saves.delete(userId);
  }
  /** For tests: how many rate-limit entries are kept. */
  hitCount() {
    return this.hits.length;
  }
  /** For tests: how many sessions a user has. */
  sessionCount(userId: number) {
    return [...this.sessions.values()].filter((s) => s.userId === userId).length;
  }
}

/** The parts of Cloudflare's D1 binding this server uses. */
export interface D1Like {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<unknown>;
}
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ meta: { changes: number; size_after?: number } }>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}

interface FeedbackRow {
  id: number;
  at: number;
  kind: string;
  message: string;
  level: string | null;
  lang: string | null;
  agent: string | null;
  user_id: number | null;
}

interface ScoreRow {
  level: string;
  version: number;
  keys: number;
  verified: number;
  at: number;
}
const toScore = (r: ScoreRow): Score => ({ level: r.level, version: r.version, keys: r.keys, verified: r.verified === 1, at: r.at });

interface UserRow {
  id: number;
  username: string;
  pass: string;
  recovery: string;
  fails: number;
  fail_from: number;
  locked_until: number;
}
const toUser = (r: UserRow | null): User | null =>
  r && { id: r.id, username: r.username, pass: r.pass, recovery: r.recovery, fails: r.fails, failFrom: r.fail_from, lockedUntil: r.locked_until };

export class D1Store implements Store {
  constructor(
    private db: D1Like,
    /** Kept between requests by the caller. */
    private size = { bytes: 0 },
  ) {}

  async createUser(username: string, pass: string, recovery: string, now: number) {
    const r = await this.db
      .prepare('INSERT INTO users (username, pass, recovery, created) VALUES (?, ?, ?, ?) ON CONFLICT(username) DO NOTHING RETURNING id')
      .bind(username, pass, recovery, now)
      .first<{ id: number }>();
    return r?.id ?? null;
  }
  async userByName(username: string) {
    return toUser(await this.db.prepare('SELECT * FROM users WHERE username = ?').bind(username).first<UserRow>());
  }
  async userById(id: number) {
    return toUser(await this.db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>());
  }
  async setSecrets(id: number, pass: string, recovery: string) {
    await this.db.prepare('UPDATE users SET pass = ?, recovery = ? WHERE id = ?').bind(pass, recovery, id).run();
  }
  async countTry(id: number, now: number, from: number) {
    const r = await this.db
      .prepare(
        'UPDATE users SET fails = CASE WHEN fail_from < ? THEN 1 ELSE fails + 1 END, fail_from = CASE WHEN fail_from < ? THEN ? ELSE fail_from END ' +
          'WHERE id = ? RETURNING fails',
      )
      .bind(from, from, now, id)
      .first<{ fails: number }>();
    return r?.fails ?? 0;
  }
  private setLock(id: number, until: number) {
    return this.db.prepare('UPDATE users SET fails = 0, fail_from = 0, locked_until = ? WHERE id = ?').bind(until, id);
  }
  async clearTries(id: number, key: string) {
    await this.db.batch([this.setLock(id, 0), this.db.prepare('DELETE FROM hits WHERE key = ?').bind(key)]);
  }
  async lock(id: number, until: number) {
    await this.setLock(id, until).run();
  }
  async deleteUser(id: number) {
    // D1 does not enforce ON DELETE CASCADE unless foreign keys are on, so delete each table.
    await this.db.batch([
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
      this.db.prepare('DELETE FROM saves WHERE user_id = ?').bind(id),
      this.db.prepare('DELETE FROM scores WHERE user_id = ?').bind(id),
      this.db.prepare('DELETE FROM progress WHERE user_id = ?').bind(id),
      this.db.prepare('UPDATE feedback SET user_id = NULL WHERE user_id = ?').bind(id),
      // Counts of password tries, with the addresses they came from. '}' is the character after '|'.
      this.db.prepare('DELETE FROM hits WHERE key = ? OR (key >= ? AND key < ?)').bind(`confirm|${id}`, `pass|${id}|`, `pass|${id}}`),
      this.db.prepare('DELETE FROM users WHERE id = ?').bind(id),
    ]);
  }
  async createSession(token: string, userId: number, expires: number) {
    await this.db.prepare('INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)').bind(token, userId, expires).run();
  }
  async sessionUser(token: string, now: number) {
    return this.db
      .prepare('SELECT s.user_id AS userId, s.expires, u.created FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ?')
      .bind(token, now)
      .first<Session>();
  }
  async extendSession(token: string, expires: number) {
    await this.db.prepare('UPDATE sessions SET expires = ? WHERE token = ?').bind(expires, token).run();
  }
  async deleteSession(token: string) {
    await this.db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
  }
  async deleteSessionsExcept(userId: number, keep: string | null) {
    await this.db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').bind(userId, keep ?? '').run();
  }
  async getSave(userId: number) {
    return this.db.prepare('SELECT data, version, updated FROM saves WHERE user_id = ?').bind(userId).first<{ data: string; version: number; updated: number }>();
  }
  async saveInfo(userId: number) {
    return this.db.prepare('SELECT version, updated FROM saves WHERE user_id = ?').bind(userId).first<{ version: number; updated: number }>();
  }
  async saveBytes(userId: number) {
    const r = await this.db.prepare('SELECT length(CAST(data AS BLOB)) AS n FROM saves WHERE user_id = ?').bind(userId).first<{ n: number }>();
    return r?.n ?? 0;
  }
  usedBytes() {
    return this.size.bytes;
  }
  async putSave(userId: number, data: string, expected: number, now: number) {
    if (expected === 0) {
      const r = await this.db.prepare('INSERT INTO saves (user_id, data, version, updated) VALUES (?, ?, 1, ?) ON CONFLICT(user_id) DO NOTHING').bind(userId, data, now).run();
      this.size.bytes = r.meta.size_after ?? this.size.bytes;
      return r.meta.changes === 1 ? 1 : null;
    }
    const r = await this.db
      .prepare('UPDATE saves SET data = ?, version = version + 1, updated = ? WHERE user_id = ? AND version = ?')
      .bind(data, now, userId, expected)
      .run();
    this.size.bytes = r.meta.size_after ?? this.size.bytes;
    return r.meta.changes === 1 ? expected + 1 : null;
  }
  async addFeedback(f: Feedback) {
    await this.db
      .prepare('INSERT INTO feedback (at, kind, message, level, lang, agent, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(f.at, f.kind, f.message, f.level, f.lang, f.agent, f.userId)
      .run();
  }
  async listFeedback(limit: number) {
    const r = await this.db.prepare('SELECT * FROM feedback ORDER BY id DESC LIMIT ?').bind(limit).all<FeedbackRow>();
    return r.results.map((x) => ({ id: x.id, at: x.at, kind: x.kind, message: x.message, level: x.level, lang: x.lang, agent: x.agent, userId: x.user_id }));
  }
  async scores(userId: number) {
    const r = await this.db.prepare('SELECT level, version, keys, verified, at FROM scores WHERE user_id = ?').bind(userId).all<ScoreRow>();
    return r.results.map(toScore);
  }
  async score(userId: number, level: string) {
    const r = await this.db.prepare('SELECT level, version, keys, verified, at FROM scores WHERE user_id = ? AND level = ?').bind(userId, level).first<ScoreRow>();
    return r && toScore(r);
  }
  async putScores(userId: number, list: readonly Score[]) {
    if (list.length === 0) return;
    // A batch is one query for D1's limit (50 per request on the free plan). The same rule as `better`.
    await this.db.batch(
      list.map((s) =>
        this.db
          .prepare(
            'INSERT INTO scores (user_id, level, version, keys, verified, at) VALUES (?, ?, ?, ?, ?, ?) ' +
              'ON CONFLICT(user_id, level) DO UPDATE SET version = excluded.version, keys = excluded.keys, verified = excluded.verified, at = excluded.at ' +
              'WHERE excluded.version > scores.version OR (excluded.version = scores.version AND ' +
              '(excluded.keys < scores.keys OR (excluded.keys = scores.keys AND excluded.verified > scores.verified)))',
          )
          .bind(userId, s.level, s.version, s.keys, s.verified ? 1 : 0, s.at),
      ),
    );
  }
  async levelBoard(level: string, version: number, limit: number) {
    const r = await this.db
      .prepare(
        'SELECT u.username, s.keys, s.verified, s.at FROM ' +
          '(SELECT * FROM (SELECT user_id, keys, verified, at FROM scores WHERE level = ? AND version = ? ORDER BY keys LIMIT ?) ORDER BY keys, verified DESC, at LIMIT ?) s ' +
          'JOIN users u ON u.id = s.user_id ORDER BY s.keys, s.verified DESC, s.at',
      )
      .bind(level, version, TIES, limit)
      .all<{ username: string; keys: number; verified: number; at: number }>();
    return r.results.map((x) => ({ username: x.username, keys: x.keys, verified: x.verified === 1, at: x.at }));
  }
  async rankBefore(level: string, version: number, s: Score) {
    const r = await this.db
      .prepare('SELECT COUNT(*) AS n FROM (SELECT 1 FROM scores WHERE level = ? AND version = ? AND keys < ? LIMIT ?)')
      .bind(level, version, s.keys, RANKS)
      .first<{ n: number }>();
    return r?.n ?? 0;
  }
  async setProgress(userId: number, done: number, furthest: number, now: number) {
    await this.db
      .prepare(
        'INSERT INTO progress (user_id, done, furthest, updated) VALUES (?, ?, ?, ?) ' +
          'ON CONFLICT(user_id) DO UPDATE SET done = excluded.done, furthest = excluded.furthest, updated = excluded.updated ' +
          'WHERE progress.done != excluded.done OR progress.furthest != excluded.furthest',
      )
      .bind(userId, done, furthest, now)
      .run();
  }
  async progressBoard(limit: number) {
    const r = await this.db
      .prepare(
        'SELECT u.username, p.done, p.furthest FROM ' +
          '(SELECT * FROM (SELECT user_id, done, furthest, updated FROM progress WHERE done > 0 ORDER BY done DESC, furthest DESC LIMIT ?) ORDER BY done DESC, furthest DESC, updated LIMIT ?) p ' +
          'JOIN users u ON u.id = p.user_id ORDER BY p.done DESC, p.furthest DESC, p.updated',
      )
      .bind(2 * limit, limit)
      .all<ProgressRow>();
    return r.results;
  }
  async addStats(rows: readonly LevelStats[]) {
    if (rows.length === 0) return;
    await this.db.batch(
      rows.map((r) =>
        this.db
          .prepare(
            `INSERT INTO level_stats (level, version, starts, finishes, quits, keys, hints, stars3) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (level, version) DO UPDATE SET starts = starts + excluded.starts, finishes = finishes + excluded.finishes,
             quits = quits + excluded.quits, keys = keys + excluded.keys, hints = hints + excluded.hints, stars3 = stars3 + excluded.stars3`,
          )
          .bind(r.level, r.version, r.starts, r.finishes, r.quits, r.keys, r.hints, r.stars3),
      ),
    );
  }
  async listStats() {
    const r = await this.db.prepare('SELECT level, version, starts, finishes, quits, keys, hints, stars3 FROM level_stats').all<LevelStats>();
    return r.results;
  }
  async hit(key: string, now: number, from: number, max: number) {
    // One statement, so two requests at once cannot both take the last place.
    const r = await this.db
      .prepare('INSERT INTO hits (key, at) SELECT ?, ? WHERE (SELECT COUNT(*) FROM hits WHERE key = ? AND at >= ?) < ?')
      .bind(key, now, key, from, max)
      .run();
    return r.meta.changes === 1;
  }
  async clearHits(key: string) {
    await this.db.prepare('DELETE FROM hits WHERE key = ?').bind(key).run();
  }
  async cleanUp(hitsBefore: number, now: number) {
    await this.db.batch([this.db.prepare('DELETE FROM hits WHERE at < ?').bind(hitsBefore), this.db.prepare('DELETE FROM sessions WHERE expires <= ?').bind(now)]);
  }
}
