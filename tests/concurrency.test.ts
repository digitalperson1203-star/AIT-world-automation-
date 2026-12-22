import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/lib/prisma';
import { generateTicketId } from '../src/lib/id-generator';

describe('Concurrent Ticket Creation Stress Test', () => {
  let concurrencyCustomer: any;
  const createdTicketIds: string[] = [];

  before(async () => {
    concurrencyCustomer = await prisma.customer.upsert({
      where: { email: 'concurrency.tester@aitworld.co.in' },
      update: {},
      create: {
        customerCode: 'CUS-CONCUR-01',
        name: 'Concurrency Test Account',
        companyName: 'High Load Simulation Industries',
        mobile: '+91 91111 22222',
        email: 'concurrency.tester@aitworld.co.in',
        address: 'Cluster 9, Industrial Testing Zone',
      },
    });
  });

  after(async () => {
    if (createdTicketIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { ticketId: { in: createdTicketIds } } });
      await prisma.ticket.deleteMany({ where: { id: { in: createdTicketIds } } });
    }
  });

  it('generates 100 unique ticket numbers under 100 simultaneous concurrent creations', async () => {
    const CONCURRENCY_COUNT = 100;
    const startTime = Date.now();

    // Launch 100 ticket creations in parallel
    const creationPromises = Array.from({ length: CONCURRENCY_COUNT }, async (_, index) => {
      const ticketNumber = await generateTicketId();
      const ticket = await prisma.ticket.create({
        data: {
          ticketNumber,
          customerId: concurrencyCustomer.id,
          productName: `High-Load Generator #${index + 1}`,
          serialNumber: `SN-CONCUR-${index + 1}`,
          problemDescription: `Stress test iteration #${index + 1} under simultaneous database sequence access`,
          priority: 'Low',
          status: 'NEW',
        },
      });
      return ticket;
    });

    const results = await Promise.all(creationPromises);
    const durationMs = Date.now() - startTime;

    // Track IDs for teardown
    for (const ticket of results) {
      createdTicketIds.push(ticket.id);
    }

    // Assert exactly 100 tickets created
    assert.equal(results.length, CONCURRENCY_COUNT, `Expected ${CONCURRENCY_COUNT} tickets created`);

    // Assert all ticket numbers match format TKT-YYYY-XXXXX
    const year = new Date().getFullYear();
    const ticketFormatRegex = new RegExp(`^TKT-${year}-\\d{5}$`);
    for (const ticket of results) {
      assert.ok(
        ticketFormatRegex.test(ticket.ticketNumber),
        `Ticket number ${ticket.ticketNumber} must match format TKT-${year}-XXXXX`
      );
    }

    // Assert 100 UNIQUE ticket numbers (Zero duplicates / zero sequence collisions)
    const ticketNumbers = results.map((t) => t.ticketNumber);
    const uniqueNumbers = new Set(ticketNumbers);

    assert.equal(
      uniqueNumbers.size,
      CONCURRENCY_COUNT,
      `Expected ${CONCURRENCY_COUNT} unique ticket numbers, but found ${CONCURRENCY_COUNT - uniqueNumbers.size} duplicates!`
    );

    console.log(
      `✓ Successfully generated and verified ${CONCURRENCY_COUNT} unique tickets concurrently in ${durationMs}ms (avg ${(durationMs / CONCURRENCY_COUNT).toFixed(1)}ms/ticket)`
    );
  });
});
