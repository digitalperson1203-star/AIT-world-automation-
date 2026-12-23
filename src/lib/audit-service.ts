import crypto from 'crypto';
import { prisma as defaultPrisma } from './prisma';

export interface AuditLogEntryParams {
  ticketId?: string | null;
  action: string;
  actor: string;
  details?: string | null;
  resource?: string | null;
  beforeState?: string | null;
  afterState?: string | null;
  reason?: string | null;
  ip?: string | null;
}

/**
 * Computes a SHA-256 cryptographic hash representing the tamper-evident signature of an audit log entry.
 */
export function computeAuditHash(data: {
  prevHash: string;
  timestamp: Date | string;
  actor: string;
  action: string;
  resource?: string | null;
  beforeState?: string | null;
  afterState?: string | null;
  reason?: string | null;
  ip?: string | null;
}): string {
  const ts = typeof data.timestamp === 'string' ? data.timestamp : data.timestamp.toISOString();
  const rawPayload = [
    data.prevHash || 'GENESIS',
    ts,
    data.actor || 'SYSTEM',
    data.action || 'UNKNOWN',
    data.resource || '',
    data.beforeState || '',
    data.afterState || '',
    data.reason || '',
    data.ip || '',
  ].join('|');

  return crypto.createHash('sha256').update(rawPayload).digest('hex');
}

/**
 * Appends a tamper-aware, cryptographically signed audit log to the database.
 * Supports running inside an existing Prisma transaction client or the default client.
 */
export async function recordAuditLog(
  params: AuditLogEntryParams,
  txClient?: any
): Promise<any> {
  if (!txClient) return defaultPrisma.$transaction(tx => recordAuditLog(params, tx));
  const client = txClient;
  const chain = 'audit:' + (params.ticketId ?? 'global');
  await client.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${chain}))`;

  // Retrieve the latest audit log entry to establish the cryptographic chain
  const latestEntry = await client.auditLog.findFirst({
    where: { ticketId: params.ticketId ?? null },
    orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
    select: { hash: true, timestamp: true },
  });

  const prevHash = latestEntry?.hash || 'GENESIS';
  const now = new Date(Math.max(Date.now(), (latestEntry?.timestamp?.getTime() ?? 0) + 1));

  const hash = computeAuditHash({
    prevHash,
    timestamp: now,
    actor: params.actor,
    action: params.action,
    resource: params.resource || (params.ticketId ? `Ticket:${params.ticketId}` : null),
    beforeState: params.beforeState || null,
    afterState: params.afterState || null,
    reason: params.reason || null,
    ip: params.ip || null,
  });

  return await client.auditLog.create({
    data: {
      ticketId: params.ticketId || null,
      action: params.action,
      actor: params.actor,
      details: params.details || null,
      resource: params.resource || (params.ticketId ? `Ticket:${params.ticketId}` : null),
      beforeState: params.beforeState || null,
      afterState: params.afterState || null,
      reason: params.reason || null,
      ip: params.ip || null,
      prevHash,
      hash,
      timestamp: now,
    },
  });
}

/**
 * Validates the cryptographic integrity of the audit log chain for a specific ticket or globally.
 * Returns true if all hashes match and no logs have been tampered with or deleted out of sequence.
 */
export async function verifyAuditLogChain(ticketId?: string): Promise<{
  isValid: boolean;
  totalRecords: number;
  violatedRecordId?: string;
  reason?: string;
}> {
  const where = { ticketId: ticketId ?? null };
  const logs = await defaultPrisma.auditLog.findMany({
    where,
    orderBy: [{ timestamp: 'asc' }, { id: 'asc' }],
  });

  if (logs.length === 0) {
    return { isValid: true, totalRecords: 0 };
  }

  let expectedPrevHash = 'GENESIS';

  for (const log of logs) {
    // If the log was created before hash chaining was introduced, skip or establish baseline
    if (!log.hash || !log.prevHash) {
      continue;
    }

    if (log.prevHash !== expectedPrevHash) {
      return {
        isValid: false,
        totalRecords: logs.length,
        violatedRecordId: log.id,
        reason: `Cryptographic chain broken at record ${log.id}. Expected prevHash ${expectedPrevHash}, found ${log.prevHash}.`,
      };
    }

    const recomputedHash = computeAuditHash({
      prevHash: log.prevHash,
      timestamp: log.timestamp,
      actor: log.actor,
      action: log.action,
      resource: log.resource,
      beforeState: log.beforeState,
      afterState: log.afterState,
      reason: log.reason,
      ip: log.ip,
    });

    if (recomputedHash !== log.hash) {
      return {
        isValid: false,
        totalRecords: logs.length,
        violatedRecordId: log.id,
        reason: `Tamper detected on record ${log.id}. Stored hash ${log.hash} does not match computed hash ${recomputedHash}.`,
      };
    }

    expectedPrevHash = log.hash;
  }

  return {
    isValid: true,
    totalRecords: logs.length,
  };
}
