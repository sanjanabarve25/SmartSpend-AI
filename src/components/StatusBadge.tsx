import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileEdit,
  Send,
  Wallet,
  XCircle,
} from 'lucide-react';
import { ExpenseStatus } from '../types';

interface StatusBadgeProps {
  status: ExpenseStatus;
}

const STATUS_STYLE: Record<
  ExpenseStatus,
  { bg: string; text: string; border: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  Draft: {
    bg: 'bg-slate-100 dark:bg-slate-800',
    text: 'text-slate-700 dark:text-slate-200',
    border: 'border-slate-200 dark:border-slate-700',
    Icon: FileEdit,
  },
  Submitted: {
    bg: 'bg-indigo-50 dark:bg-indigo-950/60',
    text: 'text-indigo-700 dark:text-indigo-300',
    border: 'border-indigo-200 dark:border-indigo-800',
    Icon: Send,
  },
  'Pending Approval': {
    bg: 'bg-amber-50 dark:bg-amber-950/50',
    text: 'text-amber-800 dark:text-amber-300',
    border: 'border-amber-200 dark:border-amber-800',
    Icon: Clock,
  },
  Approved: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/50',
    text: 'text-emerald-800 dark:text-emerald-300',
    border: 'border-emerald-200 dark:border-emerald-800',
    Icon: CheckCircle2,
  },
  Rejected: {
    bg: 'bg-rose-50 dark:bg-rose-950/50',
    text: 'text-rose-800 dark:text-rose-300',
    border: 'border-rose-200 dark:border-rose-800',
    Icon: XCircle,
  },
  Paid: {
    bg: 'bg-teal-50 dark:bg-teal-950/50',
    text: 'text-teal-800 dark:text-teal-300',
    border: 'border-teal-200 dark:border-teal-800',
    Icon: Wallet,
  },
  'Correction Requested': {
    bg: 'bg-orange-50 dark:bg-orange-950/50',
    text: 'text-orange-800 dark:text-orange-300',
    border: 'border-orange-200 dark:border-orange-800',
    Icon: AlertCircle,
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const cfg = STATUS_STYLE[status] ?? STATUS_STYLE.Draft;
  const Icon = cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${cfg.bg} ${cfg.text} ${cfg.border}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
};
