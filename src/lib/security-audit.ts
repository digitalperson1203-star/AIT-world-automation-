import { isIP } from 'node:net';
import { logger } from './logger';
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


/**
 * Extracts client IP address safely.
 * Only trusts proxy forwarding headers when TRUST_PROXY=true, using the rightmost
 * proxy-appended IP in X-Forwarded-For to prevent client-supplied header spoofing.
 */
export function getClientIp(request: Request): string {
  if (process.env.TRUST_PROXY === 'true') {
    const forwarded = request.headers.get('x-forwarded-for');
    const address = forwarded ? forwarded.split(',').at(-1)?.trim() : request.headers.get('x-real-ip')?.trim();
    if (address && isIP(address)) return address;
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
  } catch {
    logger.error('SECURITY_AUDIT_WRITE_FAILED', { event: params.event });
  }
}
