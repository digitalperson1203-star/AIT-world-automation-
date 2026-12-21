import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/lib/prisma';
import { signSession, SESSION_COOKIE_NAME } from '../src/lib/auth-session';

// API Handlers
import { GET as getTickets, POST as createTicket } from '../src/app/api/tickets/route';
import { GET as getTicketDetail } from '../src/app/api/tickets/[id]/route';
import { POST as startTicket } from '../src/app/api/tickets/[id]/start/route';
import { POST as resolveTicket } from '../src/app/api/tickets/[id]/resolution/route';
import { POST as closeTicket } from '../src/app/api/tickets/[id]/close/route';
import { POST as reopenTicket } from '../src/app/api/tickets/[id]/reopen/route';
import { GET as getSheetsSync, POST as postSheetsSync } from '../src/app/api/sheets-sync/route';
import { GET as getEngineers } from '../src/app/api/engineers/route';
import { GET as getCustomers, POST as createCustomer } from '../src/app/api/customers/route';
import { generateAndSendOtp } from '../src/lib/otp-service';

describe('Resource Authorization Matrix Verification Suite', () => {
  let customerA: any;
  let customerB: any;
  let engineer1: any;
  let engineer2: any;

  let tokenCustomerA: string;
  let tokenCustomerB: string;
  let tokenEngineer1: string;
  let tokenEngineer2: string;
  let tokenCompany: string;

  let sharedTicket: any;
  const createdTicketIds: string[] = [];

  function makeRequest(
    method: 'GET' | 'POST',
    url: string,
    token?: string,
    body?: any
  ): Request {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['cookie'] = `${SESSION_COOKIE_NAME}=${token}`;
    }

    const init: RequestInit = {
      method,
      headers,
    };
    if (body) {
      init.body = JSON.stringify(body);
    }
    return new Request(url, init);
  }

  before(async () => {
    // 1. Setup test entities
    customerA = await prisma.customer.upsert({
      where: { email: 'matrix.customer.a@testait.com' },
      update: {},
      create: {
        customerCode: 'CUS-MAT-A',
        name: 'Matrix Customer A',
        companyName: 'Matrix Testing Corp A',
        mobile: '+91 99999 11111',
        email: 'matrix.customer.a@testait.com',
        address: 'Matrix Test Address A',
      },
    });

    customerB = await prisma.customer.upsert({
      where: { email: 'matrix.customer.b@testait.com' },
      update: {},
      create: {
        customerCode: 'CUS-MAT-B',
        name: 'Matrix Customer B',
        companyName: 'Matrix Testing Corp B',
        mobile: '+91 99999 22222',
        email: 'matrix.customer.b@testait.com',
        address: 'Matrix Test Address B',
      },
    });

    engineer1 = await prisma.engineer.upsert({
      where: { email: 'matrix.eng1@aitworld.co.in' },
      update: {},
      create: {
        id: 'eng-mat-1',
        name: 'Matrix Engineer 1',
        email: 'matrix.eng1@aitworld.co.in',
        mobile: '+91 99999 33333',
        specialization: 'Motors',
      },
    });

    engineer2 = await prisma.engineer.upsert({
      where: { email: 'matrix.eng2@aitworld.co.in' },
      update: {},
      create: {
        id: 'eng-mat-2',
        name: 'Matrix Engineer 2',
        email: 'matrix.eng2@aitworld.co.in',
        mobile: '+91 99999 44444',
        specialization: 'Hydraulics',
      },
    });

    // 2. Mint session tokens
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
      name: 'AIT Admin',
      email: 'admin@aitworld.co.in',
    });

    // 3. Create a shared test ticket assigned to engineer1 for customerA
    sharedTicket = await prisma.ticket.create({
      data: {
        ticketNumber: `TKT-MAT-${Date.now().toString().slice(-5)}`,
        customerId: customerA.id,
        engineerId: engineer1.id,
        productName: 'Matrix Centrifugal Pump',
        serialNumber: 'MAT-9900',
        problemDescription: 'High vibration during matrix load test',
        priority: 'High',
        status: 'ASSIGNED',
      },
    });
    createdTicketIds.push(sharedTicket.id);
  });

  after(async () => {
    if (createdTicketIds.length > 0) {
      await prisma.customerConfirmation.deleteMany({ where: { ticketId: { in: createdTicketIds } } });
      await prisma.serviceResolution.deleteMany({ where: { ticketId: { in: createdTicketIds } } });
      await prisma.auditLog.deleteMany({ where: { ticketId: { in: createdTicketIds } } });
      await prisma.ticket.deleteMany({ where: { id: { in: createdTicketIds } } });
    }
  });

  // --------------------------------------------------------------------------
  // Row 1: View all tickets
  // --------------------------------------------------------------------------
  describe('Matrix Row 1: View all tickets', () => {
    it('Company: ✅ Allowed (200)', async () => {
      const req = makeRequest('GET', 'http://localhost/api/tickets', tokenCompany);
      const res = await getTickets(req);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.success, true);
    });

    it('Engineer: ❌ Restricted to own assigned tickets only', async () => {
      const req = makeRequest('GET', 'http://localhost/api/tickets', tokenEngineer1);
      const res = await getTickets(req);
      assert.equal(res.status, 200);
      const data = await res.json();
      for (const t of data.tickets) {
        // Engineer cannot see tickets assigned to others
        if (t.engineer) {
          assert.equal(t.engineer.name, engineer1.name);
        }
      }
    });

    it('Customer: ❌ Restricted to own tickets only', async () => {
      const req = makeRequest('GET', 'http://localhost/api/tickets', tokenCustomerB);
      const res = await getTickets(req);
      assert.equal(res.status, 200);
      const data = await res.json();
      for (const t of data.tickets) {
        assert.equal(t.customer.customerCode, customerB.customerCode);
      }
    });

    it('Public: ❌ Denied (401)', async () => {
      const req = makeRequest('GET', 'http://localhost/api/tickets');
      const res = await getTickets(req);
      assert.equal(res.status, 401);
    });
  });

  // --------------------------------------------------------------------------
  // Row 2: View own assigned ticket
  // --------------------------------------------------------------------------
  describe('Matrix Row 2: View own assigned ticket', () => {
    it('Company: ✅ Allowed (200)', async () => {
      const req = makeRequest('GET', `http://localhost/api/tickets/${sharedTicket.id}`, tokenCompany);
      const res = await getTicketDetail(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 200);
    });

    it('Assigned Engineer: ✅ Allowed (200)', async () => {
      const req = makeRequest('GET', `http://localhost/api/tickets/${sharedTicket.id}`, tokenEngineer1);
      const res = await getTicketDetail(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 200);
    });

    it('Unassigned Engineer: ❌ Denied (403)', async () => {
      const req = makeRequest('GET', `http://localhost/api/tickets/${sharedTicket.id}`, tokenEngineer2);
      const res = await getTicketDetail(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 403);
    });

    it('Ticket Owner Customer: ✅ Allowed (200)', async () => {
      const req = makeRequest('GET', `http://localhost/api/tickets/${sharedTicket.id}`, tokenCustomerA);
      const res = await getTicketDetail(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 200);
    });

    it('Other Customer: ❌ Denied (403)', async () => {
      const req = makeRequest('GET', `http://localhost/api/tickets/${sharedTicket.id}`, tokenCustomerB);
      const res = await getTicketDetail(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 403);
    });

    it('Public: ❌ Denied (401)', async () => {
      const req = makeRequest('GET', `http://localhost/api/tickets/${sharedTicket.id}`);
      const res = await getTicketDetail(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 401);
    });
  });

  // --------------------------------------------------------------------------
  // Row 3: Create ticket
  // --------------------------------------------------------------------------
  describe('Matrix Row 3: Create ticket', () => {
    it('Company: ✅ Allowed (200)', async () => {
      const req = makeRequest('POST', 'http://localhost/api/tickets', tokenCompany, {
        customerId: customerA.id,
        productName: 'Company Created Pump',
        problemDescription: 'Pressure calibration check',
        priority: 'Low',
      });
      const res = await createTicket(req);
      assert.equal(res.status, 200);
      const data = await res.json();
      if (data.ticket?.id) createdTicketIds.push(data.ticket.id);
    });

    it('Customer: ✅ Allowed for own account (200)', async () => {
      const req = makeRequest('POST', 'http://localhost/api/tickets', tokenCustomerA, {
        customerId: customerA.id,
        productName: 'Customer Created Pump',
        problemDescription: 'Seal ring issue',
        priority: 'Medium',
      });
      const res = await createTicket(req);
      assert.equal(res.status, 200);
      const data = await res.json();
      if (data.ticket?.id) createdTicketIds.push(data.ticket.id);
    });

    it('Customer attempting to assign engineer: ❌ Denied (403)', async () => {
      const req = makeRequest('POST', 'http://localhost/api/tickets', tokenCustomerA, {
        customerId: customerA.id,
        productName: 'Customer Bypass Pump',
        problemDescription: 'Attempting engineer assignment',
        engineerId: engineer1.id,
      });
      const res = await createTicket(req);
      assert.equal(res.status, 403);
    });

    it('Engineer: ❌ Denied (403)', async () => {
      const req = makeRequest('POST', 'http://localhost/api/tickets', tokenEngineer1, {
        customerId: customerA.id,
        productName: 'Engineer Created Pump',
        problemDescription: 'Engineers cannot create tickets',
      });
      const res = await createTicket(req);
      assert.equal(res.status, 403);
    });

    it('Public: ❌ Denied (401)', async () => {
      const req = makeRequest('POST', 'http://localhost/api/tickets', undefined, {
        customerId: customerA.id,
        productName: 'Anonymous Pump',
        problemDescription: 'Should be blocked',
      });
      const res = await createTicket(req);
      assert.equal(res.status, 401);
    });
  });

  // --------------------------------------------------------------------------
  // Row 4: Start ticket
  // --------------------------------------------------------------------------
  describe('Matrix Row 4: Start ticket', () => {
    it('Assigned Engineer: ✅ Allowed (200)', async () => {
      const req = makeRequest('POST', `http://localhost/api/tickets/${sharedTicket.id}/start`, tokenEngineer1);
      const res = await startTicket(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 200);
    });

    it('Unassigned Engineer: ❌ Denied (403)', async () => {
      const req = makeRequest('POST', `http://localhost/api/tickets/${sharedTicket.id}/start`, tokenEngineer2);
      const res = await startTicket(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 403);
    });

    it('Customer: ❌ Denied (403)', async () => {
      const req = makeRequest('POST', `http://localhost/api/tickets/${sharedTicket.id}/start`, tokenCustomerA);
      const res = await startTicket(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 403);
    });

    it('Public: ❌ Denied (401)', async () => {
      const req = makeRequest('POST', `http://localhost/api/tickets/${sharedTicket.id}/start`);
      const res = await startTicket(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 401);
    });
  });

  // --------------------------------------------------------------------------
  // Row 5: Submit resolution
  // --------------------------------------------------------------------------
  describe('Matrix Row 5: Submit resolution', () => {
    it('Unassigned Engineer: ❌ Denied (403)', async () => {
      const req = makeRequest('POST', `http://localhost/api/tickets/${sharedTicket.id}/resolution`, tokenEngineer2, {
        diagnosis: 'Defective valve head',
        workPerformed: 'Replaced valve head',
      });
      const res = await resolveTicket(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 403);
    });

    it('Customer: ❌ Denied (403)', async () => {
      const req = makeRequest('POST', `http://localhost/api/tickets/${sharedTicket.id}/resolution`, tokenCustomerA, {
        diagnosis: 'Customer resolution attempt',
        workPerformed: 'Not allowed',
      });
      const res = await resolveTicket(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 403);
    });

    it('Assigned Engineer: ✅ Allowed (200)', async () => {
      const req = makeRequest('POST', `http://localhost/api/tickets/${sharedTicket.id}/resolution`, tokenEngineer1, {
        diagnosis: 'Defective primary rotor balancing',
        workPerformed: 'Re-aligned rotor and replaced high-speed bearings',
        partsUsed: 'Bearing Kit BR-90',
        engineerNotes: 'Field testing completed at 1500 RPM',
      });
      const res = await resolveTicket(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 200);
    });
  });

  // --------------------------------------------------------------------------
  // Row 6: Close ticket (OTP verified)
  // --------------------------------------------------------------------------
  describe('Matrix Row 6: Close ticket (OTP verified)', () => {
    it('Engineer: ❌ Denied (403 - Engineers can never close tickets)', async () => {
      const req = makeRequest('POST', `http://localhost/api/tickets/${sharedTicket.id}/close`, tokenEngineer1, {
        otp: '123456',
      });
      const res = await closeTicket(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 403);
    });

    it('Other Customer: ❌ Denied (403)', async () => {
      const req = makeRequest('POST', `http://localhost/api/tickets/${sharedTicket.id}/close`, tokenCustomerB, {
        otp: '123456',
      });
      const res = await closeTicket(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 403);
    });

    it('Ticket Owner with valid OTP: ✅ Allowed (200)', async () => {
      // Generate real OTP in database for Customer A
      const otpGen = await generateAndSendOtp(customerA.customerCode);
      assert.ok(otpGen.rawOtp, 'Failed to generate test OTP');

      const req = makeRequest('POST', `http://localhost/api/tickets/${sharedTicket.id}/close`, tokenCustomerA, {
        otp: otpGen.rawOtp,
      });
      const res = await closeTicket(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 200);
    });
  });

  // --------------------------------------------------------------------------
  // Row 7: Reopen ticket
  // --------------------------------------------------------------------------
  describe('Matrix Row 7: Reopen ticket', () => {
    it('Engineer: ❌ Denied (403)', async () => {
      const req = makeRequest('POST', `http://localhost/api/tickets/${sharedTicket.id}/reopen`, tokenEngineer1, {
        reopenReason: 'Reopen test by engineer',
      });
      const res = await reopenTicket(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 403);
    });

    it('Ticket Owner Customer: ✅ Allowed (200)', async () => {
      const req = makeRequest('POST', `http://localhost/api/tickets/${sharedTicket.id}/reopen`, tokenCustomerA, {
        reopenReason: 'Vibration returned after load was increased',
        reopenComments: 'Please send engineer back for recalibration',
      });
      const res = await reopenTicket(req, { params: Promise.resolve({ id: sharedTicket.id }) });
      assert.equal(res.status, 200);
    });
  });

  // --------------------------------------------------------------------------
  // Row 8: Google Sheets sync
  // --------------------------------------------------------------------------
  describe('Matrix Row 8: Google Sheets sync', () => {
    it('Company: ✅ Allowed (200)', async () => {
      const req = makeRequest('GET', 'http://localhost/api/sheets-sync', tokenCompany);
      const res = await getSheetsSync(req);
      assert.equal(res.status, 200);
    });

    it('Engineer: ❌ Denied (403)', async () => {
      const req = makeRequest('GET', 'http://localhost/api/sheets-sync', tokenEngineer1);
      const res = await getSheetsSync(req);
      assert.equal(res.status, 403);
    });

    it('Customer: ❌ Denied (403)', async () => {
      const req = makeRequest('GET', 'http://localhost/api/sheets-sync', tokenCustomerA);
      const res = await getSheetsSync(req);
      assert.equal(res.status, 403);
    });

    it('Public: ❌ Denied (401)', async () => {
      const req = makeRequest('GET', 'http://localhost/api/sheets-sync');
      const res = await getSheetsSync(req);
      assert.equal(res.status, 401);
    });
  });

  // --------------------------------------------------------------------------
  // Row 9: Customer Directory
  // --------------------------------------------------------------------------
  describe('Matrix Row 9: Customer Directory', () => {
    it('Company: ✅ Allowed (200)', async () => {
      const req = makeRequest('GET', 'http://localhost/api/customers', tokenCompany);
      const res = await getCustomers(req);
      assert.equal(res.status, 200);
    });

    it('Customer: ❌ Denied (403)', async () => {
      const req = makeRequest('GET', 'http://localhost/api/customers', tokenCustomerA);
      const res = await getCustomers(req);
      assert.equal(res.status, 403);
    });

    it('Engineer: ❌ Denied (403)', async () => {
      const req = makeRequest('GET', 'http://localhost/api/customers', tokenEngineer1);
      const res = await getCustomers(req);
      assert.equal(res.status, 403);
    });
  });
});
