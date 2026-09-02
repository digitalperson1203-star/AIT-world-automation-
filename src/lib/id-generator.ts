import { prisma } from './prisma';

/**
 * Generates permanent Customer ID in format CUS-000124
 */
export async function generateCustomerId(): Promise<string> {
  const count = await prisma.customer.count();
  const nextNum = (count + 124).toString().padStart(6, '0');
  return `CUS-${nextNum}`;
}

/**
 * Generates unique Ticket ID in format TKT-2026-00125
 */
export async function generateTicketId(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.ticket.count();
  const nextNum = (count + 125).toString().padStart(5, '0');
  return `TKT-${year}-${nextNum}`;
}

/**
 * Generates unique Confirmation ID in format CNF-2026-00125-8742
 */
export function generateConfirmationId(ticketNumber: string): string {
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `CNF-${ticketNumber.replace('TKT-', '')}-${randomSuffix}`;
}
