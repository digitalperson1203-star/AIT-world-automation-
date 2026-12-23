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
  code: z.string().trim().toUpperCase().min(1).max(40),
}).strict();

export async function GET(request: Request) {
  try {
    requireRole('company', await requireSession(request));
    const franchisees = await prisma.franchisee.findMany({
      select: { city: true, code: true }, orderBy: [{ city: 'asc' }, { code: 'asc' }],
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
    if (!result.success) throw new HttpError(400, 'Enter a city and franchisee code.');
    const franchisee = await prisma.$transaction(async tx => {
      const created = await tx.franchisee.create({ data: result.data });
      await recordAuditLog({
        action: 'Franchisee Created', actor: session.id, resource: 'Franchisee:' + created.code,
        details: 'Registered franchisee', ip: getClientIp(request),
      }, tx);
      return created;
    });
    return NextResponse.json({ franchisee }, { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      return handleApiError(new HttpError(409, 'This franchisee code already exists.'), 'Franchisees POST');
    }
    return handleApiError(error, 'Franchisees POST');
  }
}
