import { requirePageSession } from '@/lib/auth-guard';
import CustomerForm from './CustomerForm';

export default async function CreateCustomerPage({ searchParams }: {
  searchParams: Promise<{ from?: string }>;
}) {
  await requirePageSession('company');
  const fromTicket = (await searchParams).from === 'ticket';
  return <CustomerForm cancelHref={fromTicket ? '/company/tickets/create' : '/company/customers'} />;
}
