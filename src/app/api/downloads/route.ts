import { z } from 'zod';
import { requireSession, requireRole, verifyRequestOrigin } from '@/lib/auth-guard';
import { handleApiError, HttpError } from '@/lib/api-error';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { recordAuditLog } from '@/lib/audit-service';
import { getClientIp } from '@/lib/security-audit';
import { prisma } from '@/lib/prisma';
import { reports, priorities, maxRows } from '@/lib/report-fields';
import { workbook } from '@/lib/report-workbook';
import { ticketSearch } from '@/lib/ticket-search';
import { ticketStatusSchema } from '@/lib/validations';

const input = z.object({
  report: z.enum(['Tickets', 'Customers', 'Engineers']),
  columns: z.array(z.string().max(40)).min(1).max(25),
  preview: z.boolean().default(false),
  from: z.iso.date().optional(), to: z.iso.date().optional(),
  franchisee: z.string().min(1).max(100).optional(),
  query: z.string().trim().max(100).default(''),
  engineer: z.string().min(1).max(100).optional(),
  status: ticketStatusSchema.optional(), priority: z.enum(priorities).optional(),
}).strict();

const date = (d?: Date) => d ? new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 19).replace('T', ' ') : '';
const franchisee = { select: { name: true, city: true } };
const customer = { customerCode: true, companyName: true, franchiseeCode: true, franchisee,
  name: true, mobile: true, email: true } as const;
function customerFields(c: { customerCode: string; companyName: string; franchiseeCode: string | null;
  franchisee: { name: string | null; city: string } | null; name: string; mobile: string; email: string }) {
  return { 'Customer ID': c.customerCode, Franchisee: c.franchisee?.name || c.companyName,
    'Franchisee code': c.franchiseeCode ?? '', City: c.franchisee?.city ?? '',
    'Contact person': c.name, Mobile: c.mobile, Email: c.email };
}

export async function POST(request: Request) {
  try {
    verifyRequestOrigin(request);
    const session = await requireSession(request);
    requireRole('company', session);
    if (session.id !== 'admin') throw new HttpError(403, 'Administrator access required.');
    const parsed = input.safeParse(await parseJsonWithLimit(request, 8192));
    if (!parsed.success) throw new HttpError(400, 'Check filters and select at least one column.');
    const { report, columns, preview, from, to, query, franchisee: code, engineer, status, priority } = parsed.data;
    const allowed: readonly string[] = reports[report];
    if (new Set(columns).size !== columns.length || columns.some(c => !allowed.includes(c)) ||
        (report !== 'Tickets' && (engineer || status || priority))) throw new HttpError(400, 'Invalid report selection.');
    if (from && to && from > to) throw new HttpError(400, 'End date must be on or after the start date.');
    const createdAt = {
      gte: from ? new Date(from + 'T00:00:00+05:30') : undefined,
      lte: to ? new Date(to + 'T23:59:59.999+05:30') : undefined,
    };
    const match = { contains: query, mode: 'insensitive' as const };
    const options = { take: maxRows + 1, orderBy: [{ createdAt: 'desc' as const }, { id: 'asc' as const }] };
    const count = (total: number) => Response.json({ total }, { headers: { 'Cache-Control': 'private, no-store' } });
    let rows: Record<string, string>[];
    if (report === 'Tickets') {
      const where = { createdAt, status, priority, customer: code ? { franchiseeCode: code } : undefined,
        engineerId: engineer === 'unassigned' ? null : engineer, OR: query ? ticketSearch(query) : undefined };
      if (preview) return count(await prisma.ticket.count({ where }));
      const tickets = await prisma.ticket.findMany({ ...options, where, select: {
        ticketNumber: true, createdAt: true, updatedAt: true, customer: { select: customer },
        productName: true, serialNumber: true, engineer: { select: { name: true } }, priority: true,
        status: true, visitDate: true, problemDescription: true,
        resolutions: { orderBy: { submittedAt: 'desc' }, take: 1, select: { diagnosis: true, workPerformed: true } },
        confirmations: { where: { actionType: 'CLOSED', tokenRevokedAt: null }, orderBy: { confirmedAt: 'desc' },
          take: 1, select: { confirmedAt: true } },
      } });
      rows = tickets.map(t => ({ ...customerFields(t.customer), 'Ticket ID': t.ticketNumber,
        'Created (IST)': date(t.createdAt), 'Updated (IST)': date(t.updatedAt), Product: t.productName,
        'Serial number': t.serialNumber, Engineer: t.engineer?.name ?? 'Unassigned', Priority: t.priority,
        Status: t.status.replaceAll('_', ' '), 'Visit date': t.visitDate ?? '', Problem: t.problemDescription,
        Diagnosis: t.resolutions[0]?.diagnosis ?? '', 'Work performed': t.resolutions[0]?.workPerformed ?? '',
        'Closed (IST)': t.status === 'CLOSED' ? date(t.confirmations[0]?.confirmedAt) : '' }));
    } else if (report === 'Customers') {
      const where = { createdAt, franchiseeCode: code, OR: query ? [{ name: match }, { companyName: match },
        { customerCode: match }, { mobile: match }, { email: match }] : undefined };
      if (preview) return count(await prisma.customer.count({ where }));
      rows = (await prisma.customer.findMany({ ...options, where, select: { ...customer, createdAt: true, address: true } }))
        .map(c => ({ ...customerFields(c), Address: c.address, 'Created (IST)': date(c.createdAt) }));
    } else {
      const where = { createdAt, franchiseeCode: code, OR: query ? [{ name: match }, { specialization: match },
        { mobile: match }, { email: match }] : undefined };
      if (preview) return count(await prisma.engineer.count({ where }));
      rows = (await prisma.engineer.findMany({ ...options, where, select: { name: true, specialization: true,
        franchiseeCode: true, franchisee, createdAt: true, mobile: true, email: true } }))
        .map(e => ({ Engineer: e.name, Specialization: e.specialization, Franchisee: e.franchisee?.name ?? '',
          'Franchisee code': e.franchiseeCode ?? '', City: e.franchisee?.city ?? '', 'Created (IST)': date(e.createdAt),
          Mobile: e.mobile, Email: e.email }));
    }
    if (!rows.length) throw new HttpError(404, 'No matching records. Try different filters.');
    if (rows.length > maxRows) throw new HttpError(400, 'Narrow the filters to 5,000 records or fewer.');
    const file = await workbook(report, columns, rows);
    if (file.length > 4000000) throw new HttpError(413, 'File too large. Select fewer columns or a shorter date range.');
    await recordAuditLog({ action: 'REPORT_EXPORTED', actor: session.id, resource: report,
      details: JSON.stringify({ columns, rows: rows.length }), ip: getClientIp(request) });
    return new Response(new Uint8Array(file), { headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="AIT-' + report + '-' + date(new Date()).slice(0, 10) + '.xlsx"',
      'Cache-Control': 'private, no-store',
    } });
  } catch (error) {
    return handleApiError(error, 'Admin download');
  }
}
