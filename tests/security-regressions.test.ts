// MUST be the very first import so globalThis.prisma is injected before src/lib/prisma constructs PrismaClient
import { fakeDbState, resetFakePrisma, setTicketReadBarrier } from './helpers/fake-prisma';

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';

import { proxy as middleware } from '../src/proxy';
import { signSession, verifySession, SESSION_COOKIE_NAME } from '../src/lib/auth-session';
import { verifyPassword } from '../src/lib/password-utils';
import { getClientIp } from '../src/lib/security-audit';
import { checkRateLimit, recordFailedAttempt } from '../src/lib/rate-limit';
import { generateAndSendOtp, verifyOtp } from '../src/lib/otp-service';
import { buildSheetRow } from '../src/lib/sheets-service';
import { sendCustomerOtpEmail, sendTicketCreatedNotification } from '../src/lib/email-service';
import { parseJsonWithLimit } from '../src/lib/payload-guard';

import { POST as loginPost } from '../src/app/api/auth/login/route';
import { POST as otpPost } from '../src/app/api/auth/otp/route';
import { GET as ticketsGet, POST as ticketsPost } from '../src/app/api/tickets/route';
import { GET as customersGet } from '../src/app/api/customers/route';
import { POST as startTicketPost } from '../src/app/api/tickets/[id]/start/route';
import { POST as resolutionPost } from '../src/app/api/tickets/[id]/resolution/route';
import { POST as reopenPost } from '../src/app/api/tickets/[id]/reopen/route';
import { POST as closePost } from '../src/app/api/tickets/[id]/close/route';
import { GET as downloadUploadGet } from '../src/app/api/uploads/[filename]/route';
import { POST as uploadPost } from '../src/app/api/uploads/route';

