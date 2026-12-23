import type { Prisma } from '@prisma/client';

export function ticketSearch(query: string): Prisma.TicketWhereInput[] {
  const text = { contains: query, mode: 'insensitive' as const };
  return [
    { ticketNumber: text },
    { productName: text },
    { serialNumber: text },
    { problemDescription: text },
    { customer: { name: text } },
    { customer: { companyName: text } },
    { customer: { customerCode: text } },
  ];
}
