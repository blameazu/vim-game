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
 * Counts per key and minute, in this server instance only. Cloudflare may run several instances, so this is
 * a brake on floods, not an exact limit; the exact ones are in the database (`Store.hit`). It costs no
 * database reads or writes, which the free plan limits per day.
 */
export class BurstLimit {
  private minute = -1;
  private counts = new Map<string, number>();

  take(key: string, now: number, max: number): boolean {
    const minute = Math.floor(now / MINUTE);
    if (minute !== this.minute) {
      this.minute = minute;
      this.counts.clear();
    }
    const n = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, n);
    return n <= max;
  }
}
