import { prisma } from './prisma';
import crypto from 'crypto';

/**
 * Generates permanent Customer ID in format CUS-000124 using atomic database sequence.
 * Immune to race conditions under concurrent requests.
 */
export async function generateCustomerId(tx?: any): Promise<string> {
  const db = tx || prisma;
  const counterName = 'customer';

  const res = await db.$queryRaw<Array<{ lastValue: number }>>`
    INSERT INTO "SequenceCounter" ("name", "lastValue", "updatedAt")
    VALUES (${counterName}, 124, NOW())
    ON CONFLICT ("name")
    DO UPDATE SET "lastValue" = "SequenceCounter"."lastValue" + 1, "updatedAt" = NOW()
    RETURNING "lastValue";
  `;

  const value = res[0].lastValue;
  return `CUS-${value.toString().padStart(6, '0')}`;
}

/**
 * Generates unique Ticket ID in format TKT-2026-00125 using atomic database sequence.
 * Immune to race conditions under concurrent requests.
 */
export async function generateTicketId(tx?: any): Promise<string> {
  const year = new Date().getFullYear();
  const db = tx || prisma;
  const counterName = `ticket-${year}`;

  const res = await db.$queryRaw<Array<{ lastValue: number }>>`
    INSERT INTO "SequenceCounter" ("name", "lastValue", "updatedAt")
    VALUES (${counterName}, 125, NOW())
    ON CONFLICT ("name")
    DO UPDATE SET "lastValue" = "SequenceCounter"."lastValue" + 1, "updatedAt" = NOW()
    RETURNING "lastValue";
  `;

  const value = res[0].lastValue;
  return `TKT-${year}-${value.toString().padStart(5, '0')}`;
}

/**
 * Generates a non-predictable, cryptographically secure 128-bit random confirmation token
 * (e.g. "9d8f4e2a1b5c89d34e6fa1b2c3d4e5f6") for public QR verification.
 * Does not expose sequential ticket IDs or predictable counter values.
 */
export function generateConfirmationId(): string {
  return crypto.randomBytes(16).toString('hex');
}
