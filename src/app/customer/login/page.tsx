'use client';

import { loginDestination } from '@/lib/login-destination';

import Image from 'next/image';
import React, { useState } from 'react';

export default function CustomerLoginPage() {

  const isDevMode = process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';

  const [step, setStep] = useState<'input' | 'otp'>('input');
  const [target, setTarget] = useState('');
  const [otp, setOtp] = useState('');
  const [testOnly, setTestOnly] = useState(false);
  const [loading, setLoading] = useState(false);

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
        setTestOnly(data.testOnly === true);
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
        window.location.replace(loginDestination('customer', window.location.search));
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
    <div className="min-h-[70vh] flex items-center justify-center sm:p-4">
      <div className="card-container max-w-md w-full bg-white p-4 sm:p-8 space-y-6 border border-border-subtle">
        {/* Header Branding */}
        <div className="text-center space-y-2">
          <Image unoptimized width={537} height={465}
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
              <label htmlFor="field-1" className="block text-xs font-semibold text-text-secondary mb-1 uppercase tracking-wider">
                Permanent Customer ID or Registered Email
              </label>
              <input id="field-1"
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
                Use the customer record linked to your registered Resend test inbox.
              </div>
            )}
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="text-center bg-blue-50 border border-blue-200 p-3 rounded text-xs text-blue-900">
              {testOnly ? 'Test mode: only the registered Resend inbox can receive a code. Ask your admin to check the email linked to this account.' : 'If this account is eligible, check its registered email and spam folder for a code.'} <br />
              <strong className="font-mono text-sm">{target}</strong>
            </div>


            <div>
              <label htmlFor="field-2" className="block text-xs font-semibold text-text-secondary mb-1 uppercase tracking-wider text-center">
                Enter 6-Digit OTP Code
              </label>
              <input id="field-2"
                type="text"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="••••••"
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
