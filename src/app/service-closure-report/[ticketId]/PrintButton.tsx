'use client';

import React from 'react';

export default function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="btn-primary text-xs"
    >
      <span className="material-symbols-outlined text-sm">print</span>
      Print / Save as PDF
    </button>
  );
}
