import { randomInt } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireSession, requireRole, verifyRequestOrigin } from '@/lib/auth-guard';
import { handleApiError, HttpError } from '@/lib/api-error';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { recordAuditLog } from '@/lib/audit-service';
import { getClientIp } from '@/lib/security-audit';
import { emailSchema } from '@/lib/validations';

const input = z.object({
  city: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(100),
  email: z.preprocess(value => typeof value === 'string' && !value.trim() ? undefined : value, emailSchema.optional()),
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
    if (!result.success) throw new HttpError(400, result.error.issues[0].path[0] === 'email'
      ? 'Enter a valid franchisee email address or leave it blank.'
      : 'Enter a franchisee name and city. The code is generated automatically.');
    const franchisee = await prisma.$transaction(async tx => {
      for (let attempt = 0; attempt < 10; attempt++) {
        const created = { ...result.data, code: String(randomInt(100000, 1000000)) };
        const inserted = await tx.franchisee.createMany({ data: [created], skipDuplicates: true });
        if (!inserted.count) continue;
        await recordAuditLog({
          action: 'Franchisee Created', actor: session.id, resource: 'Franchisee:' + created.code,
          details: 'Registered franchisee', ip: getClientIp(request),
        }, tx);
        return created;
      }
      throw new HttpError(409, 'Could not reserve a franchisee code. Please retry.');
    });
    return NextResponse.json({ franchisee }, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Franchisees POST');
  }
}
