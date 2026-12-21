'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useRole } from '@/context/RoleContext';

export default function CustomerLoginPage() {
  const router = useRouter();
  const { setRole, setActiveCustomerId } = useRole();

  const isDevMode = process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';

  const [step, setStep] = useState<'input' | 'otp'>('input');
  const [target, setTarget] = useState(isDevMode ? 'CUS-000124' : '');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', target }),
      });
      const data = await res.json();
      if (data.success) {
        setDevOtp(data.devOtp || null);
        setStep('otp');
      } else {
        alert(data.message || 'Failed to send OTP');
      }
    } catch (err) {
      console.error(err);
      alert('Error requesting OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify', target, otp }),
      });
      const data = await res.json();
      if (data.success) {
        setRole('customer');
        if (data.customer?.id) {
          setActiveCustomerId(data.customer.id);
        }
        router.push('/customer');
      } else {
        alert(data.message || 'Invalid OTP code');
      }
    } catch (err) {
      console.error(err);
      alert('Error verifying OTP');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <div className="card-container max-w-md w-full bg-white p-8 space-y-6 shadow-md border border-border-subtle">
        {/* Header Branding */}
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

        {step === 'input' ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1 uppercase tracking-wider">
                Permanent Customer ID or Registered Email
              </label>
              <input
                type="text"
                required
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="e.g. CUS-000124 or service@abcindustries.com"
                className="w-full p-3 border border-border-subtle rounded text-sm font-medium focus:outline-none focus:border-primary-container"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Enter your permanent Customer ID (e.g. CUS-000124) or email address.
              </p>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
              {loading ? 'Sending Verification Code...' : 'Continue with OTP →'}
            </button>

            {isDevMode && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
                💡 <strong>Demo Quick Tip:</strong> Click Continue to test passwordless login for customer <strong>ABC Industries (CUS-000124)</strong>.
              </div>
            )}
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="text-center bg-blue-50 border border-blue-200 p-3 rounded text-xs text-blue-900">
              We sent a 6-digit verification code to: <br />
              <strong className="font-mono text-sm">{target}</strong>
            </div>

            {devOtp && (
              <div className="p-2.5 bg-amber-50 border border-amber-300 rounded text-center text-xs text-amber-900">
                🔑 <strong>Active Demo OTP Code:</strong> <span className="font-mono font-bold text-sm bg-white px-2 py-0.5 rounded border">{devOtp}</span>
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
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
                className="w-full text-center tracking-widest text-2xl font-mono p-2.5 border border-border-subtle rounded focus:outline-none focus:border-primary-container font-bold"
              />
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
              {loading ? 'Verifying Code...' : 'Verify OTP & Log In'}
            </button>

            <div className="flex justify-between items-center text-xs text-slate-500 pt-2">
              <button
                type="button"
                onClick={() => setStep('input')}
                className="hover:underline"
              >
                ← Change ID/Email
              </button>
              <button
                type="button"
                onClick={handleSendOtp}
                className="text-primary-container font-semibold hover:underline"
              >
                Resend OTP
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
