import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/lib/prisma';
import { signSession, SESSION_COOKIE_NAME } from '../src/lib/auth-session';
import crypto from 'crypto';

// Route Handlers
import { GET as getTickets, POST as createTicket } from '../src/app/api/tickets/route';
import { GET as getTicketDetail } from '../src/app/api/tickets/[id]/route';
import { POST as startTicket } from '../src/app/api/tickets/[id]/start/route';
import { POST as resolveTicket } from '../src/app/api/tickets/[id]/resolution/route';
import { POST as closeTicket } from '../src/app/api/tickets/[id]/close/route';
import { POST as reopenTicket } from '../src/app/api/tickets/[id]/reopen/route';
import { POST as otpHandler } from '../src/app/api/auth/otp/route';

describe('HTTP API Authorization & Integration Tests', () => {
  let customerA: any;
  let customerB: any;
  let engineer1: any;
  let engineer2: any;

  let tokenCustomerA: string;
  let tokenCustomerB: string;
  let tokenEngineer1: string;
  let tokenEngineer2: string;
  let tokenCompany: string;

  const testTicketIds: string[] = [];

  before(async () => {
    // 1. Ensure test customers exist
    customerA = await prisma.customer.upsert({
      where: { email: 'test.customer.a@testait.com' },
      update: {},
      create: {
        customerCode: 'CUS-TEST-A',
        name: 'Test Customer A',
        companyName: 'Acme Testing A',
        mobile: '+91 90000 00001',
        email: 'test.customer.a@testait.com',
        address: 'Test Address A',
      },
    });

    customerB = await prisma.customer.upsert({
      where: { email: 'test.customer.b@testait.com' },
      update: {},
      create: {
        customerCode: 'CUS-TEST-B',
        name: 'Test Customer B',
        companyName: 'Acme Testing B',
        mobile: '+91 90000 00002',
        email: 'test.customer.b@testait.com',
        address: 'Test Address B',
      },
    });

    // 2. Ensure test engineers exist
    engineer1 = await prisma.engineer.upsert({
      where: { email: 'test.eng1@aitworld.co.in' },
      update: {},
      create: {
        id: 'eng-test-1',
        name: 'Test Engineer 1',
        email: 'test.eng1@aitworld.co.in',
        mobile: '+91 90000 11111',
        specialization: 'Hydraulics',
      },
    });

    engineer2 = await prisma.engineer.upsert({
      where: { email: 'test.eng2@aitworld.co.in' },
      update: {},
      create: {
        id: 'eng-test-2',
        name: 'Test Engineer 2',
        email: 'test.eng2@aitworld.co.in',
        mobile: '+91 90000 22222',
        specialization: 'Electronics',
      },
    });

    // 3. Generate signed session cookies
    tokenCustomerA = await signSession({
      role: 'customer',
      id: customerA.id,
      code: customerA.customerCode,
      name: customerA.name,
      email: customerA.email,
    });

    tokenCustomerB = await signSession({
      role: 'customer',
      id: customerB.id,
      code: customerB.customerCode,
      name: customerB.name,
      email: customerB.email,
    });

    tokenEngineer1 = await signSession({
      role: 'engineer',
      id: engineer1.id,
      name: engineer1.name,
      email: engineer1.email,
    });

    tokenEngineer2 = await signSession({
      role: 'engineer',
      id: engineer2.id,
      name: engineer2.name,
      email: engineer2.email,
    });

    tokenCompany = await signSession({
      role: 'company',
      id: 'admin',
      name: 'AIT Administrator',
      email: 'admin@aitworld.co.in',
    });
  });

  after(async () => {
    // Cleanup any created tickets and audit records
    if (testTicketIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { ticketId: { in: testTicketIds } } });
      await prisma.customerConfirmation.deleteMany({ where: { ticketId: { in: testTicketIds } } });
      await prisma.serviceResolution.deleteMany({ where: { ticketId: { in: testTicketIds } } });
      await prisma.ticket.deleteMany({ where: { id: { in: testTicketIds } } });
    }
    await prisma.otpStore.deleteMany({
      where: { target: { in: [customerA.customerCode, customerA.email, 'TEST-REUSE-TARGET', 'TEST-EXPIRED-TARGET'] } },
    });
  });

  function createRequest(
    path: string,
    method: 'GET' | 'POST' = 'GET',
    options?: { token?: string; body?: any }
  ): Request {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (options?.token) {
      headers['cookie'] = `${SESSION_COOKIE_NAME}=${options.token}`;
    }

    return new Request(`http://localhost:3000${path}`, {
      method,
      headers,
      body: options?.body ? JSON.stringify(options.body) : undefined,
    });
  }

  // -------------------------------------------------------------
  // REQUIREMENT 1: unauthenticated → 401
  // -------------------------------------------------------------
  describe('1. Unauthenticated Requests Return 401', () => {
    it('GET /api/tickets unauthenticated -> 401', async () => {
      const req = createRequest('/api/tickets');
      const res = await getTickets(req);
      assert.equal(res.status, 401);
      const data = await res.json();
      assert.equal(data.success, false);
    });

    it('POST /api/tickets unauthenticated -> 401', async () => {
      const req = createRequest('/api/tickets', 'POST', {
        body: { productName: 'Pump', serialNumber: '123', problemDescription: 'Leak' },
      });
      const res = await createTicket(req);
      assert.equal(res.status, 401);
    });

    it('GET /api/tickets/[id] unauthenticated -> 401', async () => {
      const req = createRequest('/api/tickets/tkt-fake-id');
      const res = await getTicketDetail(req, { params: Promise.resolve({ id: 'tkt-fake-id' }) });
      assert.equal(res.status, 401);
    });

    it('POST /api/tickets/[id]/start unauthenticated -> 401', async () => {
      const req = createRequest('/api/tickets/tkt-fake-id/start', 'POST');
      const res = await startTicket(req, { params: Promise.resolve({ id: 'tkt-fake-id' }) });
      assert.equal(res.status, 401);
    });

    it('POST /api/tickets/[id]/resolution unauthenticated -> 401', async () => {
      const req = createRequest('/api/tickets/tkt-fake-id/resolution', 'POST', {
        body: { diagnosis: 'Test', workPerformed: 'Fixed' },
      });
      const res = await resolveTicket(req, { params: Promise.resolve({ id: 'tkt-fake-id' }) });
      assert.equal(res.status, 401);
    });

    it('POST /api/tickets/[id]/close unauthenticated -> 401', async () => {
      const req = createRequest('/api/tickets/tkt-fake-id/close', 'POST', {
        body: { otp: '123456' },
      });
      const res = await closeTicket(req, { params: Promise.resolve({ id: 'tkt-fake-id' }) });
      assert.equal(res.status, 401);
    });

    it('POST /api/tickets/[id]/reopen unauthenticated -> 401', async () => {
      const req = createRequest('/api/tickets/tkt-fake-id/reopen', 'POST', {
        body: { reopenReason: 'Still broken' },
      });
      const res = await reopenTicket(req, { params: Promise.resolve({ id: 'tkt-fake-id' }) });
      assert.equal(res.status, 401);
    });
  });

  // -------------------------------------------------------------
  // REQUIREMENT 2: customer wrong ticket → 403
  // -------------------------------------------------------------
  describe('2. Customer Wrong Ticket Cross-Tenant Isolation Returns 403', () => {
    let ticketAId: string;

    before(async () => {
      // Create ticket belonging to Customer A
      const ticket = await prisma.ticket.create({
        data: {
          ticketNumber: `TKT-TEST-${Date.now()}-A`,
          customerId: customerA.id,
          productName: 'Customer A Machine',
          serialNumber: 'SN-A-01',
          problemDescription: 'Issue on Machine A',
          status: 'AWAITING_CUSTOMER',
        },
      });
      ticketAId = ticket.id;
      testTicketIds.push(ticket.id);
    });

    it('Customer B viewing Customer A ticket -> 403', async () => {
      const req = createRequest(`/api/tickets/${ticketAId}`, 'GET', { token: tokenCustomerB });
      const res = await getTicketDetail(req, { params: Promise.resolve({ id: ticketAId }) });
      assert.equal(res.status, 403);
      const data = await res.json();
      assert.equal(data.success, false);
    });

    it('Customer B attempting to close Customer A ticket -> 403', async () => {
      const req = createRequest(`/api/tickets/${ticketAId}/close`, 'POST', {
        token: tokenCustomerB,
        body: { otp: '123456' },
      });
      const res = await closeTicket(req, { params: Promise.resolve({ id: ticketAId }) });
      assert.equal(res.status, 403);
    });

    it('Customer B attempting to reopen Customer A ticket -> 403', async () => {
      const req = createRequest(`/api/tickets/${ticketAId}/reopen`, 'POST', {
        token: tokenCustomerB,
        body: { reopenReason: 'Unauthorized reopen attempt' },
      });
      const res = await reopenTicket(req, { params: Promise.resolve({ id: ticketAId }) });
      assert.equal(res.status, 403);
    });
  });

  // -------------------------------------------------------------
  // REQUIREMENT 3: engineer wrong ticket → 403
  // -------------------------------------------------------------
  describe('3. Engineer Wrong Ticket Access Returns 403', () => {
    let ticketAssignedToEng1: string;

    before(async () => {
      // Ticket assigned specifically to Engineer 1
      const ticket = await prisma.ticket.create({
        data: {
          ticketNumber: `TKT-TEST-${Date.now()}-E1`,
          customerId: customerA.id,
          engineerId: engineer1.id,
          productName: 'Engineer 1 Machine',
          serialNumber: 'SN-E-01',
          problemDescription: 'Assigned to engineer 1',
          status: 'ASSIGNED',
        },
      });
      ticketAssignedToEng1 = ticket.id;
      testTicketIds.push(ticket.id);
    });

    it('Engineer 2 viewing ticket assigned to Engineer 1 -> 403', async () => {
      const req = createRequest(`/api/tickets/${ticketAssignedToEng1}`, 'GET', { token: tokenEngineer2 });
      const res = await getTicketDetail(req, { params: Promise.resolve({ id: ticketAssignedToEng1 }) });
      assert.equal(res.status, 403);
    });

    it('Engineer 2 starting ticket assigned to Engineer 1 -> 403', async () => {
      const req = createRequest(`/api/tickets/${ticketAssignedToEng1}/start`, 'POST', { token: tokenEngineer2 });
      const res = await startTicket(req, { params: Promise.resolve({ id: ticketAssignedToEng1 }) });
      assert.equal(res.status, 403);
    });

    it('Engineer 2 resolving ticket assigned to Engineer 1 -> 403', async () => {
      const req = createRequest(`/api/tickets/${ticketAssignedToEng1}/resolution`, 'POST', {
        token: tokenEngineer2,
        body: { diagnosis: 'Unauthorized diagnosis attempt', workPerformed: 'Unauthorized work attempt' },
      });
      const res = await resolveTicket(req, { params: Promise.resolve({ id: ticketAssignedToEng1 }) });
      assert.equal(res.status, 403);
    });
  });

  // -------------------------------------------------------------
  // REQUIREMENT 4: company → allowed
  // -------------------------------------------------------------
  describe('4. Company Administrator Access Allowed (200 OK)', () => {
    let ticketCompanyTestId: string;

    before(async () => {
      const ticket = await prisma.ticket.create({
        data: {
          ticketNumber: `TKT-TEST-${Date.now()}-COMP`,
          customerId: customerA.id,
          engineerId: engineer1.id,
          productName: 'Company Admin Scope Machine',
          serialNumber: 'SN-C-01',
          problemDescription: 'Company admin test ticket',
          status: 'ASSIGNED',
        },
      });
      ticketCompanyTestId = ticket.id;
      testTicketIds.push(ticket.id);
    });

    it('Company admin can view any ticket -> 200', async () => {
      const req = createRequest(`/api/tickets/${ticketCompanyTestId}`, 'GET', { token: tokenCompany });
      const res = await getTicketDetail(req, { params: Promise.resolve({ id: ticketCompanyTestId }) });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.success, true);
      assert.equal(data.ticket.id, ticketCompanyTestId);
    });

    it('Company admin can query all tickets list -> 200', async () => {
      const req = createRequest('/api/tickets', 'GET', { token: tokenCompany });
      const res = await getTickets(req);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.success, true);
      assert.ok(Array.isArray(data.tickets));
    });
  });

  // -------------------------------------------------------------
  // REQUIREMENT 5: customer assignment manipulation → rejected
  // -------------------------------------------------------------
  describe('5. Customer Assignment Manipulation Rejected (403)', () => {
    it('Customer attempting to assign an engineerId in ticket creation -> 403 Rejected', async () => {
      const req = createRequest('/api/tickets', 'POST', {
        token: tokenCustomerA,
        body: {
          productName: 'Customer Injected Machine',
          serialNumber: 'SN-MANIP-1',
          problemDescription: 'Customer trying to force assign engineer',
          priority: 'High',
          engineerId: engineer1.id, // Forbidden manipulation!
        },
      });
      const res = await createTicket(req);
      assert.equal(res.status, 403);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.match(data.error, /forbidden|not permitted to assign engineers/i);
    });

    it('Customer attempting to create ticket for another customerId -> 403 Rejected', async () => {
      const req = createRequest('/api/tickets', 'POST', {
        token: tokenCustomerA,
        body: {
          customerId: customerB.id, // Spoofing other customer account!
          productName: 'Spoofed Ticket',
          serialNumber: 'SN-SPOOF-1',
          problemDescription: 'Trying to bill Customer B',
          priority: 'Medium',
        },
      });
      const res = await createTicket(req);
      assert.equal(res.status, 403);
      const data = await res.json();
      assert.equal(data.success, false);
    });
  });

  // -------------------------------------------------------------
  // REQUIREMENT 6, 7, 8: OTP Wrong, Expired, Reused → Rejected
  // -------------------------------------------------------------
  describe('6, 7, 8. OTP Security Verification Tests', () => {
    it('6. OTP wrong -> rejected (401)', async () => {
      // Store a valid OTP in db
      const target = customerA.customerCode;
      const rawOtp = crypto.randomInt(100000, 1000000).toString();
      const otpHash = crypto.createHash('sha256').update(rawOtp).digest('hex');
      await prisma.otpStore.deleteMany({ where: { target } });
      await prisma.otpStore.create({
        data: {
          target,
          otpHash,
          expiresAt: new Date(Date.now() + 5 * 60 * 1000), // 5 min future
        },
      });

      // Submit incorrect OTP
      const req = createRequest('/api/auth/otp', 'POST', {
        body: { action: 'verify', target, otp: String((Number(rawOtp) + 1) % 1000000).padStart(6, '0') },
      });
      const res = await otpHandler(req);
      assert.equal(res.status, 401);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.match(data.message, /incorrect/i);
    });

    it('7. OTP expired -> rejected (401)', async () => {
      const target = customerA.customerCode;
      const rawOtp = crypto.randomInt(100000, 1000000).toString();
      const otpHash = crypto.createHash('sha256').update(rawOtp).digest('hex');
      await prisma.otpStore.deleteMany({ where: { target } });
      // Create record that expired 5 minutes ago
      await prisma.otpStore.create({
        data: {
          target,
          otpHash,
          expiresAt: new Date(Date.now() - 5 * 60 * 1000),
        },
      });

      const req = createRequest('/api/auth/otp', 'POST', {
        body: { action: 'verify', target, otp: rawOtp },
      });
      const res = await otpHandler(req);
      assert.equal(res.status, 401);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.match(data.message, /expired|invalid/i);
    });

    it('8. OTP reused -> rejected (401)', async () => {
      const target = customerA.customerCode;
      const rawOtp = crypto.randomInt(100000, 1000000).toString();
      const otpHash = crypto.createHash('sha256').update(rawOtp).digest('hex');
      await prisma.otpStore.deleteMany({ where: { target } });
      await prisma.otpStore.create({
        data: {
          target,
          otpHash,
          expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        },
      });

      // 1st verification: Should succeed
      const req1 = createRequest('/api/auth/otp', 'POST', {
        body: { action: 'verify', target, otp: rawOtp },
      });
      const res1 = await otpHandler(req1);
      assert.equal(res1.status, 200);

      // 2nd verification with same OTP: Must be REJECTED (record was consumed and deleted)
      const req2 = createRequest('/api/auth/otp', 'POST', {
        body: { action: 'verify', target, otp: rawOtp },
      });
      const res2 = await otpHandler(req2);
      assert.equal(res2.status, 401);
      const data2 = await res2.json();
      assert.equal(data2.success, false);
      assert.match(data2.message, /expired|invalid/i);
    });
  });

  // -------------------------------------------------------------
  // REQUIREMENT 9: reopen invalid state → 409
  // -------------------------------------------------------------
  describe('9. Reopen Invalid State Returns 409 Conflict', () => {
    let newTicketId: string;

    before(async () => {
      // Create ticket in NEW state
      const ticket = await prisma.ticket.create({
        data: {
          ticketNumber: `TKT-TEST-${Date.now()}-NEW`,
          customerId: customerA.id,
          productName: 'Brand New Machine',
          serialNumber: 'SN-N-01',
          problemDescription: 'Ticket is newly created, not awaiting customer or closed',
          status: 'NEW',
        },
      });
      newTicketId = ticket.id;
      testTicketIds.push(ticket.id);
    });

    it('Attempting to reopen a NEW ticket returns 409 Conflict', async () => {
      const req = createRequest(`/api/tickets/${newTicketId}/reopen`, 'POST', {
        token: tokenCustomerA,
        body: { reopenReason: 'Problem persists' },
      });
      const res = await reopenTicket(req, { params: Promise.resolve({ id: newTicketId }) });
      assert.equal(res.status, 409);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.match(data.error, /invalid state transition|cannot be reopened/i);
    });
  });

  // -------------------------------------------------------------
  // REQUIREMENT 10: resolution invalid state → 409
  // -------------------------------------------------------------
  describe('10. Resolution Invalid State Returns 409 Conflict', () => {
    let unstartedTicketId: string;

    before(async () => {
      // Create ticket in ASSIGNED state (not IN_PROGRESS)
      const ticket = await prisma.ticket.create({
        data: {
          ticketNumber: `TKT-TEST-${Date.now()}-NOT-STARTED`,
          customerId: customerA.id,
          engineerId: engineer1.id,
          productName: 'Unstarted Machine',
          serialNumber: 'SN-U-01',
          problemDescription: 'Ticket is assigned but work has not started',
          status: 'ASSIGNED',
        },
      });
      unstartedTicketId = ticket.id;
      testTicketIds.push(ticket.id);
    });

    it('Attempting to submit resolution when ticket is ASSIGNED (not IN_PROGRESS) returns 409 Conflict', async () => {
      const req = createRequest(`/api/tickets/${unstartedTicketId}/resolution`, 'POST', {
        token: tokenEngineer1,
        body: {
          diagnosis: 'Motor burnt',
          workPerformed: 'Replaced winding',
        },
      });
      const res = await resolveTicket(req, { params: Promise.resolve({ id: unstartedTicketId }) });
      assert.equal(res.status, 409);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.match(data.error, /in progress/i);
    });
  });
});
