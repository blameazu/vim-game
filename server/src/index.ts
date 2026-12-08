import { handle } from './app';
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

export default {
  fetch(req: Request, env: Env): Promise<Response> {
    return handle(req, new D1Store(env.DB), {
      origins: env.ORIGINS.split(',').map((o) => o.trim()).filter(Boolean),
      iterations: Number(env.ITERATIONS) || 100_000,
      ...(env.ADMIN_TOKEN ? { adminToken: env.ADMIN_TOKEN } : {}),
    });
  },
};
