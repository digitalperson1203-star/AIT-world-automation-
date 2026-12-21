import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth-session';

export const revalidate = 0;

export default async function HomePage() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = sessionCookie ? await verifySession(sessionCookie) : null;

  if (session) {
    if (session.role === 'company') redirect('/company');
    if (session.role === 'engineer') redirect('/engineer');
    if (session.role === 'customer') redirect('/customer');
  }

  redirect('/login');
}
