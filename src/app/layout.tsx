import type { Metadata } from 'next';
import '@fontsource-variable/inter/wght.css';
import './globals.css';
import { getSession } from '@/lib/auth-session';
import Header from '@/components/Header';

export const metadata: Metadata = {
  title: 'AIT WORLD AUTOMATION - Customer Service Portal',
  description: 'Customer service portal for AIT WORLD AUTOMATION.',
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  return (
    <html lang="en">
      <body className="bg-background text-on-surface antialiased flex flex-col min-h-screen">
          {session && <Header role={session.role} />}
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {children}
          </main>
          <footer className="bg-white border-t border-border-subtle py-4 mt-12 text-center text-xs text-text-secondary">
            <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row justify-between items-center gap-2">
              <div>
                © {new Date().getFullYear()} <strong>AIT WORLD AUTOMATION</strong>. All rights reserved.
              </div>
              <div className="flex gap-4">
                <a href="https://aitworld.co.in/" target="_blank" rel="noreferrer" className="hover:underline">
                  Company Website
                </a>
                <span>•</span>
                <span>Customer Service Portal</span>
              </div>
            </div>
          </footer>
      </body>
    </html>
  );
}
