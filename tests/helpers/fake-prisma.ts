import crypto from 'crypto';

// Ensure required env vars exist before any src/ module imports src/lib/env.ts
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'postgresql://fake:fake@localhost:5432/fake_test_db';
}
if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) {
  process.env.AUTH_SECRET = 'test-fake-prisma-auth-secret-at-least-32-chars';
}

type Row = Record<string, any>;

function cuid(): string {
  return `cm${crypto.randomBytes(11).toString('hex')}`;
}

function matchesWhere(row: Row, where: Record<string, any> | undefined): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (key === 'OR' && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesWhere(row, sub))) return false;
      continue;
    }
    if (key === 'AND' && Array.isArray(cond)) {
      if (!cond.every((sub) => matchesWhere(row, sub))) return false;
      continue;
    }
    const val = row[key];
    if (cond === undefined) continue;
    if (cond === null) {
      if (val !== null && val !== undefined) return false;
      continue;
    }
    if (typeof cond === 'object' && !(cond instanceof Date)) {
      if ('equals' in cond && val !== cond.equals) return false;
      if ('lt' in cond) {
        if (val === null || val === undefined) return false;
        const v = val instanceof Date ? val.getTime() : val;
        const t = cond.lt instanceof Date ? cond.lt.getTime() : cond.lt;
        if (!(v < t)) return false;
      }
      if ('lte' in cond) {
        if (val === null || val === undefined) return false;
        const v = val instanceof Date ? val.getTime() : val;
        const t = cond.lte instanceof Date ? cond.lte.getTime() : cond.lte;
        if (!(v <= t)) return false;
      }
      if ('gte' in cond) {
        if (val === null || val === undefined) return false;
        const v = val instanceof Date ? val.getTime() : val;
        const t = cond.gte instanceof Date ? cond.gte.getTime() : cond.gte;
        if (!(v >= t)) return false;
      }
      if ('in' in cond && Array.isArray(cond.in)) {
        if (!cond.in.includes(val)) return false;
      }
      if ('contains' in cond) {
        if (typeof val !== 'string' || !val.includes(cond.contains)) return false;
      }
      continue;
    }
    if (val !== cond) return false;
  }
  return true;
}

function applyOrderBy(rows: Row[], orderBy: any): Row[] {
  if (!orderBy) return rows;
  const specs = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const spec of specs) {
      for (const [field, dir] of Object.entries(spec)) {
        const av = a[field] instanceof Date ? a[field].getTime() : a[field];
        const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
        if (av === bv) continue;
        if (av < bv) return dir === 'desc' ? 1 : -1;
        return dir === 'desc' ? -1 : 1;
      }
    }
    return 0;
  });
}

function applyDataUpdate(row: Row, data: Record<string, any>): Row {
  const next = { ...row };
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === 'object' && !(v instanceof Date) && 'increment' in v) {
      next[k] = (Number(next[k]) || 0) + Number(v.increment);
    } else {
      next[k] = v;
    }
  }
  next.updatedAt = new Date();
  return next;
}

async function yieldTick() {
  await Promise.resolve();
}

export interface FakeDbState {
  customer: Row[];
  engineer: Row[];
  ticket: Row[];
  serviceResolution: Row[];
  customerConfirmation: Row[];
  auditLog: Row[];
  otpStore: Row[];
  loginAttempt: Row[];
  sessionRecord: Row[];
  attachment: Row[];
  securityAuditLog: Row[];
  sequenceCounter: Row[];
  throwOnNextSessionLookup?: boolean;
  ticketReadBarrier?: { count: number; reached: number; waiters: Array<() => void> } | null;
}

export const fakeDbState: FakeDbState = {
  customer: [],
  engineer: [],
  ticket: [],
  serviceResolution: [],
  customerConfirmation: [],
  auditLog: [],
  otpStore: [],
  loginAttempt: [],
  sessionRecord: [],
  attachment: [],
  securityAuditLog: [],
  sequenceCounter: [],
  throwOnNextSessionLookup: false,
  ticketReadBarrier: null,
};

export function setTicketReadBarrier(count: number) {
  fakeDbState.ticketReadBarrier = { count, reached: 0, waiters: [] };
}

export function resetFakePrisma() {
  fakeDbState.customer = [];
  fakeDbState.engineer = [];
  fakeDbState.ticket = [];
  fakeDbState.serviceResolution = [];
  fakeDbState.customerConfirmation = [];
  fakeDbState.auditLog = [];
  fakeDbState.otpStore = [];
  fakeDbState.loginAttempt = [];
  fakeDbState.sessionRecord = [];
  fakeDbState.attachment = [];
  fakeDbState.securityAuditLog = [];
  fakeDbState.sequenceCounter = [];
  fakeDbState.throwOnNextSessionLookup = false;
  fakeDbState.ticketReadBarrier = null;
}

