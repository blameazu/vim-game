/** Rate-limit helpers that need no database. */

/**
 * The part of an IP address that stands for one visitor. An IPv6 connection usually owns a whole /64
 * (2^64 addresses), so counting full addresses would let one visitor start over with every request.
 */
export function addressKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  // An IPv4 address written as IPv6.
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4) return v4[1]!;
  const [head = '', tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return `${groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}

const MINUTE = 60_000;

/**
 * Counts per key and window (a minute unless said otherwise), in this server instance only. Cloudflare may run several instances, so this is
 * a brake on floods, not an exact limit; the exact ones are in the database (`Store.hit`). It costs no
 * database reads or writes, which the free plan limits per day.
 */
export class BurstLimit {
  private windows = new Map<number, { at: number; counts: Map<string, number> }>();

  take(key: string, now: number, max: number, windowMs = MINUTE): boolean {
    const at = Math.floor(now / windowMs);
    let w = this.windows.get(windowMs);
    if (w?.at !== at) {
      w = { at, counts: new Map() };
      this.windows.set(windowMs, w);
    }
    const n = (w.counts.get(key) ?? 0) + 1;
    w.counts.set(key, n);
    return n <= max;
  }
}

/**
 * Leaderboards everyone sees alike, kept for a short while in this server instance. Every level shows one,
 * and the database counts each row it looks at. A new score only waits when another instance took it.
 */
export class BoardCache {
  private kept = new Map<string, { until: number; rows: Promise<unknown> }>();

  constructor(private ms = 30_000) {}

  get<T>(key: string, now: number, load: () => Promise<T>): Promise<T> {
    const have = this.kept.get(key);
    if (have && have.until > now) return have.rows as Promise<T>;
    if (this.kept.size > 500) this.kept.clear();
    const rows = load();
    this.kept.set(key, { until: now + this.ms, rows });
    // A failed look is not kept.
    rows.catch(() => this.kept.delete(key));
    return rows;
  }

  clear(): void {
    this.kept.clear();
  }

  forget(key: string): void {
    this.kept.delete(key);
  }
}
