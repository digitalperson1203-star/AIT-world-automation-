import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/lib/prisma';
import { signSession, SESSION_COOKIE_NAME } from '../src/lib/auth-session';

import { POST as assign } from '../src/app/api/tickets/[id]/assign/route';
import { customerByMobile } from '../src/lib/customer-mobile';
import { reportResolution } from '../src/lib/report-resolution';
import { POST as challenge } from '../src/app/api/auth/otp/route';
import { POST as reset } from '../src/app/api/engineers/reset/route';
import { POST as upload } from '../src/app/api/uploads/route';
import { GET as ready } from '../src/app/api/ready/route';
import { verifySession } from '../src/lib/auth-session';
import { recordAuditLog, verifyAuditLogChain } from '../src/lib/audit-service';
import { verifyOtp } from '../src/lib/otp-service';
import { randomUUID } from 'node:crypto';
import { POST as addFranchisee, GET as listFranchisees } from '../src/app/api/franchisees/route';
// API Handlers
import { GET as getTickets, POST as createTicket } from '../src/app/api/tickets/route';
import { GET as closurePdf } from '../src/app/api/tickets/[id]/closure-pdf/route';
import { GET as getTicketDetail } from '../src/app/api/tickets/[id]/route';
import { POST as startTicket } from '../src/app/api/tickets/[id]/start/route';
import { POST as resolveTicket } from '../src/app/api/tickets/[id]/resolution/route';
import { POST as closeTicket } from '../src/app/api/tickets/[id]/close/route';
import { POST as reopenTicket } from '../src/app/api/tickets/[id]/reopen/route';
import { POST as download } from '../src/app/api/downloads/route';
import { GET as getEngineers } from '../src/app/api/engineers/route';
import { PATCH as editCustomer } from '../src/app/api/customers/[id]/route';
import { GET as getCustomers, POST as createCustomer } from '../src/app/api/customers/route';
import { closureTarget, generateAndSendOtp } from '../src/lib/otp-service';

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

  it('restricts assignment, serializes competing changes and audits reassignment', async () => {
    const ticket = await prisma.ticket.create({ data: {
      customerId: customerA.id, ticketNumber: 'TKT-A-' + Date.now(), productName: 'Pump',
      serialNumber: 'A1', problemDescription: 'Test assignment', status: 'NEW',
    } });
    createdTicketIds.push(ticket.id);
    const submit = (token: string, engineerId: string, expectedEngineerId: string | null = null) =>
      assign(makeRequest('POST', 'http://localhost/api/tickets/' + ticket.id + '/assign',
        token, { engineerId, expectedEngineerId }), { params: Promise.resolve({ id: ticket.id }) });
    for (const token of [tokenCustomerA, tokenEngineer1]) {
      assert.equal((await submit(token, engineer1.id)).status, 403);
    }
    assert.equal((await submit(tokenCompany, 'missing')).status, 404);
    const responses = await Promise.all([submit(tokenCompany, engineer1.id), submit(tokenCompany, engineer1.id)]);
    assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
    const load = () => prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
    assert.equal((await load()).status, 'ASSIGNED');
    await prisma.ticket.update({ where: { id: ticket.id }, data: { status: 'IN_PROGRESS' } });
    assert.equal((await submit(tokenCompany, engineer2.id, engineer1.id)).status, 200);
    assert.equal((await load()).status, 'IN_PROGRESS');
    assert.equal((await load()).engineerId, engineer2.id);
    assert.equal(await prisma.auditLog.count({ where: { ticketId: ticket.id } }), 2);
    await prisma.ticket.update({ where: { id: ticket.id }, data: { status: 'CLOSED' } });
    assert.equal((await submit(tokenCompany, engineer1.id, engineer2.id)).status, 409);
  });

  it('matches mixed case searches within the current customer scope', async () => {
    for (const token of [tokenCustomerA, tokenCustomerB]) {
      const res = await getTickets(makeRequest('GET', 'http://localhost/api/tickets?query=cEnTrIFugAL', token));
      const data = await res.json();
      assert.equal(res.status, 200);
      assert.equal(data.tickets.some((row: { ticketNumber: string }) =>
        row.ticketNumber === sharedTicket.ticketNumber), token === tokenCustomerA);
    }
  });

  it('allocates unique franchisee codes and links the selected franchisee to a customer', async () => {
    const url = 'http://localhost/api/franchisees';
    const old = await prisma.franchisee.create({ data: { city: 'Legacy', code: 'L-' + randomUUID() } });
    const add = (name: string, email: string) => addFranchisee(makeRequest('POST', url, tokenCompany, { city: 'Surat', name, email }));
    assert.equal((await add('Invalid', 'bad-email')).status, 400);
    const results = await Promise.all([add('ABC Surat', ' Office@Example.org '), add('XYZ Surat', '')]);
    assert.deepEqual(results.map(r => r.status), [201, 201]);
    const [one, two] = await Promise.all(results.map(async r => (await r.json()).franchisee));
    for (const row of [one, two]) assert.match(row.code, /^[1-9][0-9]{5}$/);
    assert.notEqual(one.code, two.code);
    const list = await (await listFranchisees(makeRequest('GET', url, tokenCompany))).json();
    assert.ok(list.franchisees.some((item: typeof old) => item.code === old.code && item.name === null));
    assert.ok(list.franchisees.some((item: typeof old) => item.code === one.code && item.name === 'ABC Surat'));
    const register = (franchiseeCode?: string) => createCustomer(makeRequest('POST', 'http://localhost/api/customers',
      tokenCompany, { franchiseeCode, companyName: 'Wrong name', name: 'Contact',
        mobile: '8' + Date.now().toString().slice(-9), email: randomUUID() + '@example.org' }));
    assert.equal((await register()).status, 400);
    assert.equal((await register('invalid-code')).status, 400);
    const response = await register(one.code);
    assert.equal(response.status, 200);
    const { customer } = await response.json();
    assert.equal(customer.companyName, 'ABC Surat');
    const saved = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id }, include: { franchisee: true } });
    assert.equal(saved.franchisee?.code, one.code);
    assert.equal(saved.franchisee?.email, 'office@example.org');
    assert.equal((await prisma.franchisee.findUniqueOrThrow({ where: { code: two.code } })).email, null);
    const patch = (changes: object, token = tokenCompany, origin = 'http://localhost') => {
      const req = makeRequest('POST', 'http://localhost/api/customers/' + saved.id, token,
        { updatedAt: saved.updatedAt.toISOString(), ...changes });
      req.headers.set('origin', origin);
      return editCustomer(new Request(req, { method: 'PATCH' }), { params: Promise.resolve({ id: saved.id }) });
    };
    assert.equal((await patch({ name: 'Changed' }, tokenEngineer1)).status, 403);
    assert.equal((await patch({ name: 'Changed' }, tokenCustomerA)).status, 403);
    assert.equal((await patch({ name: 'Changed' }, tokenCompany, 'https://example.org')).status, 403);
    assert.equal((await patch({ customerCode: 'REPLACED' })).status, 400);
    assert.equal((await patch({ franchiseeCode: 'missing' })).status, 400);
    assert.equal((await patch({ mobile: customerA.mobile })).status, 409);
    assert.equal((await patch({ email: customerA.email })).status, 409);
    const login = await signSession({ role: 'customer', id: saved.id, name: saved.name, email: saved.email });
    await prisma.otpStore.create({ data: { target: saved.customerCode, otpHash: 'test', expiresAt: new Date(Date.now()+60000) } });
    const email = randomUUID() + '@example.org';
    assert.equal((await patch({ name: 'Updated Contact', email, address: 'New site', franchiseeCode: two.code })).status, 200);
    assert.equal((await patch({ name: 'Stale edit' })).status, 409);
    const edited = await prisma.customer.findUniqueOrThrow({ where: { id: saved.id } });
    assert.equal(edited.customerCode, saved.customerCode);
    assert.equal(edited.name, 'Updated Contact');
    assert.equal(edited.companyName, 'XYZ Surat');
    assert.equal(edited.email, email);
    assert.equal(edited.address, 'New site');
    assert.equal((await getTickets(makeRequest('GET', 'http://localhost/api/tickets', login))).status, 401);
    assert.equal(await prisma.otpStore.count({ where: { target: saved.customerCode, expiresAt: { gt: new Date() } } }), 0);
    assert.ok(await prisma.auditLog.findFirst({ where: { action: 'Customer Updated', resource: 'Customer:' + saved.customerCode } }));
  });

  it('rejects duplicate mobiles under concurrency and fails closed on ambiguous legacy phones', async () => {
    const digits = '7' + Date.now().toString().slice(-9);
    const { code: franchiseeCode } = await prisma.franchisee.create({ data: { city: 'Pune', code: 'F-' + digits } });
    const register = (mobile: string, suffix: string) => createCustomer(makeRequest(
      'POST', 'http://localhost/api/customers', tokenCompany,
      { name: 'Test Phone', franchiseeCode, mobile, email: digits + suffix + '@example.org' }));
    const results = await Promise.all([register(digits, 'a'), register('+91' + digits, 'b')]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    assert.ok(await customerByMobile('+91' + digits));
    await prisma.customer.create({ data: {
      customerCode: 'CUS-' + digits, name: 'Old phone', companyName: 'Tests',
      mobile: '0' + digits, email: digits + 'c@example.org', address: '',
    } });
    assert.equal(await customerByMobile('+91' + digits), null);
  });

  it('excludes internal engineer notes from customer report queries', async () => {
    const row = await prisma.serviceResolution.create({ data: {
      ticketId: sharedTicket.id, diagnosis: 'diagnosis', workPerformed: 'repair', engineerNotes: 'private',
    } });
    for (const role of ['customer', 'company', 'engineer'] as const) {
      const [result] = await prisma.serviceResolution.findMany({
        where: { id: row.id }, ...reportResolution(role),
      });
      assert.equal(result.workPerformed, 'repair');
      assert.equal(result.engineerNotes, role === 'customer' ? undefined : 'private');
    }
  });

  it('shows closure details to the owner and limits PDF downloads to authorized closed tickets', async () => {
    const row = await prisma.ticket.create({ data: {
      ticketNumber: 'TKT-PDF-' + Date.now(), customerId: customerA.id, engineerId: engineer1.id,
      productName: 'Pump', serialNumber: '001', problemDescription: 'Service required', status: 'CLOSED',
      confirmations: { create: { confirmationCode: 'CNF-' + randomUUID(), closedBy: 'Test signer', verificationMethod: 'OTP' } },
    } });
    createdTicketIds.push(row.id);
    const params = { params: Promise.resolve({ id: row.ticketNumber }) };
    const request = (token?: string) => makeRequest('GET', 'http://localhost/api/tickets/' + row.ticketNumber + '/closure-pdf', token);
    const result = await getTicketDetail(request(tokenCustomerA), params);
    const confirmation = (await result.json()).ticket.confirmations[0];
    assert.equal(confirmation.closedBy, 'Test signer');
    assert.equal(confirmation.verificationMethod, 'OTP');
    assert.equal(confirmation.verificationToken, undefined);
    assert.equal((await closurePdf(request(), params)).status, 401);
    for (const token of [tokenCustomerB, tokenEngineer2]) {
      assert.equal((await closurePdf(request(token), params)).status, 404);
    }
    for (const token of [tokenCustomerA, tokenCompany, tokenEngineer1]) {
      const pdf = await closurePdf(request(token), params);
      assert.equal(pdf.status, 200);
      assert.equal(pdf.headers.get('content-type'), 'application/pdf');
      assert.match(pdf.headers.get('content-disposition')!, /attachment.*pdf/);
      assert.match(pdf.headers.get('cache-control')!, /no-store/);
      assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
    }
    await prisma.ticket.update({ where: { id: row.id }, data: { status: 'REOPENED' } });
    assert.equal((await closurePdf(request(tokenCustomerA), params)).status, 409);
  });

  it('serializes retry keys and rejects changed payloads', async () => {
    const key = randomUUID();
    function submit(productName: string) {
      const req = makeRequest('POST', 'http://localhost/api/tickets', tokenCompany, {
        customerId: customerA.id, productName, problemDescription: 'Pressure instability',
      });
      req.headers.set('Idempotency-Key', key);
      return createTicket(req);
    }
    const [first, retry] = await Promise.all([submit('Pump'), submit('Pump')]);
    assert.equal(first.status, 200);
    assert.equal(retry.status, 200);
    const { ticket } = await first.json();
    createdTicketIds.push(ticket.id);
    assert.equal((await retry.json()).ticket.id, ticket.id);
    assert.equal((await submit('Compressor')).status, 409);
    assert.equal(await prisma.auditLog.count({ where: { ticketId: ticket.id } }), 1);
  });

  it('keeps the global chain separate during concurrent appends', async () => {
    await Promise.all(Array.from({ length: 4 }, (_, n) => recordAuditLog({
      action: 'CHAIN_CHECK', actor: 'synthetic-' + n,
    })));
    assert.equal((await verifyAuditLogChain()).isValid, true);
  });

  it('scopes codes by ticket and cycle and preserves consumption on rollback', async () => {
    const target = closureTarget(sharedTicket);
    const code = (await generateAndSendOtp(target)).rawOtp!;
    assert.ok(code);
    assert.equal((await verifyOtp(customerA.customerCode, code)).success, false);
    assert.equal((await verifyOtp(closureTarget({ ...sharedTicket, id: 'other' }), code)).success, false);
    assert.equal((await verifyOtp(closureTarget({ ...sharedTicket, updatedAt: new Date(1) }), code)).success, false);
    await assert.rejects(prisma.$transaction(async tx => {
      assert.equal((await verifyOtp(target, code, tx)).success, true);
      throw new Error('simulated rollback');
    }), /simulated rollback/);
    assert.equal((await verifyOtp(target, code)).success, true);
  });

  it('issues a closure challenge only for an authorized ticket and never as a login code', async t => {
    const original = process.env;
    process.env = { ...original, RESEND_DOMAIN_VERIFIED: 'false', RESEND_TEST_RECIPIENT: customerA.email,
      RESEND_API_KEY: randomUUID() };
    t.after(() => { process.env = original; });
    const ticket = await prisma.ticket.create({ data: {
      customerId: customerA.id, ticketNumber: 'TKT-OTP-' + Date.now(), productName: 'Service pump',
      status: 'AWAITING_CUSTOMER', serialNumber: 'UI', problemDescription: 'Test closure',
    } });
    createdTicketIds.push(ticket.id);
    const dispatch = t.mock.method(globalThis, 'fetch', async () => Response.json({ id: randomUUID() }));
    const request = (token: string) => challenge(makeRequest('POST', 'http://localhost/api/auth/otp', token,
      { action: 'send', target: customerA.customerCode, ticketId: ticket.id }));
    assert.equal((await request(tokenCustomerB)).status, 403);
    assert.equal((await request(tokenEngineer1)).status, 403);
    assert.equal(dispatch.mock.callCount(), 0);
    assert.equal((await request(tokenCustomerA)).status, 200);
    assert.equal(dispatch.mock.callCount(), 1);
    assert.equal(await prisma.otpStore.count({ where: { target: closureTarget(ticket) } }), 1);
    assert.equal(await prisma.otpStore.count({ where: { target: customerA.customerCode } }), 0);
  });

  it('enforces cumulative storage under concurrent upload requests', async t => {
    const original = process.env;
    process.env = { ...original, UPLOAD_QUOTA_MB: '1' };
    t.after(() => { process.env = original; });
    const send = () => {
      const payload = new FormData();
      payload.set('file', new Blob(['%PDF-', new Uint8Array(600000)], { type: 'application/pdf' }), 'test.pdf');
      return upload(new Request('http://localhost/api/uploads', {
        method: 'POST', headers: { cookie: SESSION_COOKIE_NAME + '=' + tokenCustomerB }, body: payload,
      }));
    };
    const results = await Promise.all([send(), send()]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 413]);
  });

  it('requires confirmed administrator recovery and revokes engineer sessions', async t => {
    const original = process.env;
    const adminPassword = randomUUID();
    process.env = { ...original, COMPANY_ADMIN_PASSWORD_HASH: '', COMPANY_ADMIN_PASSWORD: adminPassword };
    t.after(() => { process.env = original; });
    const engineer = await prisma.engineer.create({ data: {
      name: 'Recovery', mobile: '9000000001', email: randomUUID() + '@example.org', specialization: 'Test',
    } });
    const token = await signSession({ role: 'engineer', id: engineer.id });
    const submit = (auth: string, confirmed: boolean, password = adminPassword) =>
      reset(makeRequest('POST', 'http://localhost/api/engineers/reset', auth, {
        identityConfirmed: confirmed, engineerId: engineer.id, adminPassword: password, password: randomUUID(),
      }));
    assert.equal((await submit(token, true)).status, 403);
    assert.equal((await submit(tokenCompany, false)).status, 400);
    assert.equal((await submit(tokenCompany, true, randomUUID())).status, 403);
    assert.ok(await verifySession(token));
    assert.equal((await submit(tokenCompany, true)).status, 200);
    assert.equal(await verifySession(token), null);
    assert.equal(await prisma.auditLog.count({ where: {
      resource: 'engineer:' + engineer.id, action: 'STAFF_ACCESS_RECOVERED',
    } }), 1);
  });

  it('validates readiness against the migrated disposable schema', async () => {
    assert.equal((await ready()).status, 200);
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
      assert.equal((await res.clone().json()).ticket.customer.companyName, customerA.companyName);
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
      assert.equal((await res.clone().json()).ticket.customer.companyName, customerA.companyName);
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
      const current = await prisma.ticket.findUniqueOrThrow({ where: { id: sharedTicket.id } });
      const otpGen = await generateAndSendOtp(closureTarget(current));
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
      const closed = await prisma.customerConfirmation.findFirstOrThrow({
        where: { ticketId: sharedTicket.id, actionType: 'CLOSED' },
      });
      assert.ok(closed.tokenRevokedAt);
    });
  });

  // --------------------------------------------------------------------------
  // Row 8: report exports
  describe('Admin downloads', () => {
    const request = (token?: string, options = {}) => download(makeRequest('POST', 'http://localhost/api/downloads',
      token, { report: 'Tickets', columns: ['Ticket ID'], ...options }));
    it('filters by ticket and priority and returns a private Excel workbook', async () => {
      const filters = { query: sharedTicket.ticketNumber.toLowerCase(), priority: 'High' };
      const preview = await request(tokenCompany, { ...filters, preview: true });
      assert.equal((await preview.json()).total, 1);
      const res = await request(tokenCompany, filters);
      assert.equal(res.status, 200);
      assert.match(res.headers.get('cache-control')!, /no-store/);
      assert.match(res.headers.get('content-disposition')!, /Tickets.*xlsx/);
      assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0, 2).toString(), 'PK');
      assert.equal((await request(tokenCompany, { ...filters, priority: 'Low' })).status, 404);
    });
    it('serves both directories with selected fields', async () => {
      for (const report of ['Customers', 'Engineers']) {
        assert.equal((await request(tokenCompany, { report, columns: ['Email'] })).status, 200);
      }
    });
    it('rejects invalid dates and private columns', async () => {
      assert.equal((await request(tokenCompany, { columns: ['pinHash'] })).status, 400);
      assert.equal((await request(tokenCompany, { from: '2026-02-01', to: '2026-01-01' })).status, 400);
    });
    it('denies engineers, customers and anonymous requests including previews', async () => {
      for (const preview of [true, false]) {
        assert.equal((await request(tokenEngineer1, { preview })).status, 403);
        assert.equal((await request(tokenCustomerA, { preview })).status, 403);
        assert.equal((await request(undefined, { preview })).status, 401);
      }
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
