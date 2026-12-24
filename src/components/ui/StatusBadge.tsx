import React from 'react';

type StatusType = 'ACTIVE' | 'SOLD' | 'EXPIRED' | 'CANCELLED' | 'FREE';

const STATUS_STYLES: Record<
  StatusType,
  { bg: string; text: string; dot: string; label: string }
> = {
  ACTIVE: {
    bg: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-500/15 dark:border-emerald-500/30',
    text: 'text-emerald-800 dark:text-emerald-300',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    label: 'Active',
  },
  SOLD: {
    bg: 'bg-blue-50 border-blue-200 dark:bg-blue-500/15 dark:border-blue-500/30',
    text: 'text-blue-800 dark:text-blue-300',
    dot: 'bg-blue-500 dark:bg-blue-400',
    label: 'Sold',
  },
  EXPIRED: {
    bg: 'bg-slate-100 border-slate-200 dark:bg-slate-800 dark:border-slate-700',
    text: 'text-slate-700 dark:text-slate-300',
    dot: 'bg-slate-400 dark:bg-slate-500',
    label: 'Expired',
  },
  CANCELLED: {
    bg: 'bg-red-50 border-red-200 dark:bg-red-500/15 dark:border-red-500/30',
    text: 'text-red-800 dark:text-red-300',
    dot: 'bg-red-500 dark:bg-red-400',
    label: 'Cancelled',
  },
  FREE: {
    bg: 'bg-emerald-600 border-emerald-700 dark:bg-emerald-600 dark:border-emerald-500',
    text: 'text-white',
    dot: 'bg-emerald-200',
    label: 'Free',
  },
};

export function StatusBadge({
  status,
  className = '',
}: {
  status: string;
  className?: string;
}) {
  const normalized =
    (status.toUpperCase() as StatusType) in STATUS_STYLES
      ? (status.toUpperCase() as StatusType)
      : 'EXPIRED';
  const style = STATUS_STYLES[normalized];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold whitespace-nowrap ${style.bg} ${style.text} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {style.label}
    </span>
  );
}