function attachRelations(table: keyof FakeDbState, row: Row | null, include?: Record<string, any>): Row | null {
  if (!row) return null;
  const copy = { ...row };
  if (!include) return copy;
  if (table === 'ticket') {
    if (include.customer) {
      copy.customer = fakeDbState.customer.find((c) => c.id === row.customerId) || null;
    }
    if (include.engineer) {
      copy.engineer = row.engineerId
        ? fakeDbState.engineer.find((e) => e.id === row.engineerId) || null
        : null;
    }
    if (include.resolutions) {
      copy.resolutions = fakeDbState.serviceResolution.filter((r) => r.ticketId === row.id);
    }
    if (include.confirmations) {
      copy.confirmations = fakeDbState.customerConfirmation.filter((c) => c.ticketId === row.id);
    }
    if (include.auditLogs) {
      copy.auditLogs = fakeDbState.auditLog.filter((a) => a.ticketId === row.id);
    }
  } else if (table === 'attachment' && include.ticket) {
    copy.ticket = row.ticketId ? fakeDbState.ticket.find((t) => t.id === row.ticketId) || null : null;
  } else if (table === 'customerConfirmation' && include.ticket) {
    copy.ticket = fakeDbState.ticket.find((t) => t.id === row.ticketId) || null;
  }
  return copy;
}

function makeModel(
  table: keyof Omit<FakeDbState, 'throwOnNextSessionLookup' | 'ticketReadBarrier'>,
  uniqueFields: string[] = ['id']
) {
  const getRows = () => fakeDbState[table] as Row[];
  const setRows = (rows: Row[]) => {
    (fakeDbState[table] as Row[]) = rows;
  };

  return {
    async findUnique(args: any = {}) {
      await yieldTick();
      if (table === 'sessionRecord' && fakeDbState.throwOnNextSessionLookup) {
        fakeDbState.throwOnNextSessionLookup = false;
        throw new Error('Simulated DB connection failure during session lookup');
      }
      const found = getRows().find((r) => matchesWhere(r, args.where));
      return attachRelations(table, found || null, args.include);
    },

    async findFirst(args: any = {}) {
      await yieldTick();
      let rows = getRows().filter((r) => matchesWhere(r, args.where));
      rows = applyOrderBy(rows, args.orderBy);
      const result = attachRelations(table, rows[0] || null, args.include);
      if (table === 'ticket' && fakeDbState.ticketReadBarrier) {
        const barrier = fakeDbState.ticketReadBarrier;
        barrier.reached += 1;
        if (barrier.reached < barrier.count) {
          await new Promise<void>((resolve) => barrier.waiters.push(resolve));
        } else {
          fakeDbState.ticketReadBarrier = null;
          for (const w of barrier.waiters) w();
        }
      }
      return result;
    },

    async findMany(args: any = {}) {
      await yieldTick();
      if (typeof args.skip === 'number' && Number.isNaN(args.skip)) {
        throw new Error('PrismaClientValidationError: Invalid NaN skip');
      }
      if (typeof args.take === 'number' && Number.isNaN(args.take)) {
        throw new Error('PrismaClientValidationError: Invalid NaN take');
      }
      let rows = getRows().filter((r) => matchesWhere(r, args.where));
      rows = applyOrderBy(rows, args.orderBy);
      if (typeof args.skip === 'number') rows = rows.slice(args.skip);
      if (typeof args.take === 'number') rows = rows.slice(0, args.take);
      return rows.map((r) => attachRelations(table, r, args.include));
    },

    async count(args: any = {}) {
      await yieldTick();
      return getRows().filter((r) => matchesWhere(r, args.where)).length;
    },

    async create(args: any) {
      await yieldTick();
      const rows = getRows();
      const row: Row = {
        id: args.data.id || cuid(),
        createdAt: new Date(),
        updatedAt: new Date(),
        ...args.data,
      };
      if (table === 'otpStore' && row.attempts === undefined) row.attempts = 0;
      if (table === 'auditLog' && !row.timestamp) row.timestamp = new Date();
      if (table === 'customerConfirmation' && !row.confirmedAt) row.confirmedAt = new Date();
      if (table === 'customerConfirmation' && row.tokenRevokedAt === undefined) row.tokenRevokedAt = null;
      if (table === 'serviceResolution' && !row.submittedAt) row.submittedAt = new Date();
      if (table === 'sessionRecord' && row.revokedAt === undefined) row.revokedAt = null;
      if (table === 'loginAttempt' && row.lockedUntil === undefined) row.lockedUntil = null;

      for (const uf of uniqueFields) {
        if (row[uf] !== undefined && row[uf] !== null && rows.some((r) => r[uf] === row[uf])) {
          const err: any = new Error(`Unique constraint failed on ${uf}`);
          err.code = 'P2002';
          throw err;
        }
      }
      rows.push(row);
      return attachRelations(table, row, args.include);
    },

    async update(args: any) {
      await yieldTick();
      const rows = getRows();
      const idx = rows.findIndex((r) => matchesWhere(r, args.where));
      if (idx === -1) {
        const err: any = new Error('Record to update not found');
        err.code = 'P2025';
        throw err;
      }
      rows[idx] = applyDataUpdate(rows[idx], args.data);
      return attachRelations(table, rows[idx], args.include);
    },

    async updateMany(args: any) {
      await yieldTick();
      // Synchronous check-and-update after await simulates atomic DB UPDATE ... WHERE
      const rows = getRows();
      let count = 0;
      for (let i = 0; i < rows.length; i++) {
        if (matchesWhere(rows[i], args.where)) {
          rows[i] = applyDataUpdate(rows[i], args.data);
          count++;
        }
      }
      return { count };
    },

    async upsert(args: any) {
      await yieldTick();
      const rows = getRows();
      const idx = rows.findIndex((r) => matchesWhere(r, args.where));
      if (idx === -1) {
        const row: Row = {
          id: args.create.id || cuid(),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...args.create,
        };
        rows.push(row);
        return attachRelations(table, row, args.include);
      }
      rows[idx] = applyDataUpdate(rows[idx], args.update);
      return attachRelations(table, rows[idx], args.include);
    },

    async delete(args: any) {
      await yieldTick();
      const rows = getRows();
      const idx = rows.findIndex((r) => matchesWhere(r, args.where));
      if (idx === -1) {
        const err: any = new Error('Record to delete not found');
        err.code = 'P2025';
        throw err;
      }
      const [removed] = rows.splice(idx, 1);
      return removed;
    },

    async deleteMany(args: any = {}) {
      await yieldTick();
      const rows = getRows();
      const kept: Row[] = [];
      let count = 0;
      for (const r of rows) {
        if (matchesWhere(r, args.where)) {
          count++;
        } else {
          kept.push(r);
        }
      }
      setRows(kept);
      return { count };
    },
  };
}

