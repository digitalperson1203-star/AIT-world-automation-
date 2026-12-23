import { verifyRequestOrigin } from '@/lib/auth-guard';
import { handleApiError } from '@/lib/api-error';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, revokeSession, getSessionFromRequest, getSessionCookieOptions } from '@/lib/auth-session';
import { recordSecurityAudit, getClientIp } from '@/lib/security-audit';

export async function POST(request: Request) {
  try {
    verifyRequestOrigin(request);
  } catch (error) {
    return handleApiError(error, 'Logout');
  }
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE_NAME}=([^;]+)`));
  if (match) {
    const session = await getSessionFromRequest(request);
    // A failed session lookup also returns null. Never acknowledge logout
    // until the database has processed revocation for the presented cookie.
    let token = match[1];
    try { token = decodeURIComponent(token); } catch { /* malformed cookie */ }
    if (!(await revokeSession(token))) {
      return NextResponse.json({ success: false, message: 'Could not sign out.' }, { status: 503 });
    }
    if (session) {
      await recordSecurityAudit({
        event: 'SESSION_REVOKED',
        actor: session.name || session.id,
        role: session.role,
        ip: getClientIp(request),
        userAgent: request.headers.get('user-agent') || undefined,
        resource: '/api/auth/logout',
        details: `Session revoked for ${session.role} (${session.id})`,
      });
    }
  }

  const response = NextResponse.json({
    success: true,
    message: 'Logged out successfully.',
  });

  response.cookies.set(SESSION_COOKIE_NAME, '', {
    ...getSessionCookieOptions({ maxAge: 0 }),
    expires: new Date(0),
  });

  return response;
}
