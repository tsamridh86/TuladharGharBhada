import React from 'react';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Sparkles,
  FilePlus2,
  Archive,
  Ban,
} from 'lucide-react';

const CONFIG = {
  Paid: {
    bg: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    icon: CheckCircle2,
  },
  Partial: {
    bg: 'bg-amber-50 border-amber-200 text-amber-800',
    icon: Clock,
  },
  Pending: {
    bg: 'bg-rose-50 border-rose-200 text-rose-800',
    icon: AlertCircle,
  },
  Advance: {
    bg: 'bg-blue-50 border-blue-200 text-blue-800',
    icon: Sparkles,
  },
  'No Bill': {
    bg: 'bg-slate-100 border-slate-200 text-slate-700',
    icon: FilePlus2,
  },
  Active: {
    bg: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    icon: CheckCircle2,
  },
  Archived: {
    bg: 'bg-slate-100 border-slate-300 text-slate-600',
    icon: Archive,
  },
  Ended: {
    bg: 'bg-slate-100 border-slate-300 text-slate-600',
    icon: Archive,
  },
  Voided: {
    bg: 'bg-rose-50 border-rose-200 text-rose-700',
    icon: Ban,
  },
  Expiring: {
    bg: 'bg-amber-50 border-amber-300 text-amber-900',
    icon: AlertCircle,
  },
};

export default function StatusBadge({ status, label, size = 'md' }) {
  const cfg = CONFIG[status] || CONFIG.Pending;
  const Icon = cfg.icon;
  const sizeClasses =
    size === 'sm'
      ? 'px-2 py-0.5 text-xs gap-1'
      : 'px-3 py-1 text-sm gap-1.5';

  return (
    <span
      className={`inline-flex items-center font-semibold border rounded-full whitespace-nowrap ${cfg.bg} ${sizeClasses}`}
    >
      <Icon className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} strokeWidth={2.2} />
      {label || status}
    </span>
  );
}
