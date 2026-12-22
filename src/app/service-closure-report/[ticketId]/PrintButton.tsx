'use client';

import React from 'react';
import AppIcon from '@/components/AppIcon';

export default function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="btn-primary text-xs"
    >
      <AppIcon name="print" className="text-sm" />
      Print / Save as PDF
    </button>
  );
}
