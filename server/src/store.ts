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

export interface Store {
  /** Returns null when the username is taken. */
  createUser(username: string, pass: string, recovery: string, now: number): Promise<number | null>;
  userByName(username: string): Promise<User | null>;
  userById(id: number): Promise<User | null>;
  setSecrets(id: number, pass: string, recovery: string): Promise<void>;
  setFails(id: number, fails: number, failFrom: number, lockedUntil: number): Promise<void>;
  deleteUser(id: number): Promise<void>;

  createSession(token: string, userId: number, expires: number): Promise<void>;
  /** The user of a session that has not expired. */
  sessionUser(token: string, now: number): Promise<number | null>;
  extendSession(token: string, expires: number): Promise<void>;
  deleteSession(token: string): Promise<void>;
  /** Log out every other device. */
  deleteSessionsExcept(userId: number, keep: string | null): Promise<void>;

  getSave(userId: number): Promise<{ data: string; version: number } | null>;
  /** Write if the stored version is still `expected` (0 = no save yet). Returns the new version, or null on a conflict. */
  putSave(userId: number, data: string, expected: number, now: number): Promise<number | null>;

  addFeedback(f: Feedback): Promise<void>;
  /** Newest first. */
  listFeedback(limit: number): Promise<(Feedback & { id: number })[]>;

  /** Count a hit for a rate limit and return how many there were since `from` (this one included). */
  hit(key: string, now: number, from: number): Promise<number>;
}

export class MemoryStore implements Store {
  private users = new Map<number, User>();
  private sessions = new Map<string, { userId: number; expires: number }>();
  private saves = new Map<number, { data: string; version: number }>();
  private hits: { key: string; at: number }[] = [];
  readonly feedback: (Feedback & { id: number })[] = [];
  private nextId = 1;

  async createUser(username: string, pass: string, recovery: string) {
    if ([...this.users.values()].some((u) => u.username === username)) return null;
    const id = this.nextId++;
    this.users.set(id, { id, username, pass, recovery, fails: 0, failFrom: 0, lockedUntil: 0 });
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
  async setFails(id: number, fails: number, failFrom: number, lockedUntil: number) {
    const u = this.users.get(id);
    if (u) this.users.set(id, { ...u, fails, failFrom, lockedUntil });
  }
  async deleteUser(id: number) {
    this.users.delete(id);
    this.saves.delete(id);
    // Feedback stays, but no longer points to the player.
    for (const f of this.feedback) if (f.userId === id) f.userId = null;
    for (const [t, s] of this.sessions) if (s.userId === id) this.sessions.delete(t);
  }
  async createSession(token: string, userId: number, expires: number) {
    this.sessions.set(token, { userId, expires });
  }
  async sessionUser(token: string, now: number) {
    const s = this.sessions.get(token);
    return s && s.expires > now ? s.userId : null;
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
  async putSave(userId: number, data: string, expected: number) {
    const cur = this.saves.get(userId)?.version ?? 0;
    if (cur !== expected) return null;
    this.saves.set(userId, { data, version: cur + 1 });
    return cur + 1;
  }
  async addFeedback(f: Feedback) {
    this.feedback.push({ ...f, id: this.feedback.length + 1 });
  }
  async listFeedback(limit: number) {
    return [...this.feedback].reverse().slice(0, limit);
  }
  async hit(key: string, now: number, from: number) {
    this.hits = this.hits.filter((h) => h.at >= from || h.key !== key);
    this.hits.push({ key, at: now });
    return this.hits.filter((h) => h.key === key && h.at >= from).length;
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
  run(): Promise<{ meta: { changes: number } }>;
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
  constructor(private db: D1Like) {}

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
  async setFails(id: number, fails: number, failFrom: number, lockedUntil: number) {
    await this.db.prepare('UPDATE users SET fails = ?, fail_from = ?, locked_until = ? WHERE id = ?').bind(fails, failFrom, lockedUntil, id).run();
  }
  async deleteUser(id: number) {
    // D1 does not enforce ON DELETE CASCADE unless foreign keys are on, so delete each table.
    await this.db.batch([
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
      this.db.prepare('DELETE FROM saves WHERE user_id = ?').bind(id),
      this.db.prepare('UPDATE feedback SET user_id = NULL WHERE user_id = ?').bind(id),
      this.db.prepare('DELETE FROM users WHERE id = ?').bind(id),
    ]);
  }
  async createSession(token: string, userId: number, expires: number) {
    await this.db.prepare('INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)').bind(token, userId, expires).run();
  }
  async sessionUser(token: string, now: number) {
    const r = await this.db.prepare('SELECT user_id FROM sessions WHERE token = ? AND expires > ?').bind(token, now).first<{ user_id: number }>();
    return r?.user_id ?? null;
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
    return this.db.prepare('SELECT data, version FROM saves WHERE user_id = ?').bind(userId).first<{ data: string; version: number }>();
  }
  async putSave(userId: number, data: string, expected: number, now: number) {
    if (expected === 0) {
      const r = await this.db.prepare('INSERT INTO saves (user_id, data, version, updated) VALUES (?, ?, 1, ?) ON CONFLICT(user_id) DO NOTHING').bind(userId, data, now).run();
      return r.meta.changes === 1 ? 1 : null;
    }
    const r = await this.db
      .prepare('UPDATE saves SET data = ?, version = version + 1, updated = ? WHERE user_id = ? AND version = ?')
      .bind(data, now, userId, expected)
      .run();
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
  async hit(key: string, now: number, from: number) {
    // Now and then, forget old hits of every key.
    if (Math.random() < 0.01) await this.db.prepare('DELETE FROM hits WHERE at < ?').bind(now - 86_400_000).run();
    await this.db.batch([
      this.db.prepare('DELETE FROM hits WHERE key = ? AND at < ?').bind(key, from),
      this.db.prepare('INSERT INTO hits (key, at) VALUES (?, ?)').bind(key, now),
    ]);
    const r = await this.db.prepare('SELECT COUNT(*) AS n FROM hits WHERE key = ? AND at >= ?').bind(key, from).first<{ n: number }>();
    return r?.n ?? 0;
  }
}
