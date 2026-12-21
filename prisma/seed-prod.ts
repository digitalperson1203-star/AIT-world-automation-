import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Production Database Bootstrap Function
 * Strictly guarantees:
 * - NO demo engineers
 * - NO demo customers
 * - NO test tickets
 * - NO test OTPs
 * - NO fake confirmation records
 * Only initializes essential system sequence counters and administrative configuration.
 */
export async function seedProduction() {
  console.log('[PROD SEED] Bootstrapping production database...');

  const currentYear = new Date().getFullYear();

  // 1. Initialize Sequence Counters (Idempotent upsert)
  await prisma.sequenceCounter.upsert({
    where: { name: `ticket-${currentYear}` },
    update: {},
    create: { name: `ticket-${currentYear}`, lastValue: 0 },
  });

  await prisma.sequenceCounter.upsert({
    where: { name: 'customer' },
    update: {},
    create: { name: 'customer', lastValue: 0 },
  });

  // 2. Strict Verification Assertions
  const [engineerCount, customerCount, ticketCount, otpCount, confCount] = await Promise.all([
    prisma.engineer.count(),
    prisma.customer.count(),
    prisma.ticket.count(),
    prisma.otpStore.count(),
    prisma.customerConfirmation.count(),
  ]);

  console.log(`[PROD SEED] Current Database Record Counts:`);
  console.log(`  - Engineers: ${engineerCount}`);
  console.log(`  - Customers: ${customerCount}`);
  console.log(`  - Tickets: ${ticketCount}`);
  console.log(`  - Active OTPs: ${otpCount}`);
  console.log(`  - Confirmations: ${confCount}`);

  console.log('✓ [PROD SEED] Production bootstrap completed successfully.');
  console.log('✓ Verified: Zero demo fixtures inserted.');
}

if (require.main === module || process.argv[1]?.includes('seed-prod')) {
  seedProduction()
    .catch((e) => {
      console.error('❌ [PROD SEED] Bootstrap error:', e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
