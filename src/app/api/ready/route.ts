import { validateEnv } from '@/lib/env';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

/**
 * Application Readiness Probe.
 * Tests database connectivity without leaking infrastructure secrets, credentials, or host details.
 * Returns HTTP 200 when ready, HTTP 503 when degraded / unready.
 */
export async function GET() {
  try {
    validateEnv();
    // Resolve required portal columns without reading customer records.
    await prisma.$queryRaw`
      SELECT t."engineerId", e."franchiseeCode", f.code, f.name, c."franchiseeCode", c.mobile, a.content,
             s."revokedAt", o.attempts, l.hash, h.event, r."engineerNotes",
             v."tokenRevokedAt", q."lastValue", b."lockedUntil"
      FROM "Ticket" t, "Engineer" e, "Franchisee" f, "Customer" c, "Attachment" a,
           "SessionRecord" s, "OtpStore" o, "AuditLog" l, "SecurityAuditLog" h,
           "ServiceResolution" r, "CustomerConfirmation" v, "SequenceCounter" q, "LoginAttempt" b
      WHERE false`;

    return NextResponse.json(
      {
        status: 'ready',
        database: 'connected',
        timestamp: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (err: any) {
    logger.error('Readiness probe configuration or database check failed', { error: err });

    return NextResponse.json(
      {
        status: 'unready',
        database: 'unavailable',
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
