import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEmail, normalizePhoneNumber } from '../src/lib/validations';
import { parseJsonWithLimit } from '../src/lib/payload-guard';
import { toCustomerTicketDto, toEngineerTicketDto } from '../src/lib/ticket-dto';
import { recordAuditLog, verifyAuditLogChain, computeAuditHash } from '../src/lib/audit-service';
import { prisma } from '../src/lib/prisma';

describe('Normalization, Payload Limits, DTOs & Tamper-Aware Audit Logging Suite', () => {
  // --------------------------------------------------------------------------
  // 1. Email Normalization Tests (Item 68)
  // --------------------------------------------------------------------------
  describe('1. Email Normalization (Item 68)', () => {
    it('normalizes uppercase and mixed-case emails to lowercase', () => {
      assert.equal(normalizeEmail('John@Example.com'), 'john@example.com');
      assert.equal(normalizeEmail('SERVICE.ADMIN@AITWORLD.CO.IN'), 'service.admin@aitworld.co.in');
    });

    it('trims leading and trailing whitespace', () => {
      assert.equal(normalizeEmail('   user@testing.com   '), 'user@testing.com');
      assert.equal(normalizeEmail('\tCustomer@Domain.org\n'), 'customer@domain.org');
    });
  });

  // --------------------------------------------------------------------------
  // 2. Mobile Number Normalization Tests (Item 69)
  // --------------------------------------------------------------------------
  describe('2. Mobile Number Normalization to E.164 (Item 69)', () => {
    it('normalizes standard 10-digit Indian numbers to E.164 (+91XXXXXXXXXX)', () => {
      assert.equal(normalizePhoneNumber('9876543210'), '+919876543210');
    });

    it('normalizes formatted numbers with spaces and dashes', () => {
      assert.equal(normalizePhoneNumber('+91 98765 43210'), '+919876543210');
      assert.equal(normalizePhoneNumber('+91-98765-43210'), '+919876543210');
      assert.equal(normalizePhoneNumber('(98765) 43210'), '+919876543210');
    });

    it('normalizes numbers with leading 0 prefix', () => {
      assert.equal(normalizePhoneNumber('09876543210'), '+919876543210');
    });

    it('normalizes numbers starting with country code 91 without plus', () => {
      assert.equal(normalizePhoneNumber('919876543210'), '+919876543210');
    });

    it('preserves existing valid international E.164 numbers', () => {
      assert.equal(normalizePhoneNumber('+14155552671'), '+14155552671');
      assert.equal(normalizePhoneNumber('+447911123456'), '+447911123456');
    });
  });

  // --------------------------------------------------------------------------
  // 3. Request Payload Size Protection (Item 67)
  // --------------------------------------------------------------------------
  describe('3. Request Payload Size Protection (Item 67)', () => {
    it('allows valid request payloads under limit', async () => {
      const payload = { test: 'normal payload within limits' };
      const req = new Request('http://localhost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const parsed = await parseJsonWithLimit(req, 1024); // 1KB limit
      assert.equal(parsed.test, 'normal payload within limits');
    });

    it('rejects oversized request payloads with HTTP 413', async () => {
      const largeString = 'A'.repeat(2048); // 2KB payload
      const req = new Request('http://localhost', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': '2050',
        },
        body: JSON.stringify({ data: largeString }),
      });

      try {
        await parseJsonWithLimit(req, 1024); // 1KB limit
        assert.fail('Should have rejected oversized payload');
      } catch (err: any) {
        assert.equal(err.status, 413);
        assert.ok(err.message.includes('exceeds limit'));
      }
    });
  });

  // --------------------------------------------------------------------------
  // 4. Customer Data Minimization & DTO Sanitization (Item 65)
  // --------------------------------------------------------------------------
  describe('4. Customer Data Minimization DTO (Item 65)', () => {
    const rawPrismaTicket = {
      id: 'cuid_secret_db_id_123',
      ticketNumber: 'TKT-2026-00999',
      customerId: 'cus_db_id_456',
      engineerId: 'eng_db_id_789',
      productName: 'Heavy Industrial Motor',
      serialNumber: 'SN-9021',
      problemDescription: 'Coil temperature exceeding tolerance',
      priority: 'High',
      status: 'AWAITING_CUSTOMER',
      sheetSyncStatus: 'SYNCED',
      sheetSyncAttempts: 2,
      sheetLastSyncError: null,
      createdAt: new Date('2026-09-01T10:00:00Z'),
      updatedAt: new Date('2026-09-01T14:00:00Z'),
      customer: {
        id: 'cus_db_id_456',
        customerCode: 'CUS-000124',
        name: 'Rajesh Sharma',
        companyName: 'ABC Industries',
        mobile: '+919811122233',
        address: 'Plot 45, Phase II',
      },
      engineer: {
        id: 'eng_db_id_789',
        name: 'Raj Kumar',
        email: 'raj.kumar@aitworld.co.in',
        mobile: '+919876543210',
        specialization: 'Motors',
        pinHash: 'sensitive_hash_salt',
      },
      resolutions: [
        {
          id: 'res_1',
          diagnosis: 'Stator winding insulation damaged',
          workPerformed: 'Rewound stator coil and re-varnished assembly',
          partsUsed: 'Insulation Varnish V1',
          engineerNotes: 'INTERNAL NOTE: Customer was running over-voltage at 460V',
          submittedAt: new Date('2026-09-01T12:00:00Z'),
        },
      ],
      confirmations: [],
      auditLogs: [
        {
          id: 'audit_1',
          action: 'Ticket Created',
          actor: 'ADMIN',
          ip: '192.168.1.1',
        },
      ],
    };

    it('customer DTO omits internal IDs, engineer notes, audit logs, and admin sync metadata', () => {
      const customerDto = toCustomerTicketDto(rawPrismaTicket);

      // Verify safe public identifiers exist
      assert.equal(customerDto.ticketNumber, 'TKT-2026-00999');
      assert.equal(customerDto.customer?.customerCode, 'CUS-000124');
      assert.equal(customerDto.resolutions[0].diagnosis, 'Stator winding insulation damaged');

      // Verify STRICT OMISSIONS for customer view
      assert.equal((customerDto as any).id, undefined, 'Internal database ID must be omitted');
      assert.equal((customerDto as any).customerId, undefined, 'Internal customer ID must be omitted');
      assert.equal((customerDto as any).engineerId, undefined, 'Internal engineer ID must be omitted');
      assert.equal((customerDto as any).sheetSyncStatus, undefined, 'sheetSyncStatus must be omitted');
      assert.equal((customerDto as any).auditLogs, undefined, 'Internal audit logs must be omitted');
      assert.equal((customerDto.resolutions[0] as any).engineerNotes, undefined, 'Internal engineerNotes must be omitted');
      assert.equal((customerDto.engineer as any)?.pinHash, undefined, 'Engineer pinHash must never leak');
      assert.equal((customerDto.engineer as any)?.mobile, undefined, 'Engineer personal phone must not leak to customer');
    });

    it('engineer DTO preserves technical resolution notes for service continuity', () => {
      const engineerDto = toEngineerTicketDto(rawPrismaTicket);

      assert.equal(engineerDto.resolutions[0].engineerNotes, 'INTERNAL NOTE: Customer was running over-voltage at 460V');
      assert.equal(engineerDto.customer?.mobile, '+919811122233');
      assert.equal((engineerDto as any).sheetSyncStatus, undefined, 'Admin sync credentials omitted');
    });
  });

  // --------------------------------------------------------------------------
  // 5. Tamper-Aware Cryptographic Audit Logging (Item 70)
  // --------------------------------------------------------------------------
  describe('5. Tamper-Aware Audit Logging (Item 70)', () => {
    let testAuditTicket: any;
    let testCustomer: any;

    before(async () => {
      testCustomer = await prisma.customer.upsert({
        where: { email: 'audit.test.customer@aitworld.co.in' },
        update: {},
        create: {
          customerCode: 'CUS-AUDIT-01',
          name: 'Audit Test Customer',
          companyName: 'Audit Testing Inc',
          mobile: '+91 97777 88888',
          email: 'audit.test.customer@aitworld.co.in',
          address: 'Audit Testing Lab',
        },
      });

      testAuditTicket = await prisma.ticket.create({
        data: {
          ticketNumber: `TKT-AUDIT-${Date.now().toString().slice(-5)}`,
          customerId: testCustomer.id,
          productName: 'Audit Test Pump',
          serialNumber: 'SN-AUDIT-01',
          problemDescription: 'Audit test record',
          priority: 'Low',
          status: 'NEW',
        },
      });
    });

    after(async () => {
      if (testAuditTicket) {
        await prisma.auditLog.deleteMany({ where: { ticketId: testAuditTicket.id } });
        await prisma.ticket.deleteMany({ where: { id: testAuditTicket.id } });
      }
      if (testCustomer) {
        await prisma.customer.deleteMany({ where: { id: testCustomer.id } });
      }
    });

    it('creates an append-only cryptographic hash chain across audit entries', async () => {
      // 1. First audit entry
      const log1 = await recordAuditLog({
        ticketId: testAuditTicket.id,
        action: 'TICKET_CREATED',
        actor: 'Customer (CUS-000124)',
        resource: `Ticket:${testAuditTicket.ticketNumber}`,
        beforeState: null,
        afterState: 'NEW',
        reason: 'Customer reported machine breakdown',
        ip: '127.0.0.1',
      });

      assert.equal(log1.prevHash, 'GENESIS');
      assert.ok(log1.hash && log1.hash.length === 64, 'Entry must have a 64-character SHA-256 hash');

      // 2. Second audit entry (chained to log1)
      const log2 = await recordAuditLog({
        ticketId: testAuditTicket.id,
        action: 'ENGINEER_ASSIGNED',
        actor: 'Company Admin',
        resource: `Ticket:${testAuditTicket.ticketNumber}`,
        beforeState: 'NEW',
        afterState: 'ASSIGNED',
        reason: 'Assigned specialist',
        ip: '127.0.0.1',
      });

      assert.equal(log2.prevHash, log1.hash, 'Second log prevHash must equal first log hash');
      assert.ok(log2.hash && log2.hash.length === 64);

      // 3. Verify cryptographic integrity of the chain
      const verification = await verifyAuditLogChain(testAuditTicket.id);
      assert.equal(verification.isValid, true, 'Audit log chain must be valid');
      assert.equal(verification.totalRecords, 2);
    });

    it('detects tampering when an audit log entry is modified', async () => {
      const logs = await prisma.auditLog.findMany({
        where: { ticketId: testAuditTicket.id },
        orderBy: { timestamp: 'asc' },
      });
      assert.ok(logs.length >= 2);

      const targetLog = logs[0];

      // Simulate an unauthorized database tampering attack
      await prisma.auditLog.update({
        where: { id: targetLog.id },
        data: { reason: 'TAMPERED: Altered reason by malicious actor' },
      });

      // Verify the chain: MUST FAIL
      const tamperedCheck = await verifyAuditLogChain(testAuditTicket.id);
      assert.equal(tamperedCheck.isValid, false, 'Tampered audit log chain must fail verification!');
      assert.equal(tamperedCheck.violatedRecordId, targetLog.id);
      assert.ok(tamperedCheck.reason?.includes('Tamper detected'));

      // Revert tampering
      await prisma.auditLog.update({
        where: { id: targetLog.id },
        data: { reason: 'Customer reported machine breakdown' },
      });

      // Verification should pass again
      const restoredCheck = await verifyAuditLogChain(testAuditTicket.id);
      assert.equal(restoredCheck.isValid, true, 'Restored audit chain must pass verification');
    });
  });
});
