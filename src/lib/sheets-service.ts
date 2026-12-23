export interface SheetRow {
  ticketId: string;
  customerId: string;
  customerName: string;
  companyName: string;
  email: string;
  mobile: string;
  product: string;
  serialNumber: string;
  problem: string;
  engineer: string;
  createdDate: string;
  visitDate: string;
  diagnosis: string;
  resolution: string;
  status: string;
  closedBy: string;
  verificationMethod: string;
  confirmationId: string;
  closureDate: string;
  closureTime: string;
  pdfLink: string;
}

/**
 * Neutralizes spreadsheet formula injection (CSV/Google Sheets) by prefixing
 * values starting with =, +, -, @, tab, or carriage return with a single quote.
 */
export function sanitizeSheetCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/^[\s]*[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Transforms a ticket into a flat Google Sheets row representation.
 */
export function buildSheetRow(ticket: any): SheetRow {
  const latestRes = ticket.resolutions?.[0];
  const latestConf = ticket.confirmations?.[0];

  return {
    ticketId: sanitizeSheetCell(ticket.ticketNumber),
    customerId: sanitizeSheetCell(ticket.customer?.customerCode || 'N/A'),
    customerName: sanitizeSheetCell(ticket.customer?.name || 'N/A'),
    companyName: sanitizeSheetCell(ticket.customer?.companyName || 'N/A'),
    email: sanitizeSheetCell(ticket.customer?.email || 'N/A'),
    mobile: sanitizeSheetCell(ticket.customer?.mobile || 'N/A'),
    product: sanitizeSheetCell(ticket.productName),
    serialNumber: sanitizeSheetCell(ticket.serialNumber),
    problem: sanitizeSheetCell(ticket.problemDescription),
    engineer: sanitizeSheetCell(ticket.engineer ? ticket.engineer.name : 'Unassigned'),
    createdDate: ticket.createdAt ? new Date(ticket.createdAt).toISOString().split('T')[0] : 'N/A',
    visitDate: sanitizeSheetCell(ticket.visitDate || 'N/A'),
    diagnosis: sanitizeSheetCell(latestRes ? latestRes.diagnosis : 'Pending'),
    resolution: sanitizeSheetCell(latestRes ? latestRes.workPerformed : 'Pending'),
    status: sanitizeSheetCell(ticket.status),
    closedBy: sanitizeSheetCell(latestConf ? latestConf.closedBy : 'N/A'),
    verificationMethod: sanitizeSheetCell(latestConf ? latestConf.verificationMethod : 'N/A'),
    confirmationId: sanitizeSheetCell(latestConf ? latestConf.confirmationCode : 'N/A'),
    closureDate: latestConf ? new Date(latestConf.confirmedAt).toISOString().split('T')[0] : 'N/A',
    closureTime: latestConf ? new Date(latestConf.confirmedAt).toLocaleTimeString('en-IN') : 'N/A',
    pdfLink: ticket.status === 'CLOSED' ? `/service-closure-report/${ticket.id}` : 'N/A',
  };
}

export async function getSheetsSyncStatus() {
  return { isSynced: false, configured: false, statusText: 'Unavailable' };
}
