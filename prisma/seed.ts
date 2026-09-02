import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database with multi-ticket customer history...');

  // Clean existing data
  await prisma.auditLog.deleteMany({});
  await prisma.customerConfirmation.deleteMany({});
  await prisma.serviceResolution.deleteMany({});
  await prisma.ticket.deleteMany({});
  await prisma.engineer.deleteMany({});
  await prisma.customer.deleteMany({});
  await prisma.otpStore.deleteMany({});

  // 1. Create Engineers
  const engineerRaj = await prisma.engineer.create({
    data: {
      id: 'eng-1',
      name: 'Raj Kumar',
      email: 'raj.kumar@aitworld.co.in',
      mobile: '+91 98765 43210',
      specialization: 'Industrial Automation & Motor Systems',
    },
  });

  const engineerSuresh = await prisma.engineer.create({
    data: {
      id: 'eng-2',
      name: 'Suresh Patel',
      email: 'suresh.patel@aitworld.co.in',
      mobile: '+91 98765 43211',
      specialization: 'Hydraulics & Mechanical Drives',
    },
  });

  const engineerAmit = await prisma.engineer.create({
    data: {
      id: 'eng-3',
      name: 'Amit Verma',
      email: 'amit.verma@aitworld.co.in',
      mobile: '+91 98765 43212',
      specialization: 'Electrical & Controller Systems',
    },
  });

  // 2. Create Customers
  // Customer A: ABC Industries (CUS-000124)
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

  // Customer B: Apex Steel Solutions (CUS-000125)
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

  // 3. Create 5 Tickets for CUS-000124 (ABC Industries)

  // Ticket 1: TKT-2026-00125 (AWAITING_CUSTOMER)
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

  // Ticket 2: TKT-2026-00091 (CLOSED - Customer Confirmed)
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
      engineerNotes: 'Leak testing passed.',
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

  // Ticket 3: TKT-2026-00042 (REOPENED - Multiple Resolution Cycles preserved)
  const ticket42 = await prisma.ticket.create({
    data: {
      id: 'tkt-42',
      ticketNumber: 'TKT-2026-00042',
      customerId: customerABC.id,
      productName: 'Automation Controller C5',
      serialNumber: 'AC5-9982',
      problemDescription: 'Touch screen unresponsive after firmware update.',
      priority: 'High',
      engineerId: engineerSuresh.id,
      visitDate: '2026-08-02',
      status: 'REOPENED',
      createdAt: new Date('2026-08-01T11:00:00Z'),
    },
  });

  // Initial Resolution
  await prisma.serviceResolution.create({
    data: {
      ticketId: ticket42.id,
      diagnosis: 'Corrupted touch driver configuration file.',
      workPerformed: 'Re-flashed controller v4.2 stable firmware.',
      partsUsed: 'None',
      engineerNotes: 'Refreshed display firmware.',
      submittedAt: new Date('2026-08-02T16:00:00Z'),
    },
  });

  // Reopen Action
  await prisma.customerConfirmation.create({
    data: {
      ticketId: ticket42.id,
      confirmationCode: 'CNF-2026-00042-4411-REOPEN',
      closedBy: 'Customer (Rajesh Sharma)',
      verificationMethod: 'OTP',
      actionType: 'REOPENED',
      reopenReason: 'Problem still exists',
      reopenComments: 'Touchscreen worked for 2 hours then froze again during shift change.',
      confirmedAt: new Date('2026-08-03T09:10:00Z'),
    },
  });

  // Ticket 4: TKT-2026-00020 (CLOSED)
  const ticket20 = await prisma.ticket.create({
    data: {
      id: 'tkt-20',
      ticketNumber: 'TKT-2026-00020',
      customerId: customerABC.id,
      productName: 'High Pressure Valve V10',
      serialNumber: 'PV10-8812',
      problemDescription: 'Annual preventive maintenance and seal inspection.',
      priority: 'Low',
      engineerId: engineerAmit.id,
      visitDate: '2026-07-10',
      status: 'CLOSED',
      createdAt: new Date('2026-07-08T09:00:00Z'),
    },
  });

  await prisma.serviceResolution.create({
    data: {
      ticketId: ticket20.id,
      diagnosis: 'Normal wear and tear. All internal components within safety tolerance.',
      workPerformed: 'Performed routine lubrication, seal inspection, and pressure calibration.',
      partsUsed: 'Valve Lubricant Kit L1',
      engineerNotes: 'PM completed successfully.',
      submittedAt: new Date('2026-07-10T12:00:00Z'),
    },
  });

  await prisma.customerConfirmation.create({
    data: {
      ticketId: ticket20.id,
      confirmationCode: 'CNF-2026-00020-0082',
      closedBy: 'Customer (Rajesh Sharma)',
      verificationMethod: 'OTP',
      actionType: 'CLOSED',
      confirmedAt: new Date('2026-07-10T14:15:00Z'),
    },
  });

  // Ticket 5: TKT-2026-00010 (CLOSED)
  const ticket10 = await prisma.ticket.create({
    data: {
      id: 'tkt-10',
      ticketNumber: 'TKT-2026-00010',
      customerId: customerABC.id,
      productName: 'Flow Sensor FS-500',
      serialNumber: 'FS500-1102',
      problemDescription: 'Calibration drift reported during morning batch run.',
      priority: 'Medium',
      engineerId: engineerRaj.id,
      visitDate: '2026-06-01',
      status: 'CLOSED',
      createdAt: new Date('2026-05-30T14:00:00Z'),
    },
  });

  await prisma.serviceResolution.create({
    data: {
      ticketId: ticket10.id,
      diagnosis: 'Sensor optical lens dirty due to particulate accumulation.',
      workPerformed: 'Cleaned sensor lens and recalibrated zero-point offset.',
      partsUsed: 'Cleaning Kit C-50',
      engineerNotes: 'Sensor readings matched master reference.',
      submittedAt: new Date('2026-06-01T11:00:00Z'),
    },
  });

  await prisma.customerConfirmation.create({
    data: {
      ticketId: ticket10.id,
      confirmationCode: 'CNF-2026-00010-9901',
      closedBy: 'Customer (Rajesh Sharma)',
      verificationMethod: 'OTP',
      actionType: 'CLOSED',
      confirmedAt: new Date('2026-06-01T15:00:00Z'),
    },
  });

  // 4. Create Tickets for Customer B (Apex Steel)
  await prisma.ticket.create({
    data: {
      id: 'tkt-140',
      ticketNumber: 'TKT-2026-00140',
      customerId: customerApex.id,
      productName: 'Hydraulic Press H50',
      serialNumber: 'HP50-11204',
      problemDescription: 'Pressure drop during secondary stroke cycle.',
      priority: 'High',
      engineerId: engineerRaj.id,
      visitDate: '2026-09-02',
      status: 'ASSIGNED',
      createdAt: new Date('2026-09-01T08:00:00Z'),
    },
  });

  console.log('Database seeded with 5 history tickets for CUS-000124!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
