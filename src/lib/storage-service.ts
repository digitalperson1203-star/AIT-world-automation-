import { prisma } from './prisma';

export async function verifyPdfAccessAuthorization(
  ticketId: string,
  userRole?: string,
  userCustomerId?: string
): Promise<{ authorized: boolean; reason?: string }> {
  const ticket = await prisma.ticket.findFirst({
    where: {
      OR: [{ id: ticketId }, { ticketNumber: ticketId }],
    },
    include: { customer: true },
  });

  if (!ticket) {
    return { authorized: false, reason: 'Ticket not found.' };
  }

  // Company / Admin can access all PDFs
  if (!userRole || userRole === 'company') {
    return { authorized: true };
  }

  // Customer role authorization check
  if (userRole === 'customer') {
    if (userCustomerId && (userCustomerId === ticket.customerId || userCustomerId === ticket.customer.customerCode)) {
      return { authorized: true };
    }
    return {
      authorized: false,
      reason: 'Unauthorized access. Customers can only access their own closure PDFs.',
    };
  }

  return { authorized: false, reason: 'Unauthorized access.' };
}
