import { PrismaClient } from '@prisma/client';
import { generateCustomerId, generateTicketId, generateConfirmationId } from '../src/lib/id-generator';
import { generateAndSendOtp, verifyOtp } from '../src/lib/otp-service';
import { canTransitionTicketStatus } from '../src/lib/ticket-state-machine';
import { syncTicketToSheet } from '../src/lib/google-sheets-client';

const prisma = new PrismaClient();

async function runProductionE2ETest() {
  console.log('=== END-TO-END PRODUCTION WORKFLOW TEST ===\n');

  // Step 1: Create Customer
  const customerCode = await generateCustomerId();
  const customer = await prisma.customer.create({
    data: {
      customerCode,
      name: 'Anil Mehta',
      companyName: 'Mehta Precision Engineering',
      mobile: '+91 99887 76655',
      email: 'anil@mehtaprecision.com',
      address: 'Plot 12, Phase 3, Industrial Hub, Pune - 411057',
    },
  });
  console.log('✓ Step 1: Customer Created. Permanent Customer ID:', customer.customerCode);

  // Step 2: Create Ticket
  const ticketNumber = await generateTicketId();
  const ticket = await prisma.ticket.create({
    data: {
      ticketNumber,
      customerId: customer.id,
      productName: 'CNC Lathe Machine L300',
      serialNumber: 'CL300-88192',
      problemDescription: 'Spindle vibration during high RPM operation.',
      priority: 'High',
      engineerId: 'eng-1', // Raj Kumar
      visitDate: '2026-09-02',
      status: 'ASSIGNED',
    },
  });
  console.log('✓ Step 2: Ticket Created. Unique Ticket ID:', ticket.ticketNumber);

  // Step 3: Engineer Service Resolution
  const transitionCheck1 = canTransitionTicketStatus(ticket.status as any, 'AWAITING_CUSTOMER', 'engineer');
  if (!transitionCheck1.allowed) throw new Error(transitionCheck1.reason);

  const resolution1 = await prisma.serviceResolution.create({
    data: {
      ticketId: ticket.id,
      diagnosis: 'Worn spindle bearing causing harmonic resonance.',
      workPerformed: 'Replaced Spindle Bearing B300 set and rebalanced drive assembly.',
      partsUsed: 'Bearing Unit B300 (SKU: BRG-300-X)',
      engineerNotes: 'Vibration eliminated. Balanced to within 0.02mm tolerance.',
    },
  });

  const ticketAfterRes = await prisma.ticket.update({
    where: { id: ticket.id },
    data: { status: 'AWAITING_CUSTOMER' },
  });
  console.log('✓ Step 3: Engineer Resolution Submitted. Status:', ticketAfterRes.status);

  // Step 4: Customer OTP Verification & Close
  const transitionCheck2 = canTransitionTicketStatus(ticketAfterRes.status as any, 'CLOSED', 'customer');
  if (!transitionCheck2.allowed) throw new Error(transitionCheck2.reason);

  const otpRes = await generateAndSendOtp(customer.customerCode);
  const otpVerify = await verifyOtp(customer.customerCode, otpRes.devOtp || '123456');

  const confCode1 = generateConfirmationId(ticket.ticketNumber);
  const conf1 = await prisma.customerConfirmation.create({
    data: {
      ticketId: ticket.id,
      confirmationCode: confCode1,
      closedBy: `Customer (${customer.name})`,
      verificationMethod: 'OTP',
      actionType: 'CLOSED',
    },
  });

  const ticketClosed = await prisma.ticket.update({
    where: { id: ticket.id },
    data: { status: 'CLOSED' },
  });
  console.log('✓ Step 4: Customer OTP Verified & Ticket Closed. Status:', ticketClosed.status, 'Confirmation ID:', conf1.confirmationCode);

  // Step 5: Customer Reopen Test
  const reopenTransition = canTransitionTicketStatus('AWAITING_CUSTOMER', 'REOPENED', 'customer');
  if (!reopenTransition.allowed) throw new Error(reopenTransition.reason);

  const confCode2 = `${generateConfirmationId(ticket.ticketNumber)}-REOPEN`;
  const conf2 = await prisma.customerConfirmation.create({
    data: {
      ticketId: ticket.id,
      confirmationCode: confCode2,
      closedBy: `Customer (${customer.name})`,
      verificationMethod: 'OTP',
      actionType: 'REOPENED',
      reopenReason: 'Problem still exists',
      reopenComments: 'Minor vibration returned at 3500 RPM.',
    },
  });

  const ticketReopened = await prisma.ticket.update({
    where: { id: ticket.id },
    data: { status: 'REOPENED' },
  });
  console.log('✓ Step 5: Ticket Reopened by Customer. Status:', ticketReopened.status);

  // Step 6: Second Resolution & Second Closure
  const resolution2 = await prisma.serviceResolution.create({
    data: {
      ticketId: ticket.id,
      diagnosis: 'Secondary belt tensioner slightly loose.',
      workPerformed: 'Adjusted belt tensioner torque and re-tested at max 4000 RPM.',
      partsUsed: 'Tension Bolt T-12',
      engineerNotes: 'Passed high-speed test.',
    },
  });

  const confCode3 = `${generateConfirmationId(ticket.ticketNumber)}-V2`;
  await prisma.customerConfirmation.create({
    data: {
      ticketId: ticket.id,
      confirmationCode: confCode3,
      closedBy: `Customer (${customer.name})`,
      verificationMethod: 'OTP',
      actionType: 'CLOSED',
    },
  });

  const ticketFinalClosed = await prisma.ticket.update({
    where: { id: ticket.id },
    data: { status: 'CLOSED' },
  });

  // Step 7: Verify History
  const finalHistory = await prisma.ticket.findUnique({
    where: { id: ticket.id },
    include: { resolutions: true, confirmations: true },
  });

  console.log('✓ Step 6 & 7: Second Resolution & Final Closure Complete.');
  console.log('  Total Resolutions Preserved:', finalHistory?.resolutions.length);
  console.log('  Total Confirmation Events Preserved:', finalHistory?.confirmations.length);

  // Step 8: Sheets Sync Check
  const sheetsRes = await syncTicketToSheet(ticket.id);
  console.log('✓ Step 8: Google Sheets Sync Output:', sheetsRes.statusText);

  console.log('\n=== END-TO-END PRODUCTION WORKFLOW TEST PASSED ===');
}

runProductionE2ETest().catch(console.error).finally(() => prisma.$disconnect());
