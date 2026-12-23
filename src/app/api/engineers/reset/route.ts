import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireRole, requireSession, verifyRequestOrigin } from '@/lib/auth-guard';
import { HttpError, handleApiError } from '@/lib/api-error';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { verifyPasswordAsync, timingSafeEqualStr, hashPassword } from '@/lib/password-utils';
import { getClientIp } from '@/lib/security-audit';
import { checkRateLimit, recordFailedAttempt } from '@/lib/rate-limit';
import { recordSecurityAudit } from '@/lib/security-audit';
import { finishRecovery } from '@/lib/staff-recovery';

const recovery = z.object({
  engineerId: z.string().min(1).max(100),
  adminPassword: z.string().min(1).max(1024),
  password: z.string().max(128).refine(value => value.trim().length >= 12),
  identityConfirmed: z.literal(true),
}).strict();

export async function POST(request: Request) {
  try {
    verifyRequestOrigin(request);
    const session = await requireSession(request);
    requireRole('company', session);
    if (session.id !== 'admin') throw new HttpError(403, 'Administrator access required.');
    const result = recovery.safeParse(await parseJsonWithLimit(request));
    if (!result.success) throw new HttpError(400, 'Check identity confirmation and credential fields.');
    const { engineerId, adminPassword, password } = result.data;
    const key = 'staff-recovery:' + session.id;
    if (!(await checkRateLimit(key)).allowed) throw new HttpError(429, 'Please retry in 15 minutes.');
    const hash = process.env.COMPANY_ADMIN_PASSWORD_HASH;
    const valid = hash ? await verifyPasswordAsync(adminPassword, hash)
      : Boolean(process.env.COMPANY_ADMIN_PASSWORD && timingSafeEqualStr(adminPassword, process.env.COMPANY_ADMIN_PASSWORD));
    if (!valid) {
      await recordFailedAttempt(key);
      await recordSecurityAudit({ event: 'LOGIN_FAILURE', role: session.role, actor: session.id,
        ip: getClientIp(request), resource: 'Engineer recovery', details: 'Reauthentication failed' });
      throw new HttpError(403, 'Administrator verification failed.');
    }
    if (password === adminPassword) throw new HttpError(400, 'Choose a separate engineer access key.');
    await finishRecovery({ role: 'engineer', id: engineerId, actor: session.id,
      pinHash: hashPassword(password), ip: getClientIp(request) });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error, 'Engineer recovery');
  }
}
