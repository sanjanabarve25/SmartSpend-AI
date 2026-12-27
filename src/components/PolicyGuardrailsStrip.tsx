import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCurrency } from '../utils/currency';

interface PolicyGuardrailsStripProps {
  compact?: boolean;
}

export const PolicyGuardrailsStrip: React.FC<PolicyGuardrailsStripProps> = ({
  compact = false,
}) => {
  const { policyRules, currentUser, monthlyLimitINR } = useApp();

  const foodRule = policyRules.find((r) => r.id === 'rule-food-daily');
  const travelRule = policyRules.find((r) => r.id === 'rule-travel-trip');
  const receiptRule = policyRules.find((r) => r.id === 'rule-receipt-mandatory');
  const accommodationRule = policyRules.find(
    (r) => r.id === 'rule-accommodation-night'
  );

  const items = [
    currentUser.role === 'personal'
      ? {
          label: 'Monthly Spending Limit',
          value: formatCurrency(monthlyLimitINR, 'INR'),
          detail: 'personal ceiling',
        }
      : null,
    foodRule?.enabled
      ? {
          label: 'Daily Food Cap',
          value: formatCurrency(foodRule.limitAmountINR, 'INR'),
          detail: 'per day',
        }
      : null,
    travelRule?.enabled
      ? {
          label: 'Trip Travel Cap',
          value: formatCurrency(travelRule.limitAmountINR, 'INR'),
          detail: 'per trip',
        }
      : null,
    receiptRule?.enabled
      ? {
          label: 'Receipt Required',
          value: `> ${formatCurrency(receiptRule.limitAmountINR, 'INR')}`,
          detail: 'mandatory attachment',
        }
      : null,
    !compact && accommodationRule?.enabled
      ? {
          label: 'Lodging Cap',
          value: formatCurrency(accommodationRule.limitAmountINR, 'INR'),
          detail: 'per stay',
        }
      : null,
  ].filter(Boolean) as Array<{ label: string; value: string; detail: string }>;

  if (items.length === 0) return null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100 shrink-0">
        <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
        <span>
          {currentUser.role === 'personal'
            ? 'Active Guardrails & Spending Ceiling'
            : 'Active Policy Guardrails'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
        {items.map((item, idx) => (
          <div key={item.label} className="flex items-center gap-1.5">
            {idx > 0 && (
              <span
                className="hidden sm:inline text-slate-300 dark:text-slate-700 mr-2"
                aria-hidden="true"
              >
                ·
              </span>
            )}
            <span className="text-slate-600 dark:text-slate-400">{item.label}:</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {item.value}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">({item.detail})</span>
          </div>
        ))}
      </div>
    </div>
  );
};
