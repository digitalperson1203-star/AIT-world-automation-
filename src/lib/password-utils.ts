import crypto from 'crypto';
import { promisify } from 'util';

const pbkdf2Async = promisify(crypto.pbkdf2);
const DEFAULT_ITERATIONS = 100000;
const MIN_ITERATIONS = 100000;
const DEFAULT_KEYLEN = 32;
const ALLOWED_DIGESTS = new Set(['sha256', 'sha512']);

interface ParsedHash {
  salt: string;
  iterations: number;
  keylen: number;
  digest: string;
  expectedHash: string;
}

function parseStoredHash(storedHash: string): ParsedHash | null {
  const parts = storedHash.split(':');
  if (parts.length === 2) {
    const [salt, expectedHash] = parts;
    if (!salt || !expectedHash) return null;
    return {
      salt,
      iterations: DEFAULT_ITERATIONS,
      keylen: DEFAULT_KEYLEN,
      digest: 'sha256',
      expectedHash,
    };
  }

  // Documented format: <salt>:<iterations>:<keylen>:<digest>:<hash-hex>
  if (parts.length === 5) {
    const [salt, iterStr, keylenStr, digest, expectedHash] = parts;
    const iterations = Number.parseInt(iterStr, 10);
    const keylen = Number.parseInt(keylenStr, 10);
    if (
      !salt ||
      !expectedHash ||
      !Number.isFinite(iterations) ||
      iterations < MIN_ITERATIONS ||
      !Number.isFinite(keylen) ||
      keylen < 32 ||
      keylen > 128 ||
      !ALLOWED_DIGESTS.has(digest)
    ) {
      return null;
    }
    return { salt, iterations, keylen, digest, expectedHash };
  }

  return null;
}

/**
 * Derives a PBKDF2 hash with a random 16-byte salt (100,000 iterations, SHA-256).
 * Format: <salt-hex>:<hash-hex>
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, DEFAULT_ITERATIONS, DEFAULT_KEYLEN, 'sha256').toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Verifies a plaintext password against a stored PBKDF2 hash using constant-time comparison.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parsed = parseStoredHash(storedHash);
  if (!parsed) return false;
  const hash = crypto
    .pbkdf2Sync(password, parsed.salt, parsed.iterations, parsed.keylen, parsed.digest)
    .toString('hex');
  const buf1 = Buffer.from(hash, 'hex');
  const buf2 = Buffer.from(parsed.expectedHash, 'hex');
  return buf1.length > 0 && buf1.length === buf2.length && crypto.timingSafeEqual(buf1, buf2);
}

/**
 * Non-blocking async PBKDF2 password verification for HTTP request handlers.
 */
export async function verifyPasswordAsync(password: string, storedHash: string): Promise<boolean> {
  const parsed = parseStoredHash(storedHash);
  if (!parsed) return false;
  const derived = await pbkdf2Async(
    password,
    parsed.salt,
    parsed.iterations,
    parsed.keylen,
    parsed.digest
  );
  const buf2 = Buffer.from(parsed.expectedHash, 'hex');
  return derived.length > 0 && derived.length === buf2.length && crypto.timingSafeEqual(derived, buf2);
}

/**
 * Constant-time comparison for plaintext strings (prevents timing attacks).
 */
export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
