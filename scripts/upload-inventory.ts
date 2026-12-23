import { prisma } from '../src/lib/prisma';

// Only report aggregates. Unlinked does not necessarily mean abandoned.
async function inventory() {
  const pending = await prisma.attachment.groupBy({
    by: ['uploadedByRole'], where: { ticketId: null },
    _count: true, _sum: { size: true }, _min: { createdAt: true },
  });
  console.log(JSON.stringify(pending));
}

inventory().catch(() => { console.error('Inventory failed'); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
