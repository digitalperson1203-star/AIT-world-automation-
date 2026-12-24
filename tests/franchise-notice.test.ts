import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { prisma } from '../src/lib/prisma';
import { SESSION_COOKIE_NAME, signSession } from '../src/lib/auth-session';
import { PUT } from '../src/app/api/email-templates/route';
import { POST } from '../src/app/api/tickets/route';

test('admin templates and one automatic notice per new ticket for the linked franchisee', async t => {
  const key = randomUUID();
  const recipient = key + '@example.org';
  process.env.RESEND_API_KEY = randomUUID();
  process.env.RESEND_DOMAIN_VERIFIED = 'false';
  process.env.RESEND_TEST_RECIPIENT = recipient;
  const sent: { to: string[]; subject: string; html: string }[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    sent.push(JSON.parse(String(options.body)));
    return new Response('{}', { status: sent.length === 1 ? 200 : 500 });
  });
  const admin = await signSession({ role: 'company', id: 'admin' });
  const engineer = await prisma.engineer.create({ data: {
    name: 'Engineer', email: key + 'e@example.org', mobile: '1234567890', specialization: 'Pump',
    franchisee: { create: { code: key, city: 'Pune', name: 'Branch' } },
  } });
  const customer = await prisma.customer.create({ data: {
    customerCode: key, name: 'Sample', mobile: '1234567890', email: key + 'c@example.org',
    companyName: 'Branch', address: '', franchiseeCode: key,
  } });
  const other = await prisma.engineer.create({ data: {
    name: 'Other', email: key + 'o@example.org', mobile: '1234567891', specialization: 'Pump',
    franchisee: { create: { code: randomUUID(), city: 'Surat', email: 'other@example.org' } },
  } });
  const user = await signSession({ role: 'customer', id: customer.id });
  const request = (body: object, token = admin, method = 'PUT') => new Request('http://localhost/api/' +
    (method === 'PUT' ? 'email-templates' : 'tickets'), {
    method, headers: { origin: 'http://localhost', cookie: SESSION_COOKIE_NAME + '=' + token,
      'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const address = { code: key, previous: null, email: recipient };
  assert.equal((await PUT(request(address, user))).status, 403);
  assert.equal((await PUT(request(address))).status, 200);
  const existing = await prisma.emailTemplate.findUnique({ where: { kind: 'franchisee' } });
  const template = { kind: 'franchisee', subject: 'Opened {{ticketNumber}}', body: '{{customerName}} / {{product}}',
    version: existing?.updatedAt.toISOString() ?? null };
  assert.equal((await PUT(request(template, user))).status, 403);
  assert.equal((await PUT(request({ ...template, body: '{{otp}}' }))).status, 400);
  assert.equal((await PUT(request(template))).status, 200);
  assert.equal((await PUT(request(template))).status, 409);
  const copy = { ...template, version: null, subject: 'Copy {{ticketNumber}}', preset: { name: key } };
  assert.equal((await PUT(request(copy, user))).status, 403);
  const created = await PUT(request(copy));
  assert.equal(created.status, 200);
  const preset = await created.json();
  assert.ok(preset.preset.id);
  assert.equal((await PUT(request(copy))).status, 409);
  assert.equal((await PUT(request({ ...preset, body: 'Updated text' }))).status, 200);
  assert.equal((await PUT(request(preset))).status, 409);
  const submit = (engineerId: string, id: string) => {
    const req = request({ customerId: customer.id, productName: '<Pump>', problemDescription: 'Broken pump', engineerId }, admin, 'POST');
    req.headers.set('Idempotency-Key', id);
    return POST(req);
  };
  assert.equal((await submit(other.id, key)).status, 400);
  assert.equal(sent.length, 0);
  const first = await submit(engineer.id, key);
  assert.equal(first.status, 200);
  const { ticket } = await first.json();
  assert.equal((await submit(engineer.id, key)).status, 200);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, [recipient]);
  assert.equal(sent[0].subject, 'Opened ' + ticket.ticketNumber);
  assert.match(sent[0].html, /Sample \/ &lt;Pump&gt;/);
  const failed = await submit('', randomUUID());
  assert.equal(failed.status, 200);
  assert.match((await failed.json()).notification, /failed/);
  assert.equal(sent.length, 2);
});
