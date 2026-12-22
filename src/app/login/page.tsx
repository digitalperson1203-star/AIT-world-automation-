'use client';

import AppIcon from '@/components/AppIcon';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useRole } from '@/context/RoleContext';

type LoginTab = 'customer' | 'engineer' | 'company';

export default function UnifiedLoginPage() {
  const router = useRouter();
  const { setRole, setActiveCustomerId } = useRole();

  const [activeTab, setActiveTab] = useState<LoginTab>('customer');

  // Customer State
  const [customerStep, setCustomerStep] = useState<'input' | 'otp'>('input');
  const [customerTarget, setCustomerTarget] = useState('');
  const [customerOtp, setCustomerOtp] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);

  // Engineer State
  const [engineerIdentifier, setEngineerIdentifier] = useState('');
  const [engineerPin, setEngineerPin] = useState('');

  // Company State
  const [companyPassword, setCompanyPassword] = useState('');

  // General State
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isDevMode = process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';

  // 1. Customer OTP Request
  const handleCustomerSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerTarget.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', target: customerTarget }),
      });
      const data = await res.json();
      if (data.success) {
        setDevOtp(data.devOtp || null);
        setCustomerStep('otp');
      } else {
        setErrorMsg(data.message || 'Failed to send verification code.');
      }
    } catch (err: any) {
      setErrorMsg('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // 2. Customer OTP Verify
  const handleCustomerVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerOtp.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify', target: customerTarget, otp: customerOtp }),
      });
      const data = await res.json();
      if (data.success) {
        setRole('customer');
        if (data.customer?.id) {
          setActiveCustomerId(data.customer.id);
        }
        router.push('/customer');
        router.refresh();
      } else {
        setErrorMsg(data.message || 'Invalid verification code.');
      }
    } catch (err: any) {
      setErrorMsg('Error verifying code.');
    } finally {
      setLoading(false);
    }
  };

  // 3. Engineer Login
  const handleEngineerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!engineerIdentifier.trim() || !engineerPin.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'engineer',
          identifier: engineerIdentifier,
          password: engineerPin,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setRole('engineer');
        router.push('/engineer');
        router.refresh();
      } else {
        setErrorMsg(data.message || 'Engineer authentication failed.');
      }
    } catch (err) {
      setErrorMsg('Network error. Please check connection.');
    } finally {
      setLoading(false);
    }
  };

  // 4. Company Admin Login
  const handleCompanyLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyPassword.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'company',
          password: companyPassword,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setRole('company');
        router.push('/company');
        router.refresh();
      } else {
        setErrorMsg(data.message || 'Invalid administrator passkey.');
      }
    } catch (err) {
      setErrorMsg('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4">
      <div className="card-container max-w-md w-full bg-white p-8 space-y-6 shadow-md border border-border-subtle">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <img
            src="/logo.png"
            alt="AIT WORLD AUTOMATION Logo"
            className="h-16 w-auto mx-auto object-contain drop-shadow-sm"
          />
          <h1 className="text-xl font-extrabold text-text-primary tracking-tight uppercase">
            AIT WORLD AUTOMATION
          </h1>
          <p className="text-xs text-text-secondary font-medium">customer service portal</p>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-md border border-slate-200 text-xs font-semibold text-center">
          <button
            type="button"
            onClick={() => {
              setActiveTab('customer');
              setErrorMsg(null);
            }}
            className={`py-2 rounded transition-all ${
              activeTab === 'customer' ? 'bg-white text-primary-container shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Customer
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('engineer');
              setErrorMsg(null);
            }}
            className={`py-2 rounded transition-all ${
              activeTab === 'engineer' ? 'bg-white text-primary-container shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Engineer
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('company');
              setErrorMsg(null);
            }}
            className={`py-2 rounded transition-all ${
              activeTab === 'company' ? 'bg-white text-primary-container shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Admin
          </button>
        </div>

        {/* Error Notification */}
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-800 flex items-center gap-2">
            <AppIcon name="error" className="text-sm text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 1. CUSTOMER TAB */}
        {activeTab === 'customer' && (
          <div>
            {customerStep === 'input' ? (
              <form onSubmit={handleCustomerSendOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1 uppercase tracking-wider">
                    Customer ID or Registered Email
                  </label>
                  <input
                    type="text"
                    required
                    value={customerTarget}
                    onChange={(e) => setCustomerTarget(e.target.value)}
                    placeholder="e.g. CUS-000124 or service@company.com"
                    className="w-full p-3 border border-border-subtle rounded text-sm font-medium focus:outline-none focus:border-primary-container"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Enter your permanent Customer ID to receive an OTP verification code.
                  </p>
                </div>

                <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
                  {loading ? 'Sending Verification Code...' : 'Continue with OTP →'}
                </button>

                {isDevMode && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
                    💡 <strong>Demo Quick Tip:</strong> Enter <span className="font-mono font-bold">CUS-000124</span> for ABC Industries.
                  </div>
                )}
              </form>
            ) : (
              <form onSubmit={handleCustomerVerifyOtp} className="space-y-4">
                <div className="text-center bg-blue-50 border border-blue-200 p-3 rounded text-xs text-blue-900">
                  Verification code sent to: <br />
                  <strong className="font-mono text-sm">{customerTarget}</strong>
                </div>

                {devOtp && (
                  <div className="p-2.5 bg-amber-50 border border-amber-300 rounded text-center text-xs text-amber-900">
                    🔑 <strong>Active Demo OTP:</strong> <span className="font-mono font-bold text-sm bg-white px-2 py-0.5 rounded border">{devOtp}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1 uppercase tracking-wider text-center">
                    Enter 6-Digit OTP Code
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={customerOtp}
                    onChange={(e) => setCustomerOtp(e.target.value)}
                    placeholder="••••••"
                    className="w-full text-center tracking-widest text-2xl font-mono p-2.5 border border-border-subtle rounded focus:outline-none focus:border-primary-container font-bold"
                  />
                </div>

                <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
                  {loading ? 'Verifying Code...' : 'Verify & Access Service Portal'}
                </button>

                <div className="flex justify-between items-center text-xs text-slate-500 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerStep('input');
                      setErrorMsg(null);
                    }}
                    className="hover:underline"
                  >
                    ← Change ID/Email
                  </button>
                  <button
                    type="button"
                    onClick={handleCustomerSendOtp}
                    className="text-primary-container font-semibold hover:underline"
                  >
                    Resend Code
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* 2. ENGINEER TAB */}
        {activeTab === 'engineer' && (
          <form onSubmit={handleEngineerLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1 uppercase tracking-wider">
                Engineer Email or Mobile
              </label>
              <input
                type="text"
                required
                value={engineerIdentifier}
                onChange={(e) => setEngineerIdentifier(e.target.value)}
                placeholder="raj.kumar@aitworld.co.in"
                className="w-full p-3 border border-border-subtle rounded text-sm font-medium focus:outline-none focus:border-primary-container"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1 uppercase tracking-wider">
                Engineer Access Key / PIN
              </label>
              <input
                type="password"
                required
                value={engineerPin}
                onChange={(e) => setEngineerPin(e.target.value)}
                placeholder="••••••"
                className="w-full p-3 border border-border-subtle rounded text-sm font-medium focus:outline-none focus:border-primary-container"
              />
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
              {loading ? 'Signing In...' : 'Log In to Engineer Portal →'}
            </button>

            {isDevMode && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
                💡 <strong>Demo Quick Tip:</strong> Engineer <span className="font-mono font-bold">raj.kumar@aitworld.co.in</span> | PIN: <span className="font-mono font-bold">749201</span>
              </div>
            )}
          </form>
        )}

        {/* 3. COMPANY ADMIN TAB */}
        {activeTab === 'company' && (
          <form onSubmit={handleCompanyLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1 uppercase tracking-wider">
                Company Administrator Passkey
              </label>
              <input
                type="password"
                required
                value={companyPassword}
                onChange={(e) => setCompanyPassword(e.target.value)}
                placeholder="Enter administrator password..."
                className="w-full p-3 border border-border-subtle rounded text-sm font-medium focus:outline-none focus:border-primary-container"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Restricted to authorized AIT management personnel only.
              </p>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
              {loading ? 'Authenticating...' : 'Access Administration Portal →'}
            </button>

            {isDevMode && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
                💡 <strong>Demo Quick Tip:</strong> Enter the <span className="font-mono font-bold">COMPANY_ADMIN_PASSWORD</span> configured in your local <span className="font-mono">.env</span>.
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
