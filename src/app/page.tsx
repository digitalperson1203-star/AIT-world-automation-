'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useRole } from '@/context/RoleContext';

export default function HomePage() {
  const { role } = useRole();
  const router = useRouter();

  useEffect(() => {
    if (role === 'company') router.push('/company');
    else if (role === 'engineer') router.push('/engineer');
    else if (role === 'customer') router.push('/customer');
  }, [role, router]);

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="text-center">
        <div className="w-12 h-12 border-4 border-primary-container border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
        <p className="text-sm font-medium text-text-secondary">Loading AIT Service Portal...</p>
      </div>
    </div>
  );
}