function jsonReq(url: string, method: string, body?: any, headers: Record<string, string> = {}): Request {
  return new Request(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Security & Concurrency Regression Suite (No-DB Fake Prisma)', () => {
  beforeEach(() => {
    resetFakePrisma();
    delete process.env.TRUST_PROXY;
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_PROVIDER_API_KEY;
    process.env.RESEND_DOMAIN_VERIFIED = 'false';
    delete process.env.RESEND_TEST_RECIPIENT;
    process.env.COMPANY_ADMIN_PASSWORD = 'test-admin-pass-change-me';
    delete process.env.COMPANY_ADMIN_PASSWORD_HASH;
  });

  it('1. verifySession fails closed when SessionRecord is missing from DB', async () => {
    const token = await signSession({
      role: 'customer',
      id: 'cus-1',
      name: 'Alice',
      email: 'alice@example.com',
    });
    // Simulate missing/deleted SessionRecord in DB
    fakeDbState.sessionRecord = [];
    const verified = await verifySession(token);
    assert.equal(verified, null);
  });

  it('2. verifySession fails closed when DB lookup throws during revocation check', async () => {
    const token = await signSession({
      role: 'company',
      id: 'admin',
      name: 'Admin',
      email: 'admin@aitworld.co.in',
    });
    fakeDbState.throwOnNextSessionLookup = true;
    const verified = await verifySession(token);
    assert.equal(verified, null);
  });

  it('3. middleware does not bypass auth on matched paths containing a dot', async () => {
    const req = new NextRequest('http://localhost:3000/company/tickets/TKT-2026.001');
    const res = await middleware(req);
    assert.equal(res.status, 307);
    assert.match(res.headers.get('location') || '', /\/login/);
  });

  it('4. GET /api/uploads/[filename] fails closed when Attachment DB record is missing', async () => {
    const uploadsDir = path.resolve(process.cwd(), 'uploads');
    fs.mkdirSync(uploadsDir, { recursive: true });
    const filename = `${'a'.repeat(32)}.png`;
    const filePath = path.join(uploadsDir, filename);
    fs.writeFileSync(filePath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

    try {
      const token = await signSession({
        role: 'customer',
        id: 'cus-other',
        name: 'Other Customer',
        email: 'other@example.com',
      });
      const req = new Request(`http://localhost:3000/api/uploads/${filename}`, {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
      });
      const res = await downloadUploadGet(req, { params: Promise.resolve({ filename }) });
      assert.equal(res.status, 404);
    } finally {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
  });

  it('5. getClientIp ignores spoofed X-Forwarded-For unless TRUST_PROXY=true', () => {
    const req = new Request('http://localhost:3000/api/auth/login', {
      headers: { 'x-forwarded-for': '203.0.113.99, 10.0.0.1' },
    });
    assert.equal(getClientIp(req), '127.0.0.1');
  });

  it('6. company admin login cannot bypass lockout by varying identifier field', async () => {
    for (let i = 1; i <= 5; i++) {
      const res = await loginPost(
        jsonReq('http://localhost:3000/api/auth/login', 'POST', {
          role: 'company',
          identifier: `bypass-${i}`,
          password: 'wrong-password',
        })
      );
      assert.ok(res.status === 401 || res.status === 429);
    }

    const sixth = await loginPost(
      jsonReq('http://localhost:3000/api/auth/login', 'POST', {
        role: 'company',
        identifier: 'bypass-6',
        password: 'wrong-password',
      })
    );
    assert.equal(sixth.status, 429);
  });

  it('7. concurrent recordFailedAttempt calls increment atomically without race loss or P2002', async () => {
    const results = await Promise.all([
      recordFailedAttempt('race-key'),
      recordFailedAttempt('race-key'),
      recordFailedAttempt('race-key'),
      recordFailedAttempt('race-key'),
      recordFailedAttempt('race-key'),
    ]);
    assert.equal(results.length, 5);
    assert.equal(fakeDbState.loginAttempt[0].attempts, 5);
    const check = await checkRateLimit('race-key');
    assert.equal(check.allowed, false);
  });

  it('8. verifyOtp reserves attempts BEFORE comparing and blocks concurrent brute-force/reuse', async () => {
    const gen = await generateAndSendOtp('CUS-000124');
    assert.ok(gen.rawOtp);

    // 6 concurrent wrong attempts: at most 5 attempts allowed, 6th must not compare or succeed
    const wrongResults = await Promise.all(
      Array.from({ length: 6 }, (_, i) => verifyOtp('CUS-000124', `00000${i}`))
    );
    assert.ok(wrongResults.every((r) => !r.success));

    // Even the real OTP must now fail because the 5-attempt budget was exhausted
    const afterExhausted = await verifyOtp('CUS-000124', gen.rawOtp);
    assert.equal(afterExhausted.success, false);

    // Concurrent valid OTP verifications must succeed only ONCE
    const gen2 = await generateAndSendOtp('CUS-000999');
    assert.ok(gen2.rawOtp);
    const validRace = await Promise.all([
      verifyOtp('CUS-000999', gen2.rawOtp),
      verifyOtp('CUS-000999', gen2.rawOtp),
      verifyOtp('CUS-000999', gen2.rawOtp),
    ]);
    assert.equal(validRace.filter((r) => r.success).length, 1);
  });

  it('9. POST /api/auth/otp prevents open-relay OTP creation, user enumeration, and alias quota bypass', async (t) => {
    t.mock.method(globalThis, 'fetch', async () => Response.json({ id: 'accepted' }));
    process.env.RESEND_API_KEY = crypto.randomUUID();
    process.env.RESEND_TEST_RECIPIENT = 'service@abcindustries.com';
    fakeDbState.customer.push({
      id: 'cus-1',
      customerCode: 'CUS-000124',
      name: 'Rajesh Sharma',
      companyName: 'ABC Industries',
      email: 'service@abcindustries.com',
      mobile: '+919811122233',
      address: 'Gurgaon',
    });

    // Unknown external email must NOT create an otpStore record and must return generic message
    const unknownRes = await otpPost(
      jsonReq('http://localhost:3000/api/auth/otp', 'POST', {
        action: 'send',
        target: 'victim@external.invalid',
      })
    );
    assert.equal(unknownRes.status, 200);
    const unknownJson = await unknownRes.json();
    assert.equal(fakeDbState.otpStore.length, 0);

    // Known customer response must NOT leak email and must match unknown message
    const knownRes1 = await otpPost(
      jsonReq('http://localhost:3000/api/auth/otp', 'POST', {
        action: 'send',
        target: 'CUS-000124',
      })
    );
    const knownJson1 = await knownRes1.json();
    assert.equal(knownJson1.message, unknownJson.message);
    assert.equal(knownJson1.message.includes('service@abcindustries.com'), false);

    // Requests via email and mobile aliases must share the SAME 3-request quota
    const res2 = await otpPost(
      jsonReq('http://localhost:3000/api/auth/otp', 'POST', {
        action: 'send',
        target: 'service@abcindustries.com',
      })
    );
    assert.equal(res2.status, 200);

    const res3 = await otpPost(
      jsonReq('http://localhost:3000/api/auth/otp', 'POST', {
        action: 'send',
        target: '9811122233',
      })
    );
    assert.equal(res3.status, 200);

    // 4th request using lowercase customer code must be rate-limited (429)
    const res4 = await otpPost(
      jsonReq('http://localhost:3000/api/auth/otp', 'POST', {
        action: 'send',
        target: 'cus-000124',
      })
    );
    assert.equal(res4.status, 429);
  });

  it('10. concurrent ticket lifecycle transitions use CAS and prevent duplicate updates', async () => {
    fakeDbState.customer.push({
      id: 'cus-1',
      customerCode: 'CUS-000124',
      name: 'Rajesh Sharma',
      companyName: 'ABC Industries',
      email: 'service@abcindustries.com',
      mobile: '+919811122233',
      address: 'Gurgaon',
    });
    fakeDbState.engineer.push({
      id: 'eng-1',
      name: 'Raj Kumar',
      email: 'raj@aitworld.co.in',
      mobile: '+919876543210',
      specialization: 'Motors',
    });

    const engToken = await signSession({
      role: 'engineer',
      id: 'eng-1',
      name: 'Raj Kumar',
      email: 'raj@aitworld.co.in',
    });
    const cusToken = await signSession({
      role: 'customer',
      id: 'cus-1',
      code: 'CUS-000124',
      name: 'Rajesh Sharma',
      email: 'service@abcindustries.com',
    });

    // A) Concurrent /start on ASSIGNED ticket -> only 1 succeeds (200), 1 conflicts (409)
    fakeDbState.ticket.push({
      id: 'tkt-start-001',
      ticketNumber: 'TKT-2026-00001',
      customerId: 'cus-1',
      engineerId: 'eng-1',
      productName: 'Pump',
      serialNumber: 'SN-1',
      problemDescription: 'Leak',
      priority: 'High',
      status: 'ASSIGNED',
    });
    setTicketReadBarrier(2);
    const startRace = await Promise.all([
      startTicketPost(
        jsonReq('http://localhost:3000/api/tickets/tkt-start-001/start', 'POST', undefined, {
          cookie: `${SESSION_COOKIE_NAME}=${engToken}`,
        }),
        { params: Promise.resolve({ id: 'tkt-start-001' }) }
      ),
      startTicketPost(
        jsonReq('http://localhost:3000/api/tickets/tkt-start-001/start', 'POST', undefined, {
          cookie: `${SESSION_COOKIE_NAME}=${engToken}`,
        }),
        { params: Promise.resolve({ id: 'tkt-start-001' }) }
      ),
    ]);
    assert.deepEqual(
      startRace.map((r) => r.status).sort(),
      [200, 409]
    );

    // B) Concurrent /resolution on IN_PROGRESS ticket -> only 1 succeeds (200), 1 conflicts (409), 1 resolution row
    fakeDbState.ticket.push({
      id: 'tkt-res-00002',
      ticketNumber: 'TKT-2026-00002',
      customerId: 'cus-1',
      engineerId: 'eng-1',
      productName: 'Pump',
      serialNumber: 'SN-2',
      problemDescription: 'Motor stall',
      priority: 'High',
      status: 'IN_PROGRESS',
    });
    setTicketReadBarrier(2);
    const resRace = await Promise.all([
      resolutionPost(
        jsonReq(
          'http://localhost:3000/api/tickets/tkt-res-00002/resolution',
          'POST',
          { diagnosis: 'Burnt coil', workPerformed: 'Replaced motor coil' },
          { cookie: `${SESSION_COOKIE_NAME}=${engToken}` }
        ),
        { params: Promise.resolve({ id: 'tkt-res-00002' }) }
      ),
      resolutionPost(
        jsonReq(
          'http://localhost:3000/api/tickets/tkt-res-00002/resolution',
          'POST',
          { diagnosis: 'Burnt coil', workPerformed: 'Replaced motor coil' },
          { cookie: `${SESSION_COOKIE_NAME}=${engToken}` }
        ),
        { params: Promise.resolve({ id: 'tkt-res-00002' }) }
      ),
    ]);
    assert.deepEqual(
      resRace.map((r) => r.status).sort(),
      [200, 409]
    );
    assert.equal(fakeDbState.serviceResolution.filter((r) => r.ticketId === 'tkt-res-00002').length, 1);

    // C) Concurrent /reopen on CLOSED ticket -> only 1 succeeds (200), 1 conflicts (409)
    fakeDbState.ticket.push({
      id: 'tkt-reopen-03',
      ticketNumber: 'TKT-2026-00003',
      customerId: 'cus-1',
      engineerId: 'eng-1',
      productName: 'Pump',
      serialNumber: 'SN-3',
      problemDescription: 'Noise',
      priority: 'Medium',
      status: 'CLOSED',
    });
    setTicketReadBarrier(2);
    const reopenRace = await Promise.all([
      reopenPost(
        jsonReq(
          'http://localhost:3000/api/tickets/tkt-reopen-03/reopen',
          'POST',
          { reopenReason: 'Problem still exists' },
          { cookie: `${SESSION_COOKIE_NAME}=${cusToken}` }
        ),
        { params: Promise.resolve({ id: 'tkt-reopen-03' }) }
      ),
      reopenPost(
        jsonReq(
          'http://localhost:3000/api/tickets/tkt-reopen-03/reopen',
          'POST',
          { reopenReason: 'Problem still exists' },
          { cookie: `${SESSION_COOKIE_NAME}=${cusToken}` }
        ),
        { params: Promise.resolve({ id: 'tkt-reopen-03' }) }
      ),
    ]);
    assert.deepEqual(
      reopenRace.map((r) => r.status).sort(),
      [200, 409]
    );

    // D) Concurrent double-submit /close with same OTP -> at most 1 succeeds (200), only 1 confirmation created
    fakeDbState.ticket.push({
      id: 'tkt-close-004',
      ticketNumber: 'TKT-2026-00004',
      customerId: 'cus-1',
      engineerId: 'eng-1',
      productName: 'Pump',
      serialNumber: 'SN-4',
      problemDescription: 'Valve leak',
      priority: 'Low',
      status: 'AWAITING_CUSTOMER',
    });
    fakeDbState.ticket.at(-1)!.updatedAt = new Date(100);
    const genClose = await generateAndSendOtp('closure:tkt-close-004:100');
    assert.ok(genClose.rawOtp);
    setTicketReadBarrier(2);
    const closeRace = await Promise.all([
      closePost(
        jsonReq(
          'http://localhost:3000/api/tickets/tkt-close-004/close',
          'POST',
          { otp: genClose.rawOtp },
          { cookie: `${SESSION_COOKIE_NAME}=${cusToken}` }
        ),
        { params: Promise.resolve({ id: 'tkt-close-004' }) }
      ),
      closePost(
        jsonReq(
          'http://localhost:3000/api/tickets/tkt-close-004/close',
          'POST',
          { otp: genClose.rawOtp },
          { cookie: `${SESSION_COOKIE_NAME}=${cusToken}` }
        ),
        { params: Promise.resolve({ id: 'tkt-close-004' }) }
      ),
    ]);
    assert.equal(closeRace.filter((r) => r.status === 200).length, 1);
    assert.equal(fakeDbState.customerConfirmation.filter((c) => c.ticketId === 'tkt-close-004').length, 1);
  });

  it('11. NaN pagination, invalid ticket filters, and empty engineerId are rejected/sanitized cleanly', async () => {
    fakeDbState.customer.push({
      id: 'cus-1',
      customerCode: 'CUS-000124',
      name: 'Rajesh Sharma',
      companyName: 'ABC Industries',
      email: 'service@abcindustries.com',
      mobile: '+919811122233',
      address: 'Gurgaon',
    });
    const companyToken = await signSession({
      role: 'company',
      id: 'admin',
      name: 'Admin',
      email: 'admin@aitworld.co.in',
    });

    const badTicketsPage = await ticketsGet(
      jsonReq('http://localhost:3000/api/tickets?page=abc', 'GET', undefined, {
        cookie: `${SESSION_COOKIE_NAME}=${companyToken}`,
      })
    );
    assert.equal(badTicketsPage.status, 400);

    const badCustomersPage = await customersGet(
      jsonReq('http://localhost:3000/api/customers?page=notanumber', 'GET', undefined, {
        cookie: `${SESSION_COOKIE_NAME}=${companyToken}`,
      })
    );
    assert.equal(badCustomersPage.status, 400);

    const badStatus = await ticketsGet(
      jsonReq('http://localhost:3000/api/tickets?status=BOGUS', 'GET', undefined, {
        cookie: `${SESSION_COOKIE_NAME}=${companyToken}`,
      })
    );
    assert.equal(badStatus.status, 400);

    // Empty engineerId from UI form ("-- Unassigned --") becomes null + status NEW
    const createdRes = await ticketsPost(
      jsonReq(
        'http://localhost:3000/api/tickets',
        'POST',
        {
          customerId: 'cus-1',
          productName: 'Industrial Pump',
          serialNumber: 'SN-100',
          problemDescription: 'Motor vibration detected',
          priority: 'Medium',
          engineerId: '',
          visitDate: '',
        },
        { cookie: `${SESSION_COOKIE_NAME}=${companyToken}` }
      )
    );
    assert.equal(createdRes.status, 200);
    assert.equal(fakeDbState.ticket[0].engineerId, null);
    assert.equal(fakeDbState.ticket[0].status, 'NEW');
  });

  it('12. buildSheetRow neutralizes spreadsheet formula injection', () => {
    const row = buildSheetRow({
      ticketNumber: 'TKT-2026-00001',
      customer: {
        customerCode: 'CUS-000124',
        name: '=CMD("calc")',
        companyName: '+SUM(1,2)',
        email: 'a@b.com',
        mobile: '+919811122233',
      },
      productName: 'Pump',
      serialNumber: 'SN-1',
      problemDescription: '=HYPERLINK("http://evil.example","Click")',
      status: 'NEW',
    });
    assert.equal(row.customerName, "'=CMD(\"calc\")");
    assert.equal(row.companyName, "'+SUM(1,2)");
    assert.equal(row.problem, "'=HYPERLINK(\"http://evil.example\",\"Click\")");
  });

  it('13. sendTicketCreatedNotification HTML-escapes customer and product fields', async () => {
    fakeDbState.customer.push({
      id: 'cus-xss',
      customerCode: 'CUS-000200',
      name: '<script>alert(1)</script>',
      companyName: 'Test Co',
      email: 'xss@example.com',
      mobile: '+919800000000',
      address: 'Delhi',
    });
    fakeDbState.ticket.push({
      id: 'tkt-xss',
      ticketNumber: 'TKT-2026-00200',
      customerId: 'cus-xss',
      productName: '<img src=x onerror=alert(1)>',
      serialNumber: 'SN-XSS',
      problemDescription: 'Test issue',
      priority: 'High',
      status: 'NEW',
    });

    const origFetch = globalThis.fetch;
    const prevApiKey = process.env.EMAIL_PROVIDER_API_KEY;
    let capturedBody: any = null;
    process.env.EMAIL_PROVIDER_API_KEY = crypto.randomUUID();
    process.env.RESEND_TEST_RECIPIENT = 'xss@example.com';
    globalThis.fetch = (async (_url: any, init: any) => {
      capturedBody = JSON.parse(init.body);
      return new Response('{}', { status: 200 });
    }) as any;

    try {
      const notif = await sendTicketCreatedNotification('tkt-xss');
      assert.equal(notif.success, true);
      assert.equal(capturedBody.html.includes('<script>'), false);
      assert.equal(capturedBody.html.includes('<img src=x'), false);
      assert.ok(capturedBody.html.includes('&lt;script&gt;'));
    } finally {
      globalThis.fetch = origFetch;
      if (prevApiKey === undefined) delete process.env.EMAIL_PROVIDER_API_KEY;
      else process.env.EMAIL_PROVIDER_API_KEY = prevApiKey;
    }
  });

  it('14. parseJsonWithLimit aborts streaming chunked payloads exceeding maxBytes before buffering all chunks', async () => {
    let chunksPulled = 0;
    const stream = new ReadableStream({
      pull(controller) {
        chunksPulled++;
        if (chunksPulled > 5) {
          controller.close();
          return;
        }
        controller.enqueue(new TextEncoder().encode('A'.repeat(600)));
      },
    });
    const chunkedReq = new Request('http://localhost:3000/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: stream,
      duplex: 'half',
    } as any);

    await assert.rejects(() => parseJsonWithLimit(chunkedReq, 1024), (err: any) => err.status === 413);
    assert.ok(chunksPulled <= 2, `Expected stream to abort after <= 2 chunks, pulled ${chunksPulled}`);
  });

  it('15. verifyPassword supports documented 5-part PBKDF2 hash format', () => {
    const salt = '0123456789abcdef0123456789abcdef';
    const derived = crypto.pbkdf2Sync('AdminPass#2026', salt, 100000, 64, 'sha512').toString('hex');
    const fivePartHash = `${salt}:100000:64:sha512:${derived}`;
    assert.equal(verifyPassword('AdminPass#2026', fivePartHash), true);
    assert.equal(verifyPassword('WrongPass', fivePartHash), false);
  });

  it('16. POST /api/uploads enforces CSRF origin check', async () => {
    const token = await signSession({
      role: 'company',
      id: 'admin',
      name: 'Admin',
      email: 'admin@aitworld.co.in',
    });
    const form = new FormData();
    const req = new Request('https://service.aitworld.co.in/api/uploads', {
      method: 'POST',
      headers: {
        host: 'service.aitworld.co.in',
        origin: 'https://evil.example',
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
      },
      body: form,
    });
    const res = await uploadPost(req);
    assert.equal(res.status, 403);
  });

  it('17. sendCustomerOtpEmail calls Resend using RESEND_API_KEY with onboarding@resend.dev test sender', async () => {
    const origFetch = globalThis.fetch;
    const prevResendKey = process.env.RESEND_API_KEY;
    const prevLegacyKey = process.env.EMAIL_PROVIDER_API_KEY;
    const prevFrom = process.env.EMAIL_FROM_ADDRESS;
    const prevSmtpFrom = process.env.SMTP_FROM;
    const prevResendFrom = process.env.RESEND_FROM_EMAIL;

    process.env.RESEND_API_KEY = crypto.randomUUID();
    process.env.RESEND_TEST_RECIPIENT = 'customer@example.com';
    delete process.env.EMAIL_PROVIDER_API_KEY;
    delete process.env.EMAIL_FROM_ADDRESS;
    delete process.env.SMTP_FROM;
    delete process.env.RESEND_FROM_EMAIL;

    let capturedUrl = '';
    let capturedAuth = '';
    let capturedBody: any = null;

    globalThis.fetch = (async (url: any, init: any) => {
      capturedUrl = String(url);
      capturedAuth = init.headers?.Authorization || init.headers?.authorization || '';
      capturedBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ id: 'email_123' }), { status: 200 });
    }) as any;

    try {
      const result = await sendCustomerOtpEmail('CUS-000124', 'customer@example.com');
      assert.equal(result.success, true);
      assert.equal(capturedUrl, 'https://api.resend.com/emails');
      assert.ok(capturedAuth === 'Bearer ' + process.env.RESEND_API_KEY);
      assert.equal(capturedBody.from, 'AIT WORLD AUTOMATION <onboarding@resend.dev>');
      assert.deepEqual(capturedBody.to, ['customer@example.com']);
    } finally {
      globalThis.fetch = origFetch;
      if (prevResendKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevResendKey;
      if (prevLegacyKey !== undefined) process.env.EMAIL_PROVIDER_API_KEY = prevLegacyKey;
      if (prevFrom !== undefined) process.env.EMAIL_FROM_ADDRESS = prevFrom;
      if (prevSmtpFrom !== undefined) process.env.SMTP_FROM = prevSmtpFrom;
      if (prevResendFrom !== undefined) process.env.RESEND_FROM_EMAIL = prevResendFrom;
    }
  });
});

