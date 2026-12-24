import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireRole, requireSession, verifyRequestOrigin } from '@/lib/auth-guard';
import { handleApiError, HttpError } from '@/lib/api-error';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { recordAuditLog } from '@/lib/audit-service';
import { getClientIp } from '@/lib/security-audit';
import { kinds, templateError } from '@/lib/email-templates';
import { emailSchema } from '@/lib/validations';

const input = z.union([
  z.object({ kind: z.enum(kinds), subject: z.string().trim().min(1).max(180),
    body: z.string().trim().min(1).max(4000), version: z.iso.datetime().nullable(),
    preset: z.object({ id: z.string().min(1).max(50).optional(), name: z.string().trim().min(1).max(80) }).strict().optional(),
  }).strict(),
  z.object({ code: z.string().min(1).max(40), email: emailSchema.or(z.literal('')),
    previous: z.string().nullable() }).strict(),
]);

export async function PUT(request: Request) {
  try {
    verifyRequestOrigin(request);
    const session = await requireSession(request);
    requireRole('company', session);
    if (session.id !== 'admin') throw new HttpError(403, 'Administrator access required.');
    const parsed = input.safeParse(await parseJsonWithLimit(request));
    if (!parsed.success) throw new HttpError(400, 'Check the required fields and email address.');
    const data = parsed.data;
    const conflict = new HttpError(409, 'This record changed. Reload before saving.');
    const result = await prisma.$transaction(async tx => {
      const audit = { actor: session.id, ip: getClientIp(request) };
      if ('code' in data) {
        const email = data.email || null;
        const saved = await tx.franchisee.updateMany({ where: { code: data.code, email: data.previous }, data: { email } });
        if (!saved.count) throw conflict;
        await recordAuditLog({ ...audit, action: 'Franchisee Email Updated', resource: 'Franchisee:' + data.code }, tx);
        return { email };
      }
      const { kind, subject, body, version } = data;
      const error = templateError(kind, data);
      if (error) throw new HttpError(400, error);
      if (data.preset) {
        const { id, name } = data.preset;
        if (!!id !== !!version) throw conflict;
        const saved = id && version
          ? await tx.emailPreset.update({ where: { id, kind, updatedAt: new Date(version) }, data: { name, subject, body } })
          : await tx.emailPreset.create({ data: { name, kind, subject, body } });
        await recordAuditLog({ ...audit, action: id ? 'Email Preset Updated' : 'Email Preset Created',
          resource: 'EmailPreset:' + saved.id }, tx);
        return { kind, version: saved.updatedAt, subject, body, preset: { id: saved.id, name } };
      }
      const saved = version
        ? await tx.emailTemplate.update({ where: { kind, updatedAt: new Date(version) }, data: { subject, body } })
        : await tx.emailTemplate.create({ data: { kind, subject, body } });
      await recordAuditLog({ ...audit, action: 'Email Template Updated', resource: 'EmailTemplate:' + kind }, tx);
      return { version: saved.updatedAt, subject, body };
    });
    return Response.json(result);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && ['P2002', 'P2025'].includes(String(error.code))) {
      if (error.code === 'P2002' && 'meta' in error && JSON.stringify(error.meta ?? {}).includes('name')) {
        return Response.json({ message: 'That template name is taken. Choose another name.' }, { status: 409 });
      }
      return Response.json({ message: 'This template changed. Reload before saving.' }, { status: 409 });
    }
    return handleApiError(error, 'Email template update');
  }
}
