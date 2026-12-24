import pdfMake from 'pdfmake/build/pdfmake';
import fonts from 'pdfmake/build/vfs_fonts';
import type { Content } from 'pdfmake/interfaces';
import { closureReport, confirmationTime } from '@/lib/closure-report';
import { requireSession, requireTicketAccess } from '@/lib/auth-guard';
import { HttpError, handleApiError } from '@/lib/api-error';
import { ticketIdentifierSchema } from '@/lib/validations';

pdfMake.addVirtualFileSystem(fonts);

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession(request);
    const key = ticketIdentifierSchema.safeParse((await params).id);
    if (!key.success) throw new HttpError(400, 'Invalid ticket number.');
    const ticket = await closureReport(key.data, session);
    if (!ticket) throw new HttpError(404, 'Report not found.');
    requireTicketAccess(ticket, session);
    const confirmation = ticket.confirmations[0];
    if (ticket.status !== 'CLOSED' || confirmation?.actionType !== 'CLOSED') {
      throw new HttpError(409, 'A confirmed closure is required to download this report.');
    }
    const resolution = ticket.resolutions[0];
    const section = (label: string, value: string): Content => ({
      margin: [0, 12, 0, 0],
      stack: [
        { text: label, bold: true, color: '#8e201a', margin: [0, 0, 0, 3] },
        { text: value },
      ],
    });
    const file = await pdfMake.createPdf({
      info: { title: 'Service closure report - ' + ticket.ticketNumber, author: 'AIT World Automation' },
      pageSize: 'A4', pageMargins: [42, 42, 42, 54],
      defaultStyle: { fontSize: 10, lineHeight: 1.25, color: '#1e293b' },
      footer: (page, pages) => ({ text: ticket.ticketNumber + '     /     ' + page + ' of ' + pages,
        alignment: 'right', margin: [42, 12, 42, 0], color: '#475569', fontSize: 9 }),
      content: [
        { text: 'AIT WORLD AUTOMATION', bold: true, color: '#8e201a', characterSpacing: 1.2 },
        { text: 'Service closure report', fontSize: 22, bold: true, margin: [0, 5, 0, 12] },
        { table: { widths: [112, '*'], body: [
          ['Ticket', ticket.ticketNumber], ['Franchisee', ticket.customer.companyName],
          ['Customer', ticket.customer.name + '  /  ' + ticket.customer.customerCode],
          ['Product', ticket.productName], ['Serial number', ticket.serialNumber],
          ['Engineer', ticket.engineer?.name ?? 'Unassigned'], ['Visit date', ticket.visitDate || 'Not recorded'],
        ] }, layout: 'lightHorizontalLines' },
        section('Reported problem', ticket.problemDescription),
        section('Diagnosis', resolution?.diagnosis || 'Not recorded'),
        section('Work performed', resolution?.workPerformed || 'Not recorded'),
        ...(resolution?.partsUsed ? [section('Parts used', resolution.partsUsed)] : []),
        section('Closure confirmed', [
          'Closed by: ' + confirmation.closedBy,
          'Verification: ' + confirmation.verificationMethod,
          'Confirmation ID: ' + confirmation.confirmationCode,
          'Confirmed on: ' + confirmationTime(confirmation.confirmedAt),
        ].join('\n')),
      ],
    }).getBuffer();
    const number = ticket.ticketNumber.replace(/[^a-z0-9_-]/gi, '_');
    return new Response(new Uint8Array(file), { headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="AIT-Closure-' + number + '.pdf"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    } });
  } catch (error) {
    return handleApiError(error, 'Closure PDF');
  }
}
