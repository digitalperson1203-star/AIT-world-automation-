'use client';

import { useState } from 'react';

export default function ResetAccess({ id, name }: { id: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  return <details className="text-sm">
    <summary className="cursor-pointer font-semibold text-primary-container">Reset access key</summary>
    <form className="mt-3 space-y-3" onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      const form = event.currentTarget;
      const values = new FormData(form);
      if (values.get('password') !== values.get('confirm')) return setMessage('The new keys do not match.');
      setBusy(true);
      setMessage('');
      try {
        const res = await fetch('/api/engineers/reset', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ engineerId: id, adminPassword: values.get('adminPassword'),
            password: values.get('password'), identityConfirmed: values.has('verified') }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          form.reset();
          setMessage('Access key changed. Previous sessions have been revoked.');
        } else setMessage(data.message || 'Could not reset access.');
      } catch {
        setMessage('Could not confirm the change. Verify access before retrying.');
      } finally {
        setBusy(false);
      }
    }}>
      <label className="block"><input type="checkbox" name="verified" required /> I verified {name} through a trusted contact.</label>
      <label className="block">Administrator password
        <input className="block w-full rounded border p-2" required type="password" name="adminPassword" autoComplete="current-password" />
      </label>
      <label className="block">New engineer key (12 or more characters)
        <input className="block w-full rounded border p-2" required type="password" minLength={12} maxLength={128} name="password" autoComplete="new-password" />
      </label>
      <label className="block">Confirm new key
        <input className="block w-full rounded border p-2" required type="password" name="confirm" autoComplete="new-password" />
      </label>
      <button disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Reset key and sign out engineer'}</button>
      <p role="status">{message}</p>
    </form>
  </details>;
}
