import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/password-utils';

const prisma = new PrismaClient();

export async function seedDemoData() {
  if (process.env.NODE_ENV === 'production') {
    console.error('❌ FATAL SECURITY VIOLATION: Attempted to run demo seed in a PRODUCTION environment!');
    console.error('Production must have no demo engineers, no demo customers, and no test tickets.');
    process.exit(1);
  }

  console.log('Seeding STAGING/DEMO database with sample fixtures...');

  // Clean existing sample data
  await prisma.auditLog.deleteMany({});
  await prisma.customerConfirmation.deleteMany({});
  await prisma.serviceResolution.deleteMany({});
  await prisma.ticket.deleteMany({});
  await prisma.engineer.deleteMany({});
  await prisma.customer.deleteMany({});
  await prisma.otpStore.deleteMany({});

  // 1. Create Engineers with Individually Hashed Credentials
  const engineerRaj = await prisma.engineer.create({
    data: {
      id: 'eng-1',
      name: 'Raj Kumar',
      email: 'raj.kumar@aitworld.co.in',
      mobile: '+91 98765 43210',
      specialization: 'Industrial Automation & Motor Systems',
      pinHash: hashPassword('749201'),
    },
  });

  const engineerSuresh = await prisma.engineer.create({
    data: {
      id: 'eng-2',
      name: 'Suresh Patel',
      email: 'suresh.patel@aitworld.co.in',
      mobile: '+91 98765 43211',
      specialization: 'Hydraulics & Mechanical Drives',
      pinHash: hashPassword('813524'),
    },
  });

  const engineerAmit = await prisma.engineer.create({
    data: {
      id: 'eng-3',
      name: 'Amit Verma',
      email: 'amit.verma@aitworld.co.in',
      mobile: '+91 98765 43212',
      specialization: 'Electrical & Controller Systems',
      pinHash: hashPassword('624195'),
    },
  });

  // 2. Create Customers
  const customerABC = await prisma.customer.create({
    data: {
      id: 'cus-1',
      customerCode: 'CUS-000124',
      name: 'Rajesh Sharma',
      companyName: 'ABC Industries Pvt Ltd',
      mobile: '+91 98111 22233',
      email: 'service@abcindustries.com',
      address: 'Plot 45, Industrial Area Phase II, Gurgaon, Haryana - 122002',
    },
  });

  const customerApex = await prisma.customer.create({
    data: {
      id: 'cus-2',
      customerCode: 'CUS-000125',
      name: 'Vikram Singh',
      companyName: 'Apex Steel Solutions',
      mobile: '+91 98222 33344',
      email: 'plant.mgr@apexsteel.co.in',
      address: 'Sector 8, Tech Zone, Noida, Uttar Pradesh - 201301',
    },
  });

  // 3. Create Sample Tickets for Customer ABC
  const ticket125 = await prisma.ticket.create({
    data: {
      id: 'tkt-125',
      ticketNumber: 'TKT-2026-00125',
      customerId: customerABC.id,
      productName: 'Industrial Pump X200',
      serialNumber: 'PX200-77821',
      problemDescription: 'Motor not starting. Heavy humming sound observed when power toggled.',
      priority: 'High',
      engineerId: engineerRaj.id,
      visitDate: '2026-09-01',
      status: 'AWAITING_CUSTOMER',
      createdAt: new Date('2026-08-30T10:00:00Z'),
    },
  });

  await prisma.serviceResolution.create({
    data: {
      ticketId: ticket125.id,
      diagnosis: 'Motor winding failure due to power surge. Primary coil insulation breached.',
      workPerformed: 'Replaced defective motor unit with genuine AIT X200 Motor Assembly. Tested voltage drawing and pressure output for 45 minutes under standard workload.',
      partsUsed: 'AIT Motor Assembly Unit M200 (SKU: MTR-X200-99)',
      engineerNotes: 'System functioning within optimal operational parameters.',
      submittedAt: new Date('2026-09-01T11:30:00Z'),
    },
  });

  // Ticket 2: Closed
  const ticket91 = await prisma.ticket.create({
    data: {
      id: 'tkt-91',
      ticketNumber: 'TKT-2026-00091',
      customerId: customerABC.id,
      productName: 'Industrial Pump X100',
      serialNumber: 'PX100-33291',
      problemDescription: 'Coolant leak near main valve joint.',
      priority: 'Medium',
      engineerId: engineerRaj.id,
      visitDate: '2026-08-15',
      status: 'CLOSED',
      createdAt: new Date('2026-08-14T09:00:00Z'),
    },
  });

  await prisma.serviceResolution.create({
    data: {
      ticketId: ticket91.id,
      diagnosis: 'Worn out high-pressure rubber gasket seal.',
      workPerformed: 'Replaced Gasket Seal Set G100 and calibrated torque settings.',
      partsUsed: 'AIT Gasket Seal Set G100',
      submittedAt: new Date('2026-08-15T14:00:00Z'),
    },
  });

  await prisma.customerConfirmation.create({
    data: {
      ticketId: ticket91.id,
      confirmationCode: 'CNF-2026-00091-1029',
      closedBy: 'Customer (Rajesh Sharma)',
      verificationMethod: 'OTP',
      actionType: 'CLOSED',
      confirmedAt: new Date('2026-08-15T15:20:00Z'),
    },
  });

  // Seed Sequence Counter
  await prisma.sequenceCounter.upsert({
    where: { name: 'ticket-2026' },
    update: { lastValue: 125 },
    create: { name: 'ticket-2026', lastValue: 125 },
  });

  console.log('✓ Staging/Demo fixtures seeded successfully (2 customers, 3 engineers, sample tickets).');
}

if (require.main === module || process.argv[1]?.includes('seed-demo')) {
  seedDemoData()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
