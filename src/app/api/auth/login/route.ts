import { verifyRequestOrigin } from '@/lib/auth-guard';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { revokeSession, signSession, SESSION_COOKIE_NAME, getSessionCookieOptions } from '@/lib/auth-session';
import { verifyPasswordAsync, timingSafeEqualStr } from '@/lib/password-utils';
import { checkRateLimit, recordFailedAttempt, clearFailedAttempts } from '@/lib/rate-limit';
import { recordSecurityAudit, getClientIp } from '@/lib/security-audit';
import { handleApiError } from '@/lib/api-error';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { normalizePhoneNumber } from '@/lib/validations';

function buildCanonicalAccountRateLimitKey(role: string, identifier?: string, matchedId?: string): string {
  if (role === 'company') {
    // Company admin has a single account; never let caller-supplied identifier shard the bucket
    return 'login:acct:company';
  }
  if (matchedId) {
    return `login:acct:${role}:${matchedId}`;
  }
  const clean = (identifier || '').trim();
  const normalized = clean.includes('@') ? clean.toLowerCase() : normalizePhoneNumber(clean);
  return `login:acct:${role}:${normalized || 'unknown'}`;
}

export async function POST(request: Request) {
  try {
    verifyRequestOrigin(request);
    const ip = getClientIp(request);
    const body = await parseJsonWithLimit(request);
    const { role, identifier, password } = body;

    if (!role || typeof role !== 'string' || !password || typeof password !== 'string' || password.length > 1024) {
      return NextResponse.json(
        { success: false, message: 'Role and credential are required.' },
        { status: 400 }
      );
    }

    if (role !== 'company' && role !== 'engineer') {
      return NextResponse.json({ success: false, message: 'Invalid role requested.' }, { status: 400 });
    }

    if (role === 'engineer' && (!identifier || typeof identifier !== 'string' || !identifier.trim() || identifier.length > 254)) {
      return NextResponse.json(
        { success: false, message: 'Registered engineer email or mobile is required.' },
        { status: 400 }
      );
    }

    const ipRateKey = `login:ip:${ip}`;
    const ipCheck = await checkRateLimit(ipRateKey, { maxAttempts: 10, lockoutMinutes: 15 });
    if (!ipCheck.allowed) {
      await recordSecurityAudit({
        event: 'LOGIN_FAILURE',
        actor: role === 'company' ? 'company-admin' : identifier,
        role,
        ip,
        userAgent: request.headers.get('user-agent') || undefined,
        resource: '/api/auth/login',
        details: ipCheck.message,
      });
      return NextResponse.json({ success: false, message: ipCheck.message }, { status: 429 });
    }

    // 1. Company Admin Login
    if (role === 'company') {
      const acctRateKey = buildCanonicalAccountRateLimitKey('company');
      const acctCheck = await checkRateLimit(acctRateKey);

      if (!acctCheck.allowed) {
        await recordSecurityAudit({
          event: 'LOGIN_FAILURE',
          actor: 'company-admin',
          role,
          ip,
          userAgent: request.headers.get('user-agent') || undefined,
          resource: '/api/auth/login',
          details: acctCheck.message,
        });

        return NextResponse.json(
          { success: false, message: acctCheck.message },
          { status: 429 }
        );
      }

      const ADMIN_PASSWORD = process.env.COMPANY_ADMIN_PASSWORD;
      const ADMIN_PASSWORD_HASH = process.env.COMPANY_ADMIN_PASSWORD_HASH;

      if (!ADMIN_PASSWORD && !ADMIN_PASSWORD_HASH) {
        console.error('[SECURITY ERROR] COMPANY_ADMIN_PASSWORD is not configured in environment variables.');
        return NextResponse.json(
          { success: false, message: 'Authentication service is misconfigured. Admin credentials not set.' },
          { status: 500 }
        );
      }

      let isAdminValid = false;
      if (ADMIN_PASSWORD_HASH) {
        isAdminValid = await verifyPasswordAsync(password, ADMIN_PASSWORD_HASH);
      } else if (ADMIN_PASSWORD) {
        isAdminValid = timingSafeEqualStr(password, ADMIN_PASSWORD);
      }

      if (!isAdminValid) {
        const [attemptResult] = await Promise.all([
          recordFailedAttempt(acctRateKey),
          recordFailedAttempt(ipRateKey, { maxAttempts: 10, lockoutMinutes: 15 }),
        ]);
        await recordSecurityAudit({
          event: 'LOGIN_FAILURE',
          actor: 'admin@aitworld.co.in',
          role: 'company',
          ip,
          userAgent: request.headers.get('user-agent') || undefined,
          resource: '/api/auth/login',
          details: `Invalid company administrator password. Remaining attempts: ${attemptResult.remainingAttempts}`,
        });

        return NextResponse.json(
          { success: false, message: attemptResult.message || 'Invalid company administrator credentials.' },
          { status: attemptResult.allowed ? 401 : 429 }
        );
      }

      await Promise.all([clearFailedAttempts(acctRateKey), clearFailedAttempts(ipRateKey)]);
      const token = await signSession({
        role: 'company',
        id: 'admin',
        name: 'AIT Administration',
        email: 'admin@aitworld.co.in',
      });

      await recordSecurityAudit({
        event: 'LOGIN_SUCCESS',
        actor: 'AIT Administration',
        role: 'company',
        ip,
        userAgent: request.headers.get('user-agent') || undefined,
        resource: '/api/auth/login',
        details: 'Administrator authenticated successfully.',
      });

      const response = NextResponse.json({
        success: true,
        message: 'Administrator authenticated successfully.',
        role: 'company',
      });

      response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());

      return response;
    }

    // 2. Engineer Login
    const cleanIdentifier = identifier.trim();
    const normalizedEmail = cleanIdentifier.toLowerCase();
    const normalizedPhone = normalizePhoneNumber(cleanIdentifier);

    const engineer = await prisma.engineer.findFirst({
      where: {
        OR: [
          { email: normalizedEmail },
          { mobile: cleanIdentifier },
          { mobile: normalizedPhone },
        ],
      },
    });

    const acctRateKey = buildCanonicalAccountRateLimitKey('engineer', cleanIdentifier, engineer?.id);
    const acctCheck = await checkRateLimit(acctRateKey);
    if (!acctCheck.allowed) {
      await recordSecurityAudit({
        event: 'LOGIN_FAILURE',
        actor: engineer?.email || cleanIdentifier,
        role: 'engineer',
        ip,
        userAgent: request.headers.get('user-agent') || undefined,
        resource: '/api/auth/login',
        details: acctCheck.message,
      });

      return NextResponse.json(
        { success: false, message: acctCheck.message },
        { status: 429 }
      );
    }

    const isPinValid = engineer?.pinHash
      ? await verifyPasswordAsync(password, engineer.pinHash)
      : false;

    if (!engineer || !engineer.pinHash || !isPinValid) {
      const [attemptResult] = await Promise.all([
        recordFailedAttempt(acctRateKey),
        recordFailedAttempt(ipRateKey, { maxAttempts: 10, lockoutMinutes: 15 }),
      ]);
      await recordSecurityAudit({
        event: 'LOGIN_FAILURE',
        actor: engineer?.email || cleanIdentifier,
        role: 'engineer',
        ip,
        userAgent: request.headers.get('user-agent') || undefined,
        resource: '/api/auth/login',
        details: `Invalid engineer credentials. Remaining attempts: ${attemptResult.remainingAttempts}`,
      });

      return NextResponse.json(
        { success: false, message: attemptResult.message || 'Invalid engineer credentials.' },
        { status: attemptResult.allowed ? 401 : 429 }
      );
    }

    await Promise.all([clearFailedAttempts(acctRateKey), clearFailedAttempts(ipRateKey)]);
    const token = await signSession({
      role: 'engineer',
      id: engineer.id,
      name: engineer.name,
      email: engineer.email,
    });

    // If recovery raced credential verification, do not issue the old login.
    const current = await prisma.engineer.findUnique({ where: { id: engineer.id }, select: { pinHash: true } });
    if (current?.pinHash !== engineer.pinHash) {
      await revokeSession(token);
      return NextResponse.json({ success: false, message: 'Sign in again with your new key.' }, { status: 401 });
    }

    await recordSecurityAudit({
      event: 'LOGIN_SUCCESS',
      actor: engineer.name,
      role: 'engineer',
      ip,
      userAgent: request.headers.get('user-agent') || undefined,
      resource: '/api/auth/login',
      details: `Engineer authenticated successfully (${engineer.email}).`,
    });

    const response = NextResponse.json({
      success: true,
      message: 'Engineer authenticated successfully.',
      role: 'engineer',
      engineer: {
        id: engineer.id,
        name: engineer.name,
        email: engineer.email,
        specialization: engineer.specialization,
      },
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());

    return response;
  } catch (error: any) {
    return handleApiError(error, 'Login API');
  }
}
