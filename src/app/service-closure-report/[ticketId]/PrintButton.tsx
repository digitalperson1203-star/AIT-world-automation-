'use client';

import React from 'react';
import AppIcon from '@/components/AppIcon';

export default function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="btn-secondary text-xs"
    >
      <AppIcon name="print" className="text-sm" />
      Print
    </button>
  );
}
