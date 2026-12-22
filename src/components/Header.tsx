'use client';

import Image from 'next/image';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useRole } from '@/context/RoleContext';
import AppIcon from '@/components/AppIcon';

export default function Header() {
  const { role, setRole } = useRole();
  const pathname = usePathname();
  const router = useRouter();

  const [sheetsStatus, setSheetsStatus] = useState<string>('Not Connected');
  const [isSynced, setIsSynced] = useState<boolean>(false);

  const showCompanyStatus = role === 'company' && pathname.startsWith('/company');
  useEffect(() => {
    async function checkSheets() {
      try {
        const res = await fetch('/api/sheets-sync');
        const data = await res.json();
        if (data.success && data.isSynced) {
          setSheetsStatus(data.statusText);
          setIsSynced(true);
        } else {
          setSheetsStatus(data.statusText || 'Not Connected');
          setIsSynced(false);
        }
      } catch (err) {
        setSheetsStatus('Not Connected');
        setIsSynced(false);
      }
    }
    if (showCompanyStatus) {
      checkSheets();
    }
  }, [showCompanyStatus]);

  const handleRoleChange = (newRole: 'company' | 'engineer' | 'customer') => {
    setRole(newRole);
    if (newRole === 'company') router.push('/company');
    else if (newRole === 'engineer') router.push('/engineer');
    else if (newRole === 'customer') router.push('/customer');
  };

  const isDevMode = process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';

  return (
    <header className="bg-white border-b border-border-subtle sticky top-0 z-40">
      {/* Role Switcher Banner (Development / Demo Mode Only) */}
      {isDevMode && (
        <div className="bg-slate-900 text-slate-200 text-xs py-1 px-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white uppercase tracking-wider">AIT Demo Role Switcher:</span>
            <span className="text-slate-400 hidden sm:inline">(Dev mode active)</span>
          </div>
          <div className="flex items-center gap-1 bg-slate-800 p-0.5 rounded border border-slate-700">
            <button
              onClick={() => handleRoleChange('company')}
              className={`px-2 py-0.5 rounded font-medium transition-all ${
                role === 'company' ? 'bg-primary-container text-white shadow-sm' : 'text-slate-300 hover:text-white'
              }`}
            >
              🏢 Company / Admin
            </button>
            <button
              onClick={() => handleRoleChange('engineer')}
              className={`px-2 py-0.5 rounded font-medium transition-all ${
                role === 'engineer' ? 'bg-primary-container text-white shadow-sm' : 'text-slate-300 hover:text-white'
              }`}
            >
              🔧 Engineer (Raj Kumar)
            </button>
            <button
              onClick={() => handleRoleChange('customer')}
              className={`px-2 py-0.5 rounded font-medium transition-all ${
                role === 'customer' ? 'bg-primary-container text-white shadow-sm' : 'text-slate-300 hover:text-white'
              }`}
            >
              👤 Customer (CUS-000124)
            </button>
          </div>
        </div>
      )}

      {/* Main Corporate Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap justify-between items-center min-h-16 gap-y-2 py-2 xl:flex-nowrap">
          {/* Brand Logo & Title */}
          <div className="flex items-center gap-3">
            <Link href={role === 'company' ? '/company' : role === 'engineer' ? '/engineer' : '/customer'} className="flex items-center gap-3 group">
              <Image unoptimized width={537} height={465}
                src="/logo.png"
                alt="AIT WORLD AUTOMATION Logo"
                className="h-10 w-auto object-contain transition-transform group-hover:scale-105"
              />
              <div>
                <div className="font-extrabold text-text-primary text-sm sm:text-base leading-tight tracking-tight uppercase">
                  AIT WORLD AUTOMATION
                </div>
                <div className="text-xs text-text-secondary font-medium">
                  customer service portal
                </div>
              </div>
            </Link>
          </div>

          {/* Navigation Links based on Role */}
          <nav aria-label="Main" className="order-last flex w-full items-center gap-4 overflow-x-auto whitespace-nowrap empty:hidden max-sm:justify-between max-sm:gap-2 max-sm:[&>a]:text-xs max-xl:[&>a]:py-2 xl:order-none xl:w-auto xl:gap-6">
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

          {/* Action CTA / Sync Badge & Logout */}
          <div className="flex items-center gap-1 sm:gap-3">
            {role === 'company' && (
              <div className="flex items-center gap-2">
                <span className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium ${
                  isSynced ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${isSynced ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`}></span>
                  Google Sheets: {sheetsStatus}
                </span>
                <Link href="/company/tickets/create" aria-label="Create Ticket" className="btn-primary max-sm:px-3">
                  <AppIcon name="add" className="text-sm" />
                  <span className="hidden sm:inline">Create Ticket</span>
                </Link>
              </div>
            )}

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
              title="Sign Out"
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
