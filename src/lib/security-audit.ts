import { prisma } from './prisma';

export type SecurityEventType =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILURE'
  | 'OTP_REQUESTED'
  | 'OTP_FAILURE'
  | 'OTP_SUCCESS'
  | 'UNAUTHORIZED_ACCESS_ATTEMPT'
  | 'FORBIDDEN_ACCESS_ATTEMPT'
  | 'SESSION_REVOKED';

export interface SecurityAuditParams {
  event: SecurityEventType;
  actor?: string;
  role?: string;
  ip?: string;
  userAgent?: string;
  resource?: string;
  details?: string;
}

const VALID_IP_REGEX = /^[0-9a-fA-F:.]{3,45}$/;

/**
 * Extracts client IP address safely.
 * Only trusts proxy forwarding headers when TRUST_PROXY=true, using the rightmost
 * proxy-appended IP in X-Forwarded-For to prevent client-supplied header spoofing.
 */
export function getClientIp(request: Request): string {
  if (process.env.TRUST_PROXY === 'true') {
    const realIp = request.headers.get('x-real-ip')?.trim();
    if (realIp && VALID_IP_REGEX.test(realIp)) {
      return realIp;
    }
    const forwarded = request.headers.get('x-forwarded-for');
    if (forwarded) {
      const parts = forwarded
        .split(',')
        .map((p) => p.trim())
        .filter((p) => VALID_IP_REGEX.test(p));
      if (parts.length > 0) {
        return parts[parts.length - 1];
      }
    }
  }
  return '127.0.0.1';
}

/**
 * Records a security audit event in the database.
 * Never logs sensitive credentials, passwords, or raw OTPs.
 */
export async function recordSecurityAudit(params: SecurityAuditParams): Promise<void> {
  try {
    await prisma.securityAuditLog.create({
      data: {
        event: params.event,
        actor: params.actor || 'ANONYMOUS',
        role: params.role || null,
        ip: params.ip || null,
        userAgent: params.userAgent || null,
        resource: params.resource || null,
        details: params.details || null,
      },
    });
  } catch (error) {
    console.error('[SECURITY AUDIT LOG ERROR]', error);
  }
}
