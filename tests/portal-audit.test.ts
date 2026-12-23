import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { prisma } from '../src/lib/prisma';
import { sendCustomerOtpEmail } from '../src/lib/email-service';
import { canDeliver, getEmailConfig } from '../src/lib/email-config';
import { generateAndSendOtp } from '../src/lib/otp-service';
import { POST } from '../src/app/api/auth/otp/route';
import { serializeTicketByRole } from '../src/lib/ticket-dto';
import { redactSensitiveData } from '../src/lib/logger';
import { createTicketSchema } from '../src/lib/validations';
import { checkRateLimit } from '../src/lib/rate-limit';

describe('Portal preflight', () => {
  const inbox = 'registered@example.com';
  const target = 'AUDIT-' + randomUUID();
  const key = 'otp-send:' + target;
  const clear = async () => {
    await prisma.otpStore.deleteMany({ where: { target } });
    await prisma.loginAttempt.deleteMany({ where: { key } });
  };

  it('rejects missing credentials, a missing inbox and mismatched recipients before delivery', async t => {
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_PROVIDER_API_KEY;
    delete process.env.RESEND_TEST_RECIPIENT;
    process.env.RESEND_DOMAIN_VERIFIED = 'false';
    process.env.SMTP_FROM = 'unverified@example.com';
    const calls = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
    assert.equal((await sendCustomerOtpEmail(target, inbox)).success, false);
    process.env.EMAIL_PROVIDER_API_KEY = randomUUID();
    assert.equal((await sendCustomerOtpEmail(target, inbox)).success, false);
    process.env.RESEND_TEST_RECIPIENT = inbox;
    assert.equal((await sendCustomerOtpEmail(target, 'other@example.com')).success, false);
    assert.equal(calls.mock.callCount(), 0);
    assert.equal(getEmailConfig().fromAddress, 'onboarding@resend.dev');
    assert.equal(canDeliver(getEmailConfig(), inbox), true);
    process.env.RESEND_DOMAIN_VERIFIED = 'true';
    process.env.RESEND_FROM_EMAIL = 'verified@example.com';
    assert.equal(canDeliver(getEmailConfig(), 'other@example.com'), true);
  });

  it('delivers once to the registered customer, issues a session and rejects reuse', async t => {
    const email = randomUUID() + '@example.com';
    process.env.RESEND_API_KEY = randomUUID();
    process.env.RESEND_DOMAIN_VERIFIED = 'false';
    process.env.RESEND_TEST_RECIPIENT = email;
    const customer = await prisma.customer.create({
      data: { name: 'Audit', companyName: 'Test', mobile: '0000000000', address: '', email, customerCode: target },
    });
    t.after(async () => {
      await clear();
      await prisma.sessionRecord.deleteMany({ where: { userId: customer.id } });
      await prisma.customer.delete({ where: { id: customer.id } });
    });
    let received = '';
    t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      const mail = JSON.parse(String(init.body));
      assert.ok(mail.to.length === 1 && mail.to[0] === email);
      received = mail.html.match(/>\s*(\d{6})\s*</)?.[1] ?? '';
      return Response.json({ id: randomUUID() });
    });
    const submit = (action: string) => POST(new Request('http://localhost/api/auth/otp', {
      method: 'POST', headers: { origin: 'http://localhost' },
      body: JSON.stringify({ target: email, action, otp: received }),
    }));
    const sent = await submit('send');
    assert.ok(received.length === 6);
    assert.ok(!(await sent.text()).includes(received));
    const response = await submit('verify');
    assert.equal(response.status, 200);
    assert.ok(response.headers.get('set-cookie')?.includes('HttpOnly'));
    assert.equal((await submit('verify')).status, 401);
  });

  it('invalidates rejected codes and never returns provider details', async t => {
    t.after(clear);
    process.env.RESEND_DOMAIN_VERIFIED = 'false';
    process.env.RESEND_TEST_RECIPIENT = inbox;
    process.env.RESEND_API_KEY = randomUUID();
    const detail = randomUUID();
    t.mock.method(globalThis, 'fetch', async () => new Response(detail, { status: 403 }));
    const result = await sendCustomerOtpEmail(target, inbox);
    assert.equal(result.success, false);
    assert.ok(!JSON.stringify(result).includes(detail));
    assert.equal(await prisma.otpStore.count({ where: { target } }), 0);
  });

  it('reserves only three concurrent sends and retains one active record', async t => {
    t.after(clear);
    const sent = await Promise.all(Array.from({ length: 6 }, () => generateAndSendOtp(target)));
    assert.equal(sent.filter(r => r.success).length, 3);
    assert.equal(await prisma.otpStore.count({ where: { target } }), 1);
  });

  it('expires incomplete rate windows', async t => {
    t.after(clear);
    await prisma.loginAttempt.create({ data: { key, attempts: 2, createdAt: new Date(0) } });
    assert.equal((await checkRateLimit(key, { maxAttempts: 3 })).remainingAttempts, 3);
  });

  it('rejects invalid requests before verification', async () => {
    for (const [body, origin, status] of [
      ['null', 'http://localhost', 400],
      ['{}', 'https://example.org', 403],
      [JSON.stringify({action:'verify', target, otp:'abcdef'}), 'http://localhost', 400],
    ] as const) {
      const res = await POST(new Request('http://localhost/api/auth/otp', { method: 'POST', headers: { origin }, body }));
      assert.equal(res.status, status);
    }
  });

  it('excludes PIN hashes from admin responses and sensitive keys from logs', () => {
    const dto = serializeTicketByRole({ engineer: { name: 'Test', pinHash: randomUUID() } }, 'company');
    assert.deepEqual(dto.engineer, { name: 'Test' });
    const safe = redactSensitiveData({ RESEND_API_KEY: randomUUID(), error: new Error(randomUUID()) });
    assert.equal(safe.RESEND_API_KEY, '[REDACTED]');
    assert.equal(safe.error.message, undefined);
  });

  it('renders every declared icon as SVG with no font ligatures', async () => {
    const { readFileSync } = await import('node:fs');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { default: AppIcon } = await import('../src/components/AppIcon');
    const source = readFileSync('src/components/AppIcon.tsx', 'utf8');
    const names = [...source.matchAll(/\| '([a-z_0-9]+)'/g)].map(match => match[1]);
    for (const name of ['badge', 'confirmation_number', 'hourglass_top', 'check_circle']) {
      assert.ok(names.includes(name));
    }
    for (const name of names) {
      const markup = renderToStaticMarkup(AppIcon({ name: name as Parameters<typeof AppIcon>[0]['name'] }));
      assert.match(markup, /^<svg/);
      assert.match(markup, /<(path|rect|circle|line|polyline|polygon)/);
      assert.ok(!markup.includes('>' + name + '<'));
    }
  });

  it('validates date and priority while allowing an unassigned ticket', () => {
    const ticket = { customerId: 'customer', productName: 'Pump', problemDescription: 'No output', engineerId: '', visitDate: '' };
    assert.ok(createTicketSchema.safeParse(ticket).success);
    assert.ok(!createTicketSchema.safeParse({ ...ticket, visitDate: '2026-02-30' }).success);
    assert.ok(!createTicketSchema.safeParse({ ...ticket, priority: 'urgent' }).success);
  });
});
