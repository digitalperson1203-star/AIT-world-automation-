import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireSession, requireRole, verifyRequestOrigin } from '@/lib/auth-guard';
import { handleApiError, HttpError } from '@/lib/api-error';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { recordAuditLog } from '@/lib/audit-service';
import { getClientIp } from '@/lib/security-audit';

const input = z.object({
  city: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(100),
}).strict();

export async function GET(request: Request) {
  try {
    requireRole('company', await requireSession(request));
    const franchisees = await prisma.franchisee.findMany({
      select: { name: true, city: true, code: true }, orderBy: [{ name: 'asc' }, { city: 'asc' }, { code: 'asc' }],
    });
    return NextResponse.json({ franchisees });
  } catch (error) {
    return handleApiError(error, 'Franchisees GET');
  }
}

export async function POST(request: Request) {
  try {
    verifyRequestOrigin(request);
    const session = await requireSession(request);
    requireRole('company', session);
    if (session.id !== 'admin') throw new HttpError(403, 'Administrator access required.');
    const result = input.safeParse(await parseJsonWithLimit(request));
    if (!result.success) throw new HttpError(400, 'Enter a franchisee name and city. The code is generated automatically.');
    const franchisee = await prisma.$transaction(async tx => {
      // The counter row serializes registrations. Older codes were entered manually.
      let code: string;
      do {
        const counter = await tx.sequenceCounter.upsert({
          where: { name: 'franchisee' },
          create: { name: 'franchisee', lastValue: 1 },
          update: { lastValue: { increment: 1 } },
          select: { lastValue: true },
        });
        code = 'FR-' + String(counter.lastValue).padStart(6, '0');
      } while (await tx.franchisee.findUnique({ where: { code }, select: { code: true } }));
      const created = await tx.franchisee.create({ data: { ...result.data, code } });
      await recordAuditLog({
        action: 'Franchisee Created', actor: session.id, resource: 'Franchisee:' + created.code,
        details: 'Registered franchisee', ip: getClientIp(request),
      }, tx);
      return created;
    });
    return NextResponse.json({ franchisee }, { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      return handleApiError(new HttpError(409, 'Could not reserve a franchisee code. Please retry.'), 'Franchisees POST');
    }
    return handleApiError(error, 'Franchisees POST');
  }
}
