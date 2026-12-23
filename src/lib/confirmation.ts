type Entry = { id: string; confirmedAt: Date };

export function supersededClosure(record: {
  id: string; actionType: string;
  ticket: { status: string; confirmations: Entry[] };
}) {
  if (record.actionType !== 'CLOSED') return false;
  const [latest, prior] = record.ticket.confirmations;
  return record.ticket.status !== 'CLOSED' || latest?.id !== record.id ||
    Boolean(prior && prior.confirmedAt.getTime() === latest.confirmedAt.getTime());
}
