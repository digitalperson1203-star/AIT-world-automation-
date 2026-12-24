import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { GET } from '../src/app/api/tickets/options/route';
import { prisma } from '../src/lib/prisma';
import { SESSION_COOKIE_NAME, signSession } from '../src/lib/auth-session';

test('ticket options are private, company-only and independent of ticket history', async t => {
  process.env.AUTH_SECRET = randomUUID();
  const fields: string[][] = [];
  const lookup = async ({ select }: { select: Record<string, boolean> }) => {
    fields.push(Object.keys(select).sort());
    return [];
  };
  function stub(target: object, overrides: Record<string, unknown>) {
    const original = Object.fromEntries(Object.keys(overrides).map(k => [k, Reflect.get(target, k)]));
    t.after(() => { Object.assign(target, original); });
    Object.assign(target, overrides);
  }
  stub(prisma.sessionRecord, {
    create: async () => ({}),
    findUnique: async () => ({ revokedAt: null, expiresAt: new Date(Date.now() + 60000) }),
  });
  stub(prisma.customer, { findMany: lookup });
  stub(prisma.engineer, { findMany: lookup });
  async function request(role?: 'company' | 'customer' | 'engineer') {
    const token = role ? await signSession({ role, name: 'Demo', id: 'admin', email: 'demo@example.org' }) : '';
    return GET(new Request('http://localhost/api/tickets/options', {
      headers: { cookie: SESSION_COOKIE_NAME + '=' + token },
    }));
  }
  assert.equal((await request()).status, 401);
  assert.equal((await request('engineer')).status, 403);
  assert.equal((await request('customer')).status, 403);
  assert.equal(fields.length, 0);
  const result = await request('company');
  assert.equal(result.status, 200);
  assert.match(result.headers.get('cache-control') || '', /no-store/);
  assert.deepEqual(fields, [['companyName', 'customerCode', 'franchiseeCode', 'id', 'name'], ['franchiseeCode', 'id', 'name', 'specialization']]);
});
