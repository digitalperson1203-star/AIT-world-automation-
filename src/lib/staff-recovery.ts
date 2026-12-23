import { prisma } from './prisma';
import { recordAuditLog } from './audit-service';
import { HttpError } from './api-error';

type Recovery = { actor: string; ip?: string } & (
  { role: 'engineer'; id: string; pinHash: string } | { role: 'company'; id: 'admin' }
);

export async function finishRecovery(input: Recovery) {
  return prisma.$transaction(async tx => {
    if (input.role === 'engineer') {
      const changed = await tx.engineer.updateMany({
        where: { id: input.id }, data: { pinHash: input.pinHash },
      });
      if (!changed.count) throw new HttpError(404, 'Engineer not found.');
    }
    const revoked = await tx.sessionRecord.updateMany({
      where: { userId: input.id, role: input.role, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await recordAuditLog({
      action: 'STAFF_ACCESS_RECOVERED', actor: input.actor, ip: input.ip,
      resource: input.role + ':' + input.id,
      details: 'Credential rotated. Sessions revoked: ' + revoked.count,
    }, tx);
    return revoked.count;
  });
}
