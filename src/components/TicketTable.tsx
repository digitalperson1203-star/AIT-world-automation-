import Link from 'next/link';

type Ticket = {
  id: string;
  ticketNumber: string;
  customer: { companyName: string; customerCode: string };
  productName: string;
  serialNumber?: string;
  engineer: { name: string } | null;
  status: string;
  createdAt: Date;
};

const states: Record<string, [string, string]> = {
  NEW: ['New', 'bg-blue-600'],
  ASSIGNED: ['Assigned', 'bg-slate-500'],
  IN_PROGRESS: ['In progress', 'bg-blue-600'],
  AWAITING_CUSTOMER: ['Awaiting customer', 'bg-amber-500'],
  CLOSED: ['Closed', 'bg-emerald-600'],
  REOPENED: ['Reopened', 'bg-red-700'],
};

export default function TicketTable({ tickets, empty }: { tickets: Ticket[]; empty: string }) {
  if (!tickets.length) return <p className="p-8 text-center text-sm text-text-secondary">{empty}</p>;
  return (
    <table className="record-table ticket-table w-full text-left text-sm">
      <thead className="bg-slate-50 text-xs text-text-secondary">
        <tr>{['Ticket', 'Franchisee', 'Product', 'Engineer', 'Status', 'Created'].map(label =>
          <th scope="col" key={label} className="px-4 py-3 font-semibold">{label}</th>)}</tr>
      </thead>
      <tbody>
        {tickets.map(ticket => {
          const [label, dot] = states[ticket.status] ?? [ticket.status, 'bg-slate-400'];
          return (
            <tr key={ticket.id} className="border-t border-border-subtle hover:bg-slate-50">
              <td className="font-mono font-semibold text-primary-container">
                <Link className="inline-block py-2 hover:underline" href={'/company/tickets/' + ticket.id}>
                  {ticket.ticketNumber}
                </Link>
              </td>
              <td className="font-semibold">{ticket.customer.companyName}
                <div className="text-xs text-text-secondary font-normal">{ticket.customer.customerCode}</div>
              </td>
              <td>{ticket.productName}
                {ticket.serialNumber && ticket.serialNumber !== 'N/A' &&
                  <div className="text-xs text-text-secondary">{ticket.serialNumber}</div>}
              </td>
              <td><span className="lg:hidden text-text-secondary">Engineer · </span>{ticket.engineer?.name || 'Unassigned'}</td>
              <td><span className="inline-flex items-center gap-2 text-xs font-medium">
                <span aria-hidden className={'size-2 shrink-0 rounded-full ' + dot} />{label}
              </span></td>
              <td className="text-xs text-text-secondary">{ticket.createdAt.toLocaleDateString('en-IN', {
                day: 'numeric', month: 'short', year: 'numeric',
              })}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
