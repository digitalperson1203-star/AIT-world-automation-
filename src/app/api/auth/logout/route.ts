import { NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, revokeSession, getSessionFromRequest, getSessionCookieOptions } from '@/lib/auth-session';
import { recordSecurityAudit, getClientIp } from '@/lib/security-audit';

export async function POST(request: Request) {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE_NAME}=([^;]+)`));
  if (match) {
    const token = decodeURIComponent(match[1]);
    const session = await getSessionFromRequest(request);
    await revokeSession(token);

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
