/**
 * Password and token hashing with WebCrypto (in Cloudflare Workers, browsers
 * and Node). Only hashes are stored: never a password, recovery code or token.
 */

const enc = new TextEncoder();

const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromB64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(n));
}

/** A session token: 32 random bytes, URL-safe base64. */
export function newToken(): string {
  return toB64(randomBytes(32)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Crockford-style base32 without look-alikes (no I, L, O, U).
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ0123456789';

/** A recovery code: 20 characters in groups of four, about 100 bits. */
export function newRecoveryCode(): string {
  const chars = [...randomBytes(20)].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
  return chars.match(/.{4}/g)!.join('-');
}

/** Recovery codes are typed by hand: ignore case, spaces and dashes. */
export const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return toB64(new Uint8Array(digest));
}

async function pbkdf2(secret: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

/** "pbkdf2$iterations$salt$hash", with a random salt. */
export async function hashSecret(secret: string, iterations: number): Promise<string> {
  const salt = randomBytes(16);
  return `pbkdf2$${iterations}$${toB64(salt)}$${toB64(await pbkdf2(secret, salt, iterations))}`;
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  const [kind, iter, salt, hash] = stored.split('$');
  if (kind !== 'pbkdf2' || !iter || !salt || !hash) return false;
  const got = await pbkdf2(secret, fromB64(salt), Number(iter));
  const want = fromB64(hash);
  // Compare every byte, so the time taken does not tell how much matched.
  let diff = got.length ^ want.length;
  for (let i = 0; i < Math.min(got.length, want.length); i++) diff |= got[i]! ^ want[i]!;
  return diff === 0;
}
