/**
 * Data Transfer Objects (DTOs) for Customer Data Minimization.
 * Enforces least-privilege exposure by stripping internal IDs, engineer notes,
 * audit metadata, admin tracking fields, and cross-account details from customer-facing APIs.
 */

export interface CustomerFacingTicketDto {
  ticketNumber: string;
  productName: string;
  serialNumber: string;
  problemDescription: string;
  priority: string;
  visitDate: string | null;
  status: string;
  createdAt: string | Date;
  updatedAt: string | Date;
  customer?: {
    customerCode: string;
    companyName: string;
    name: string;
  } | null;
  engineer?: {
    name: string;
    specialization: string;
  } | null;
  resolutions: Array<{
    diagnosis: string;
    workPerformed: string;
    partsUsed?: string | null;
    submittedAt: string | Date;
    attachments?: string[];
  }>;
  confirmations: Array<{
    closedBy: string;
    verificationMethod: string;
    confirmationCode: string;
    actionType: string;
    confirmedAt: string | Date;
    reopenReason?: string | null;
  }>;
}

export interface EngineerFacingTicketDto {
  id: string;
  ticketNumber: string;
  productName: string;
  serialNumber: string;
  problemDescription: string;
  priority: string;
  visitDate: string | null;
  status: string;
  createdAt: string | Date;
  updatedAt: string | Date;
  customer?: {
    customerCode: string;
    companyName: string;
    name: string;
    mobile: string;
    address: string;
  } | null;
  engineer?: {
    id: string;
    name: string;
    specialization: string;
  } | null;
  resolutions: Array<{
    id: string;
    diagnosis: string;
    workPerformed: string;
    partsUsed?: string | null;
    engineerNotes?: string | null;
    submittedAt: string | Date;
    attachments?: string[];
  }>;
  confirmations: Array<{
    confirmationCode: string;
    actionType: string;
    confirmedAt: string | Date;
    reopenReason?: string | null;
    reopenComments?: string | null;
  }>;
}

/**
 * Sanitizes a ticket object for customer consumption:
 * - Strips internal database CUIDs
 * - Strips internal engineerNotes (only diagnosis and workPerformed are customer-visible)
 * - Strips internal AuditLog records
 * - Strips Google Sheets sync tracking metadata
 * - Strips engineer personal credentials/contact info
 */
export function toCustomerTicketDto(ticket: any): CustomerFacingTicketDto {
  if (!ticket) return ticket;

  const parsedResolutions = (ticket.resolutions || []).map((r: any) => {
    let attachments: string[] = [];
    if (r.attachmentsJson) {
      try {
        attachments = JSON.parse(r.attachmentsJson);
      } catch {
        attachments = [];
      }
    }
    return {
      diagnosis: r.diagnosis,
      workPerformed: r.workPerformed,
      partsUsed: r.partsUsed || null,
      submittedAt: r.submittedAt,
      attachments,
    };
  });

  const parsedConfirmations = (ticket.confirmations || []).map((c: any) => ({
    closedBy: c.closedBy,
    verificationMethod: c.verificationMethod,
    confirmationCode: c.confirmationCode,
    actionType: c.actionType,
    confirmedAt: c.confirmedAt,
    reopenReason: c.reopenReason || null,
  }));

  return {
    ticketNumber: ticket.ticketNumber,
    productName: ticket.productName,
    serialNumber: ticket.serialNumber,
    problemDescription: ticket.problemDescription,
    priority: ticket.priority,
    visitDate: ticket.visitDate || null,
    status: ticket.status,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    customer: ticket.customer
      ? {
          customerCode: ticket.customer.customerCode,
          companyName: ticket.customer.companyName,
          name: ticket.customer.name,
        }
      : undefined,
    engineer: ticket.engineer
      ? {
          name: ticket.engineer.name,
          specialization: ticket.engineer.specialization,
        }
      : undefined,
    resolutions: parsedResolutions,
    confirmations: parsedConfirmations,
  };
}

/**
 * Sanitizes a ticket object for field engineer consumption:
 * - Includes customer contact and location for service dispatch
 * - Includes previous diagnosis and engineerNotes
 * - Omits internal admin Google Sheets sync credentials
 */
export function toEngineerTicketDto(ticket: any): EngineerFacingTicketDto {
  if (!ticket) return ticket;

  const parsedResolutions = (ticket.resolutions || []).map((r: any) => {
    let attachments: string[] = [];
    if (r.attachmentsJson) {
      try {
        attachments = JSON.parse(r.attachmentsJson);
      } catch {
        attachments = [];
      }
    }
    return {
      id: r.id,
      diagnosis: r.diagnosis,
      workPerformed: r.workPerformed,
      partsUsed: r.partsUsed || null,
      engineerNotes: r.engineerNotes || null,
      submittedAt: r.submittedAt,
      attachments,
    };
  });

  const parsedConfirmations = (ticket.confirmations || []).map((c: any) => ({
    confirmationCode: c.confirmationCode,
    actionType: c.actionType,
    confirmedAt: c.confirmedAt,
    reopenReason: c.reopenReason || null,
    reopenComments: c.reopenComments || null,
  }));

  return {
    id: ticket.id,
    ticketNumber: ticket.ticketNumber,
    productName: ticket.productName,
    serialNumber: ticket.serialNumber,
    problemDescription: ticket.problemDescription,
    priority: ticket.priority,
    visitDate: ticket.visitDate || null,
    status: ticket.status,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    customer: ticket.customer
      ? {
          customerCode: ticket.customer.customerCode,
          companyName: ticket.customer.companyName,
          name: ticket.customer.name,
          mobile: ticket.customer.mobile,
          address: ticket.customer.address,
        }
      : undefined,
    engineer: ticket.engineer
      ? {
          id: ticket.engineer.id,
          name: ticket.engineer.name,
          specialization: ticket.engineer.specialization,
        }
      : undefined,
    resolutions: parsedResolutions,
    confirmations: parsedConfirmations,
  };
}

/**
 * Dispatches ticket serialization based on the active caller's role.
 */
export function serializeTicketByRole(ticket: any, role: string): any {
  if (role === 'customer') {
    return toCustomerTicketDto(ticket);
  }
  if (role === 'engineer') {
    return toEngineerTicketDto(ticket);
  }
  // A credential hash must never cross the API boundary, even for an admin.
  if (!ticket.engineer) return ticket;
  const { pinHash, ...engineer } = ticket.engineer;
  return { ...ticket, engineer };
}
