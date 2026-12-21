/**
 * Main Database Seed Entrypoint
 * Intelligently delegates based on NODE_ENV and SEED_MODE.
 * - NODE_ENV === 'production' -> Strictly delegates to production bootstrap (zero demo fixtures).
 * - SEED_MODE === 'demo' -> Runs staging/demo fixtures.
 * - Default -> Production-safe bootstrap.
 */

export {};

async function main() {
  const isProduction = process.env.NODE_ENV === 'production';
  const seedMode = process.env.SEED_MODE?.toLowerCase();

  if (isProduction || seedMode !== 'demo') {
    console.log('[SEED] Running safe production bootstrap (zero demo fixtures)...');
    const { seedProduction } = await import('./seed-prod');
    await seedProduction();
  } else {
    console.log('[SEED] Running staging/demo fixture seeding...');
    const { seedDemoData } = await import('./seed-demo');
    await seedDemoData();
  }
}

main().catch((err) => {
  console.error('Seed execution failed:', err);
  process.exit(1);
});
