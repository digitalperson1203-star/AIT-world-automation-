import { finishRecovery } from '../src/lib/staff-recovery';
import { prisma } from '../src/lib/prisma';

// Run from the trusted operator console after rotating the hosted secret.
async function main() {
  const operator = process.env.RECOVERY_OPERATOR?.trim();
  if (!operator || !/^[a-zA-Z0-9._@-]{2,100}$/.test(operator) ||
      !process.argv.includes('--confirm-rotated')) throw new Error();
  await finishRecovery({ role: 'company', id: 'admin', actor: 'Operator:' + operator });
  console.log('Admin sessions revoked and recovery audited.');
}
main().catch(() => {
  console.error('Recovery incomplete. Check operator identity, rotation confirmation and database access.');
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
