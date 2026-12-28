import React from 'react';

const STYLES = {
  PASS: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  FAIL: 'bg-red-50 text-red-700 border-red-200',
  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  CRITICAL: 'bg-red-100 text-red-800 border-red-300',
  HIGH: 'bg-orange-50 text-orange-700 border-orange-200',
  WARNING: 'bg-amber-50 text-amber-700 border-amber-200',
  INCOMPLETE: 'bg-amber-50 text-amber-700 border-amber-200',
  MISSING: 'bg-amber-50 text-amber-700 border-amber-200',
  MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
  PENDING_APPROVAL: 'bg-blue-50 text-blue-700 border-blue-200',
  DRAFT: 'bg-slate-100 text-slate-600 border-slate-200',
  LOW: 'bg-sky-50 text-sky-700 border-sky-200',
  NONE: 'bg-slate-50 text-slate-500 border-slate-200',
  LIVE_GEMINI: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  DEMO_MODE: 'bg-amber-50 text-amber-800 border-amber-300',
};

const LABELS = {
  PENDING_APPROVAL: 'Pending Approval',
  LIVE_GEMINI: 'Live Gemini API',
  DEMO_MODE: 'Demo Mode (Simulated AI)',
};

export default function StatusBadge({ value, size = 'sm' }) {
  const key = String(value || 'NONE').toUpperCase();
  const cls = STYLES[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  const text = LABELS[key] || value || '—';
  const sz = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs';

  return (
    <span className={`inline-flex items-center font-semibold rounded-full border whitespace-nowrap ${sz} ${cls}`}>
      {text}
    </span>
  );
}
