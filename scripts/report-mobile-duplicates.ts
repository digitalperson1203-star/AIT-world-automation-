import { prisma } from '../src/lib/prisma';
import { duplicateMobileCounts } from '../src/lib/customer-mobile';

async function report() {
  const [summary] = await prisma.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    return duplicateMobileCounts(tx);
  });
  console.log(JSON.stringify(summary));
}

report().catch(() => {
  console.error('Unable to produce duplicate counts.');
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
