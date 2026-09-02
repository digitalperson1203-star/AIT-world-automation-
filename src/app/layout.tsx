import type { Metadata } from 'next';
import './globals.css';
import { RoleProvider } from '@/context/RoleContext';
import Header from '@/components/Header';

export const metadata: Metadata = {
  title: 'AIT Service Portal - Customer Service & Support',
  description: 'Operational customer service ticket portal for AIT World / AIT Smart Automation.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-background text-on-surface antialiased flex flex-col min-h-screen">
        <RoleProvider>
          <Header />
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {children}
          </main>
          <footer className="bg-white border-t border-border-subtle py-4 mt-12 text-center text-xs text-text-secondary">
            <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row justify-between items-center gap-2">
              <div>
                © {new Date().getFullYear()} <strong>AIT World / AIT Smart Automation</strong>. All rights reserved.
              </div>
              <div className="flex gap-4">
                <a href="https://aitworld.co.in/" target="_blank" rel="noreferrer" className="hover:underline">
                  Company Website
                </a>
                <span>•</span>
                <span>Customer Support Portal</span>
              </div>
            </div>
          </footer>
        </RoleProvider>
      </body>
    </html>
  );
}
