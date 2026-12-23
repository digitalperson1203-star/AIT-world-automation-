import test from 'node:test';
import assert from 'node:assert/strict';
import { getClientIp } from '../src/lib/security-audit';
import { register } from '../src/instrumentation';

test('proxy trust is explicit, checks the final hop and warns in production', t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const original = process.env;
  process.env = { ...original, NODE_ENV: 'production' };
  t.after(() => { process.env = original; });
  delete process.env.TRUST_PROXY;
  const ip = (value: string) => getClientIp(new Request('http://localhost', { headers: { 'x-forwarded-for': value } }));
  register();
  assert.equal(ip('192.0.2.1'), '127.0.0.1');
  process.env.TRUST_PROXY = 'true';
  register();
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(ip('192.0.2.1, 192.0.2.2'), '192.0.2.2');
  assert.equal(ip('192.0.2.1, invalid'), '127.0.0.1');
});

import { supersededClosure } from '../src/lib/confirmation';

test('legacy closed confirmations cannot survive a reopen or later closure', () => {
  const old = { id: 'old', confirmedAt: new Date(1) };
  const latest = { id: 'latest', confirmedAt: new Date(2) };
  const record = { id: old.id, actionType: 'CLOSED', ticket: { status: 'CLOSED', confirmations: [latest, old] } };
  assert.equal(supersededClosure(record), true);
  assert.equal(supersededClosure({ ...record, id: latest.id }), false);
  record.ticket.status = 'REOPENED';
  assert.equal(supersededClosure({ ...record, id: latest.id }), true);
});

import { loginDestination } from '../src/lib/login-destination';

test('login keeps permitted deep links and refuses external or wrong-role destinations', () => {
  const go = (path: string) => loginDestination('engineer', '?redirect=' + encodeURIComponent(path));
  assert.equal(go('/engineer/tickets/TKT-123?tab=a#notes'), '/engineer/tickets/TKT-123?tab=a#notes');
  assert.equal(loginDestination('company', '?redirect=/company/customers'), '/company/customers');
  assert.equal(loginDestination('customer', '?redirect=/customer/tickets/abc'), '/customer/tickets/abc');
  for (const bad of ['https://other.invalid', '//other.invalid', '/company', '/engineer/../company', '/engineer/%2f', '/customer/login', '/api/tickets']) {
    assert.equal(go(bad), '/engineer');
  }
});

import { POST as logout } from '../src/app/api/auth/logout/route';
import { prisma } from '../src/lib/prisma';
import { signSession, SESSION_COOKIE_NAME } from '../src/lib/auth-session';
import { randomUUID } from 'node:crypto';

test('logout fails visibly when both session lookup and revocation are unavailable', async t => {
  const originalEnv = process.env;
  process.env = { ...originalEnv, AUTH_SECRET: randomUUID() };
  const records = prisma.sessionRecord;
  const original = { create: records.create, findUnique: records.findUnique, updateMany: records.updateMany };
  t.after(() => {
    Object.assign(records, original);
    process.env = originalEnv;
  });
  const unavailable = async () => { throw new Error('offline'); };
  Object.assign(records, { create: async () => ({}), findUnique: unavailable, updateMany: unavailable });
  const token = await signSession({ id: 'admin', role: 'company', name: 'Admin' });
  const result = await logout(new Request('http://localhost/api/auth/logout', {
    method: 'POST', headers: { origin: 'http://localhost', cookie: SESSION_COOKIE_NAME + '=' + token },
  }));
  assert.equal(result.status, 503);
  assert.equal(result.headers.has('set-cookie'), false);
});
