import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Basic Application Availability / Liveness Probe.
 * Guarantees zero leakage of infrastructure, memory, or internal hostnames.
 */
export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    },
    { status: 200 }
  );
}