export const fakePrisma: any = {
  emailTemplate: { findUnique: async () => null },
  customer: makeModel('customer', ['id', 'customerCode', 'email']),
  engineer: makeModel('engineer', ['id', 'email']),
  ticket: makeModel('ticket', ['id', 'ticketNumber']),
  serviceResolution: makeModel('serviceResolution', ['id']),
  customerConfirmation: makeModel('customerConfirmation', ['id', 'confirmationCode', 'verificationToken', 'tokenHash']),
  auditLog: makeModel('auditLog', ['id']),
  otpStore: makeModel('otpStore', ['id']),
  loginAttempt: makeModel('loginAttempt', ['id', 'key']),
  sessionRecord: makeModel('sessionRecord', ['id', 'sessionId', 'tokenHash']),
  attachment: makeModel('attachment', ['id', 'filename']),
  securityAuditLog: makeModel('securityAuditLog', ['id']),
  sequenceCounter: makeModel('sequenceCounter', ['name']),

  async $executeRaw() { return 1; },
  async $queryRaw(strings: TemplateStringsArray, ...values: any[]) {
    await yieldTick();
    const sql = strings.join('?');
    if (sql.includes('WHERE canonical =')) {
      return fakeDbState.customer.filter(c => c.mobile === values.at(-1)).slice(0, 2);
    }
    if (sql.includes('SequenceCounter')) {
      const counterName = String(values[0] || 'ticket-2026');
      let counter = fakeDbState.sequenceCounter.find((c) => c.name === counterName);
      if (!counter) {
        const initial = counterName === 'customer' ? 124 : 125;
        counter = { name: counterName, lastValue: initial, updatedAt: new Date() };
        fakeDbState.sequenceCounter.push(counter);
      } else {
        counter.lastValue += 1;
        counter.updatedAt = new Date();
      }
      return [{ lastValue: counter.lastValue }];
    }
    return [{ '?column?': 1 }];
  },

  async $transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
    return await fn(fakePrisma);
  },
};

// Inject into globalThis BEFORE src/lib/prisma.ts is ever imported
(globalThis as any).prisma = fakePrisma;
