import { Prisma } from '@prisma/client';
import { prisma } from './prisma';

// Mirror normalizePhoneNumber for legacy numbers, including spaces and trunk prefixes.
const canonical = Prisma.sql`CASE
    WHEN phone ~ '^0[0-9]{10}$' THEN '+91' || right(phone, 10)
    WHEN phone ~ '^[0-9]{10}$' THEN '+91' || phone
    WHEN left(phone, 1) = '+' THEN phone
    ELSE '+' || phone END`;

const normalizedCustomers = Prisma.sql`
  SELECT id, ${canonical} AS canonical
  FROM (
    SELECT id, regexp_replace(mobile, '[[:space:]().-]', '', 'g') AS phone FROM "Customer"
  ) phones`;

export async function engineerContactExists(db: Pick<Prisma.TransactionClient, '$queryRaw'>, email: string, mobile: string) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM (
      SELECT id, email, regexp_replace(mobile, '[[:space:]().-]', '', 'g') AS phone FROM "Engineer"
    ) contacts WHERE lower(trim(email)) = ${email} OR ${canonical} = ${mobile} LIMIT 1`;
  return rows.length > 0;
}

export function mobileMatches(db: Pick<Prisma.TransactionClient, '$queryRaw'>, normalized: string) {
  return db.$queryRaw<{ id: string }[]>`
    SELECT id FROM (${normalizedCustomers}) customers WHERE canonical = ${normalized} LIMIT 2`;
}

export async function customerByMobile(normalized: string) {
  const matches = await mobileMatches(prisma, normalized);
  return matches.length === 1 ? prisma.customer.findUnique({ where: { id: matches[0].id } }) : null;
}

export function duplicateMobileCounts(db: Prisma.TransactionClient) {
  return db.$queryRaw<{ groups: number; records: number }[]>`
    SELECT count(*)::int AS groups, coalesce(sum(n), 0)::int AS records FROM (
      SELECT count(*) AS n FROM (${normalizedCustomers}) customers
      GROUP BY canonical HAVING count(*) > 1
    ) duplicates`;
}
