import { z } from 'zod';
import { requireRole, requireSession, verifyRequestOrigin } from '@/lib/auth-guard';
import { handleApiError, HttpError } from '@/lib/api-error';
import { recordAuditLog } from '@/lib/audit-service';
import { mobileMatches } from '@/lib/customer-mobile';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { prisma } from '@/lib/prisma';
import { getClientIp } from '@/lib/security-audit';
import { createCustomerSchema } from '@/lib/validations';

const update = createCustomerSchema.partial().extend({
  address: z.string().trim().max(300).optional(),
  updatedAt: z.iso.datetime(),
}).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    verifyRequestOrigin(request);
    const session = await requireSession(request);
    requireRole('company', session);
    if (session.id !== 'admin') throw new HttpError(403, 'Administrator access required.');
    const { id } = await params;
    const parsed = update.safeParse(await parseJsonWithLimit(request, 8192));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message);
    const { updatedAt, ...changes } = parsed.data;
    const fields = Object.keys(changes);
    if (!fields.length) throw new HttpError(400, 'No changes supplied.');
    await prisma.$transaction(async tx => {
      const current = await tx.customer.findUnique({ where: { id } });
      if (!current) throw new HttpError(404, 'Customer not found.');
      const { franchiseeCode, email, mobile } = changes;
      let companyName: string | undefined;
      if (franchiseeCode) {
        const franchisee = await tx.franchisee.findUnique({ where: { code: franchiseeCode } });
        if (!franchisee) throw new HttpError(400, 'Select an existing franchisee.');
        companyName = franchisee.name ?? franchisee.city;
      }
      if (mobile && mobile !== current.mobile) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${mobile}))`;
        if ((await mobileMatches(tx, mobile)).some(row => row.id !== id)) {
          throw new HttpError(409, 'This mobile number is already registered.');
        }
      }
      if (email && email !== current.email && await tx.customer.findFirst({
        where: { id: { not: id }, email: { equals: email, mode: 'insensitive' } }, select: { id: true },
      })) throw new HttpError(409, 'This email is already registered.');
      const saved = await tx.customer.updateMany({
        where: { id, updatedAt: new Date(updatedAt) }, data: { ...changes, companyName },
      });
      if (!saved.count) throw new HttpError(409, 'This profile changed. Refresh before editing again.');
      if ((email && email !== current.email) || (mobile && mobile !== current.mobile)) {
        const now = new Date();
        await tx.sessionRecord.updateMany({
          where: { userId: id, role: 'customer', revokedAt: null }, data: { revokedAt: now },
        });
        await tx.$executeRaw`
          UPDATE "OtpStore" SET "expiresAt" = (clock_timestamp() AT TIME ZONE 'UTC') - interval '1 second'
          WHERE "expiresAt" >= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AND (target = ${current.customerCode}
            OR split_part(target, ':', 1) = 'closure' AND split_part(target, ':', 2) IN
              (SELECT id FROM "Ticket" WHERE "customerId" = ${id}))`;
      }
      await recordAuditLog({
        action: 'Customer Updated', actor: session.id, resource: 'Customer:' + current.customerCode,
        details: 'Updated fields: ' + fields.join(', '), ip: getClientIp(request),
      }, tx);
    });
    return Response.json({ success: true });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      return handleApiError(new HttpError(409, 'Contact details already registered.'), 'Customer PATCH');
    }
    return handleApiError(error, 'Customer PATCH');
  }
}
