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
    await prisma.$queryRaw`SELECT "id" FROM "Ticket" LIMIT 1`;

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
