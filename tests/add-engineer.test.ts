import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { POST } from '../src/app/api/engineers/route';
import { prisma } from '../src/lib/prisma';
import { SESSION_COOKIE_NAME, signSession } from '../src/lib/auth-session';
import { verifyPassword } from '../src/lib/password-utils';

test('only admins can register a unique engineer with a hashed access key', async t => {
  process.env.AUTH_SECRET = randomUUID();
  const original = { create: prisma.sessionRecord.create, findUnique: prisma.sessionRecord.findUnique };
  const transaction = prisma.$transaction;
  t.after(() => { Object.assign(prisma.sessionRecord, original); Object.assign(prisma, { $transaction: transaction }); });
  Object.assign(prisma.sessionRecord, { create: async () => ({}), findUnique: async () => ({
    revokedAt: null, expiresAt: new Date(Date.now() + 60000),
  }) });
  const profile = { name: 'Demo Engineer', specialization: 'Automation',
    mobile: '90000 12345', email: 'Demo@example.org', password: String(randomUUID()) };
  let stored: { mobile: string; email: string; pinHash: string } | undefined;
  Object.assign(prisma, { $transaction: async (run: (tx: unknown) => Promise<unknown>) => run({
    $executeRaw: async () => 0,
    engineer: {
      findMany: async () => stored ? [stored] : [],
      create: async ({ data }: { data: typeof stored }) => {
        stored = data;
        return { id: 'new', name: profile.name, specialization: profile.specialization };
      },
    },
    auditLog: { findFirst: async () => null, create: async () => ({}) },
  }) });
  async function submit(role: 'company' | 'engineer' | 'customer' | null, body = profile,
    origin = 'http://localhost', id = role === 'company' ? 'admin' : 'test') {
    const token = role ? await signSession({ role, id, name: 'Test', email: 'test@example.org' }) : '';
    return POST(new Request('http://localhost/api/engineers', {
      method: 'POST', headers: { origin, 'Content-Type': 'application/json',
        cookie: SESSION_COOKIE_NAME + '=' + token }, body: JSON.stringify(body),
    }));
  }
  assert.equal((await submit(null)).status, 401);
  assert.equal((await submit('customer')).status, 403);
  assert.equal((await submit('engineer')).status, 403);
  assert.equal((await submit('company', profile, 'http://localhost', 'other')).status, 403);
  assert.equal((await submit('company', profile, 'https://example.org')).status, 403);
  assert.equal(stored, undefined);
  assert.equal((await submit('company', { ...profile, password: '' })).status, 400);
  const created = await submit('company');
  assert.equal(created.status, 201);
  assert.deepEqual(Object.keys((await created.json()).engineer).sort(), ['id', 'name', 'specialization']);
  const saved = () => stored;
  stored = saved();
  assert.ok(stored && verifyPassword(profile.password, stored.pinHash));
  assert.equal(stored.email, 'demo@example.org');
  assert.equal(stored.mobile, '+919000012345');
  assert.equal((await submit('company', { ...profile, email: 'another@example.org', mobile: stored.mobile })).status, 409);
  assert.equal((await submit('company', { ...profile, mobile: '9000012346' })).status, 409);
});
