import { handle } from './app';
import { BoardCache, BurstLimit } from './limits';
import { D1Store, type D1Like } from './store';

/** Cloudflare Worker entry: bindings and settings come from wrangler.toml and secrets. */
interface Env {
  DB: D1Like;
  /** Comma-separated origins, e.g. "https://blameazu.github.io,http://localhost:5173". */
  ORIGINS: string;
  ITERATIONS?: string;
  /** Secret (`wrangler secret put ADMIN_TOKEN`) for reading feedback. */
  ADMIN_TOKEN?: string;
}

/** Lives as long as this instance of the server. */
const burst = new BurstLimit();
const boards = new BoardCache();
const size = { bytes: 0 };

/** The longest rate-limit window is a day: older entries are not needed. */
const KEEP_HITS_MS = 24 * 60 * 60_000;

export default {
  fetch(req: Request, env: Env): Promise<Response> {
    return handle(req, new D1Store(env.DB, size), {
      origins: env.ORIGINS.split(',').map((o) => o.trim()).filter(Boolean),
      iterations: Number(env.ITERATIONS) || 100_000,
      burst,
      boards,
      ...(env.ADMIN_TOKEN ? { adminToken: env.ADMIN_TOKEN } : {}),
    });
  },
  /** Once a day (see wrangler.toml): forget IP addresses and sessions that ended. */
  async scheduled(_event: unknown, env: Env): Promise<void> {
    const now = Date.now();
    await new D1Store(env.DB).cleanUp(now - KEEP_HITS_MS, now);
  },
};
