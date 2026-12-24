'use client';

import Image from 'next/image';
import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { SessionData } from '@/lib/auth-session';
import AppIcon from '@/components/AppIcon';

export default function Header({ role, admin }: { role: SessionData['role']; admin: boolean }) {
  const pathname = usePathname();
  const isLogin = pathname === '/login' || pathname.endsWith('/login');

  if (isLogin) return null;

  return (
    <header className="bg-white border-b border-border-subtle sm:sticky top-0 z-40 print:hidden">
      {/* Main Corporate Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap justify-between items-center min-h-16 gap-y-2 py-2 xl:flex-nowrap">
          {/* Brand Logo & Title */}
          <div className="flex items-center gap-3">
            <Link href={role === 'company' ? '/company' : role === 'engineer' ? '/engineer' : '/customer'} className="flex items-center gap-2 sm:gap-3 group">
              <Image unoptimized width={537} height={465}
                src="/logo.png"
                alt="AIT WORLD AUTOMATION Logo"
                className="h-8 sm:h-10 w-auto object-contain transition-transform group-hover:scale-105"
              />
              <div>
                <div className="font-extrabold text-text-primary text-sm sm:text-base leading-tight tracking-tight uppercase">
                  AIT WORLD AUTOMATION
                </div>
                <div className="text-xs text-text-secondary font-medium">
                  Customer Service Portal
                </div>
              </div>
            </Link>
          </div>

          {/* Navigation Links based on Role */}
          <nav aria-label="Main" className="order-last flex w-full items-center gap-4 overflow-x-auto whitespace-nowrap empty:hidden max-sm:justify-between max-sm:gap-3 max-sm:[&>a]:text-xs max-xl:[&>a]:py-2 xl:order-none xl:w-auto xl:gap-6">
            {role === 'company' && (
              <>
                <Link
                  href="/company"
                  className={`text-sm font-medium transition-colors py-1 ${
                    pathname === '/company' ? 'text-primary-container border-b-2 border-primary-container font-semibold' : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Dashboard
                </Link>
                <Link
                  href="/company/tickets"
                  className={`text-sm font-medium transition-colors py-1 ${
                    pathname.startsWith('/company/tickets') ? 'text-primary-container border-b-2 border-primary-container font-semibold' : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Tickets
                </Link>
                <Link
                  href="/company/customers"
                  className={`text-sm font-medium transition-colors py-1 ${
                    pathname.startsWith('/company/customers') ? 'text-primary-container border-b-2 border-primary-container font-semibold' : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Customers
                </Link>
                <Link
                  href="/company/engineers"
                  className={`text-sm font-medium transition-colors py-1 ${
                    pathname.startsWith('/company/engineers') ? 'text-primary-container border-b-2 border-primary-container font-semibold' : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Engineers
                </Link>
                {admin && <Link href="/company/downloads"
                  className={pathname === '/company/downloads'
                    ? 'text-sm py-1 font-semibold border-b-2 border-primary-container text-primary-container'
                    : 'text-sm py-1 font-medium text-text-secondary hover:text-primary'}>
                  Downloads
                </Link>}
                {admin && <Link href="/company/email-templates" className={pathname === '/company/email-templates'
                  ? 'text-sm py-1 font-semibold border-b-2 border-primary-container text-primary-container'
                  : 'text-sm py-1 font-medium text-text-secondary hover:text-primary'}>Email Templates</Link>}
              </>
            )}

            {role === 'engineer' && (
              <>
                <Link
                  href="/engineer"
                  className={`text-sm font-medium transition-colors py-1 ${
                    pathname === '/engineer' ? 'text-primary-container border-b-2 border-primary-container font-semibold' : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  My Assigned Tickets
                </Link>
              </>
            )}

            {role === 'customer' && (
              <>
                <Link
                  href="/customer"
                  className={`text-sm font-medium transition-colors py-1 ${
                    pathname === '/customer' ? 'text-primary-container border-b-2 border-primary-container font-semibold' : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  My Service Tickets
                </Link>
              </>
            )}
          </nav>

          <div className="flex items-center gap-1 sm:gap-3">
            {/* Sign Out button */}
            <button
              onClick={async () => {
                try {
                  const res = await fetch('/api/auth/logout', { method: 'POST' });
                  if (!res.ok) throw new Error();
                  window.location.replace('/login');
                } catch {
                  alert('Could not sign out. Please retry.');
                }
              }}
              className="text-xs font-semibold text-slate-500 hover:text-red-700 p-2 rounded hover:bg-slate-100 flex items-center gap-1 transition-colors border border-slate-200"
              aria-label="Sign Out" title="Sign Out"
            >
              <AppIcon name="logout" className="text-base" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
