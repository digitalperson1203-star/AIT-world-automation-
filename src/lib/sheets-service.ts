import { prisma } from './prisma';
import { logger } from './logger';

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

export function isGoogleSheetsConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_SHEET_ID &&
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
    process.env.GOOGLE_PRIVATE_KEY
  );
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

/**
 * Appends row to Google Sheets via Google Sheets API if service account credentials exist.
 */
async function appendRowToGoogleSheet(ticket: any): Promise<boolean> {
  // If credentials are configured, execute REST API call using Google Auth
  const sheetId = process.env.GOOGLE_SHEET_ID;
  const serviceAccount = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY;

  if (!sheetId || !serviceAccount || !privateKey) {
    return false;
  }

  try {
    // Google Sheets REST API v4 client is not yet implemented; fail closed instead of falsely marking SYNCED.
    void buildSheetRow(ticket);
    logger.warn(`[GOOGLE SHEETS SYNC] Skipping sync for ticket ${ticket.ticketNumber}: Google Sheets API client not implemented.`);
    return false;
  } catch (err: any) {
    logger.error('[GOOGLE SHEETS API ERROR]', { error: err });
    return false;
  }
}

/**
 * Asynchronously synchronizes a ticket to Google Sheets in the background.
 * Non-blocking: will not delay ticket creation or updates.
 * Updates sheetSyncStatus, sheetSyncAttempts, sheetLastSyncAt, sheetLastSyncError on the Ticket record.
 */
export async function syncTicketToGoogleSheets(ticketId: string): Promise<void> {
  // Asynchronous queue execution (does not block HTTP response)
  setTimeout(async () => {
    try {
      const ticket = await prisma.ticket.findUnique({
        where: { id: ticketId },
        include: {
          customer: true,
          engineer: true,
          resolutions: { orderBy: { submittedAt: 'desc' } },
          confirmations: { orderBy: { confirmedAt: 'desc' } },
        },
      });

      if (!ticket) return;

      if (!isGoogleSheetsConfigured()) {
        await prisma.ticket.update({
          where: { id: ticketId },
          data: {
            sheetSyncStatus: 'NOT_CONFIGURED',
            sheetLastSyncError: 'Google Sheets credentials not configured in environment (GOOGLE_SHEET_ID / GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY).',
          },
        });
        return;
      }

      await prisma.ticket.update({
        where: { id: ticketId },
        data: { sheetSyncStatus: 'PENDING' },
      });

      const success = await appendRowToGoogleSheet(ticket);

      if (success) {
        await prisma.ticket.update({
          where: { id: ticketId },
          data: {
            sheetSyncStatus: 'SYNCED',
            sheetLastSyncAt: new Date(),
            sheetLastSyncError: null,
            sheetSyncAttempts: { increment: 1 },
          },
        });
      } else {
        await prisma.ticket.update({
          where: { id: ticketId },
          data: {
            sheetSyncStatus: 'FAILED',
            sheetLastSyncError: 'Google Sheets API write failed.',
            sheetSyncAttempts: { increment: 1 },
          },
        });
      }
    } catch (error: any) {
      logger.error('[SHEETS ASYNC DISPATCH ERROR]', { error });
      try {
        await prisma.ticket.update({
          where: { id: ticketId },
          data: {
            sheetSyncStatus: 'FAILED',
            sheetLastSyncError: error.message || 'Unknown sync error',
            sheetSyncAttempts: { increment: 1 },
          },
        });
      } catch (_) {}
    }
  }, 10);
}

/**
 * Returns overall Google Sheets synchronization metrics from the database.
 */
export async function getSheetsSyncStatus() {
  const configured = isGoogleSheetsConfigured();
  const [totalTickets, syncedCount, failedCount, notConfiguredCount] = await Promise.all([
    prisma.ticket.count(),
    prisma.ticket.count({ where: { sheetSyncStatus: 'SYNCED' } }),
    prisma.ticket.count({ where: { sheetSyncStatus: 'FAILED' } }),
    prisma.ticket.count({ where: { sheetSyncStatus: 'NOT_CONFIGURED' } }),
  ]);

  return {
    isConfigured: configured,
    statusText: configured ? 'Configured & Active' : 'Not Configured (Credentials Missing)',
    totalTickets,
    syncedCount,
    failedCount,
    notConfiguredCount,
  };
}

/**
 * Retries failed sheets synchronizations in background.
 */
export async function retryFailedSheetSyncs(): Promise<{ queued: number }> {
  const failedTickets = await prisma.ticket.findMany({
    where: {
      sheetSyncStatus: 'FAILED',
      sheetSyncAttempts: { lt: 5 },
    },
    select: { id: true },
  });

  for (const t of failedTickets) {
    syncTicketToGoogleSheets(t.id);
  }

  return { queued: failedTickets.length };
}
