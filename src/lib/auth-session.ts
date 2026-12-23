export interface SessionData {
  role: 'company' | 'engineer' | 'customer';
  id: string;
  code?: string;
  name?: string;
  email?: string;
  sessionId?: string;
  issuedAt?: number;
  expiresAt?: number;
}

export const SESSION_COOKIE_NAME = 'ait_session';

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || (process.env.NODE_ENV === 'production' && secret.length < 32)) {
    throw new Error('AUTH_SECRET is required');
  }
  return secret;
}

async function hashToken(token: string): Promise<string> {
  const enc = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest('SHA-256', enc.encode(token));
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Converts a base64url string to Uint8Array
 */
function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (base64.length % 4)) % 4;
  const padded = base64.padEnd(base64.length + padLen, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Converts a Uint8Array / ArrayBuffer to base64url
 */
function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function getHmacKey(): Promise<CryptoKey> {
  const secret = getAuthSecret();
  const enc = new TextEncoder();
  return await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

/**
 * Signs session data into a tamper-proof token: <base64Payload>.<signature>
 * Automatically sets issuedAt and expiresAt timestamps and registers session in DB.
 */
export async function signSession(data: SessionData): Promise<string> {
  const sessionId = data.sessionId || crypto.randomUUID();
  const issuedAt = data.issuedAt || Math.floor(Date.now() / 1000);
  const expiresAt = data.expiresAt || issuedAt + 7 * 24 * 60 * 60; // 7 days

  const sessionPayload: SessionData = {
    ...data,
    sessionId,
    issuedAt,
    expiresAt,
  };

  const enc = new TextEncoder();
  const payloadStr = JSON.stringify(sessionPayload);
  const payloadB64 = bufferToBase64Url(enc.encode(payloadStr).buffer);

  const key = await getHmacKey();
  const signatureBuffer = await crypto.subtle.sign(
    'HMAC',
    key,
    enc.encode(payloadB64)
  );
  const signatureB64 = bufferToBase64Url(signatureBuffer);
  const token = `${payloadB64}.${signatureB64}`;

  // Store in database for session tracking and revocation (Node.js runtime)
  if (typeof window === 'undefined' && process.env.NEXT_RUNTIME !== 'edge') {
    const { prisma } = await import('./prisma');
    const tokenHash = await hashToken(token);
    await prisma.sessionRecord.create({
      data: {
        sessionId,
        userId: data.id,
        role: data.role,
        tokenHash,
        expiresAt: new Date(expiresAt * 1000),
      },
    });
  }

  return token;
}

/**
 * Verifies a signed session token. Returns parsed SessionData or null if invalid/expired/revoked.
 */
export async function verifySession(token: string): Promise<SessionData | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const [payloadB64, signatureB64] = parts;
    const key = await getHmacKey();
    const enc = new TextEncoder();

    const signatureBytes = base64UrlToUint8Array(signatureB64);

    const isValid = await crypto.subtle.verify(
      'HMAC',
      key,
      signatureBytes as any,
      enc.encode(payloadB64)
    );

    if (!isValid) return null;

    const payloadBytes = base64UrlToUint8Array(payloadB64);
    const dec = new TextDecoder();
    const payloadJson = dec.decode(payloadBytes);
    const session = JSON.parse(payloadJson) as SessionData;

    // Check expiration timestamp
    if (!session.id || !session.expiresAt || session.expiresAt <= Math.floor(Date.now() / 1000)) {
      return null;
    }

    // Check database revocation if running in Node.js server environment (fail-closed)
    if (typeof window === 'undefined' && process.env.NEXT_RUNTIME !== 'edge') {
      const { prisma } = await import('./prisma');
      const tokenHash = await hashToken(token);
      const record = await prisma.sessionRecord.findUnique({
        where: { tokenHash },
      });

      if (!record || record.revokedAt !== null || record.expiresAt < new Date()) {
        return null;
      }
    }

    return session;
  } catch (err) {
    return null;
  }
}

/**
 * Revokes an active session token in the database.
 */
export async function revokeSession(token: string): Promise<boolean> {
  if (typeof window === 'undefined' && process.env.NEXT_RUNTIME !== 'edge') {
    try {
      const { prisma } = await import('./prisma');
      const tokenHash = await hashToken(token);
      await prisma.sessionRecord.updateMany({
        where: { tokenHash },
        data: { revokedAt: new Date() },
      });
      return true;
    } catch {
      console.error('Session revocation failed');
      return false;
    }
  }
  return false;
}

/**
 * Extracts and verifies the session from an incoming HTTP Request's cookie header.
 */
export async function getSessionFromRequest(request: Request): Promise<SessionData | null> {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE_NAME}=([^;]+)`));
  if (!match) return null;
  try {
    return await verifySession(decodeURIComponent(match[1]));
  } catch {
    return null;
  }
}

/**
 * Extracts and verifies the session from either the passed Request or the Next.js cookies store.
 */
export async function getSession(request?: Request): Promise<SessionData | null> {
  if (request) return getSessionFromRequest(request);
  try {
    const { cookies } = await import('next/headers');
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    return await verifySession(token);
  } catch {
    return null;
  }
}

export interface CookieOptions {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'lax' | 'strict' | 'none';
  path: string;
  maxAge: number;
}

/**
 * Generates environment-aware cookie configuration (Item 74).
 * Enforces httpOnly, secure (in production), sameSite: "lax", path: "/",
 * and configurable maxAge across all authentication endpoints.
 */
export function getSessionCookieOptions(overrides?: Partial<CookieOptions>): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60, // 7 days default
    ...overrides,
  };
}

