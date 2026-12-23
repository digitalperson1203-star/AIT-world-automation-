import { pageNumber, pageSize } from '@/lib/paging';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, requireRole, verifyRequestOrigin } from '@/lib/auth-guard';
import { handleApiError, HttpError } from '@/lib/api-error';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { engineerContactExists } from '@/lib/customer-mobile';
import { emailSchema, mobileSchema } from '@/lib/validations';
import { hashPassword } from '@/lib/password-utils';
import { recordAuditLog } from '@/lib/audit-service';
import { getClientIp } from '@/lib/security-audit';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const engineerInput = z.object({
  name: z.string().trim().min(2).max(100),
  franchiseeCode: z.string().trim().min(1).max(40),
  specialization: z.string().trim().min(2).max(120),
  email: emailSchema,
  mobile: mobileSchema,
  password: z.string().min(12).max(128).refine(value => value.trim().length >= 12),
}).strict();

export async function POST(request: Request) {
  try {
    verifyRequestOrigin(request);
    const session = await requireSession(request);
    requireRole('company', session);
    if (session.id !== 'admin') throw new HttpError(403, 'Administrator access required.');
    const result = engineerInput.safeParse(await parseJsonWithLimit(request));
    if (!result.success) {
      throw new HttpError(400, 'Check the ' + String(result.error.issues[0].path[0] || 'engineer details') + ' field.');
    }
    const { password, ...profile } = result.data;
    const pinHash = hashPassword(password);
    const engineer = await prisma.$transaction(async tx => {
      // Legacy phone numbers can include spaces and country prefixes. Serialize
      // registrations so two simultaneous requests cannot share a login.
      await tx.$executeRaw`LOCK TABLE "Engineer" IN SHARE ROW EXCLUSIVE MODE`;
      if (await engineerContactExists(tx, profile.email, profile.mobile)) {
        throw new HttpError(409, 'An engineer already uses this email or mobile number.');
      }
      const created = await tx.engineer.create({
        data: { ...profile, pinHash },
        select: { id: true, name: true, specialization: true },
      });
      await recordAuditLog({
        action: 'Engineer Created', actor: session.id, resource: 'Engineer:' + created.id,
        details: 'Registered service engineer', ip: getClientIp(request),
      }, tx);
      return created;
    });
    return NextResponse.json({ success: true, engineer }, { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2003') {
      return handleApiError(new HttpError(400, 'Select an existing franchisee.'), 'Engineers POST');
    }
    return handleApiError(error instanceof HttpError ? error : new HttpError(500, 'Unable to register engineer.'), 'Engineers POST');
  }
}

export async function GET(request: Request) {
  try {
    const session = await requireSession(request);

    // 1. Customer: Strictly forbidden from accessing engineer directory
    requireRole(['engineer', 'company'], session);

    const ticketPage = pageNumber(new URL(request.url).searchParams.get('ticketPage'));
    const ticketSkip = (ticketPage - 1) * pageSize;

    // 2. Engineer: Least privilege - access ONLY self profile and self assigned workload
    if (session.role === 'engineer') {
      const self = await prisma.engineer.findUnique({
        where: { id: session.id },
        select: {
          id: true,
          name: true,
          email: true,
          mobile: true,
          specialization: true,
          tickets: {
            skip: ticketSkip, take: pageSize, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            select: {
              id: true,
              ticketNumber: true,
              status: true,
            },
          },
        },
      });

      return NextResponse.json({
        success: true,
        engineers: self ? [self] : [],
      });
    }

    // 3. Company Administrator: Full access to all engineers + workload
    const page = pageNumber(new URL(request.url).searchParams.get('page'));
    const engineers = await prisma.engineer.findMany({
      skip: (page - 1) * pageSize, take: pageSize,
      select: {
        id: true,
        name: true,
        email: true,
        mobile: true,
        specialization: true,
        tickets: {
          skip: ticketSkip, take: pageSize, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            ticketNumber: true,
            status: true,
          },
        },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });

    return NextResponse.json({ success: true, engineers, page, pageSize });
  } catch (error: any) {
    return handleApiError(error, 'Engineers GET');
  }
}
