import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileWarning,
  Info,
  ShieldAlert,
} from 'lucide-react';
import {
  CurrencyCode,
  ExpenseCategory,
  ExpenseRecord,
  LineItem,
  PolicyFlag,
  PolicyRule,
} from '../types';
import { formatCurrency } from '../utils/currency';
import {
  computeLineItemTotals,
  computePolicyBudgetImpact,
} from '../utils/policyEngine';

interface PolicyImpactCardProps {
  currentExpenseId?: string;
  employeeId?: string;
  merchant: string;
  date: string;
  totalAmount: number;
  currency: CurrencyCode;
  category: ExpenseCategory;
  hasReceipt: boolean;
  lineItems?: LineItem[];
  existingExpenses: ExpenseRecord[];
  policyRules: PolicyRule[];
  liveFlags: PolicyFlag[];
  onInspectMatchedClaim?: (expenseId: string) => void;
}

export const PolicyImpactCard: React.FC<PolicyImpactCardProps> = ({
  currentExpenseId,
  employeeId,
  merchant,
  date,
  totalAmount,
  currency,
  category,
  hasReceipt,
  lineItems,
  existingExpenses,
  policyRules,
  liveFlags,
  onInspectMatchedClaim,
}) => {
  const impact = useMemo(
    () =>
      computePolicyBudgetImpact(
        {
          id: currentExpenseId,
          employeeId,
          merchant,
          date,
          totalAmount,
          currency,
          category,
          hasReceipt,
        },
        existingExpenses,
        policyRules
      ),
    [
      currentExpenseId,
      employeeId,
      merchant,
      date,
      totalAmount,
      currency,
      category,
      hasReceipt,
      existingExpenses,
      policyRules,
    ]
  );

  const splitSummary = useMemo(
    () => computeLineItemTotals(lineItems, totalAmount, category),
    [lineItems, totalAmount, category]
  );

  const barPercent = Math.min(100, impact.percentUsedAfter);
  const isOver = impact.excessINR > 0;
  const isNear = !isOver && impact.percentUsedAfter >= 80;

  return (
    <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <h3 className="font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
            Proactive Policy Meter & Compliance Impact
          </h3>
        </div>
        <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
          {impact.ruleName} · {impact.periodLabel}
        </span>
      </div>

      {/* Budget / Allowance Progress Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {category} Cap ({formatCurrency(impact.limitINR, 'INR')})
          </span>
          {isOver ? (
            <span className="font-mono font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
              Exceeds cap by {formatCurrency(impact.excessINR, 'INR')}
            </span>
          ) : (
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatCurrency(impact.remainingAfterINR, 'INR')} remaining after claim
            </span>
          )}
        </div>

        <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-200 ${
              isOver
                ? 'bg-rose-600'
                : isNear
                ? 'bg-amber-500'
                : 'bg-emerald-600'
            }`}
            style={{ width: `${barPercent}%` }}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">Before Claim</span>
            <span className="font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums">
              {formatCurrency(impact.spentBeforeINR, 'INR')}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">This Claim</span>
            <span className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
              {formatCurrency(impact.currentClaimINR, 'INR')}
            </span>
          </div>
          <div className="text-right">
            <span className="text-slate-500 dark:text-slate-400 block">Projected Total</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                isOver ? 'text-rose-700 dark:text-rose-400' : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {formatCurrency(impact.projectedTotalINR, 'INR')} ({impact.percentUsedAfter}%)
            </span>
          </div>
        </div>
      </div>

      {/* Receipt Threshold & Split Allocation Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
          <span className="text-slate-600 dark:text-slate-400">
            Receipt Rule (&gt;{formatCurrency(impact.receiptThresholdINR, 'INR')})
          </span>
          {impact.receiptRequired && !impact.hasReceipt ? (
            <span className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-400">
              <FileWarning className="w-3.5 h-3.5 shrink-0" /> Missing Receipt
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />{' '}
              {impact.hasReceipt ? 'Attached' : 'Not Required'}
            </span>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
          <span className="text-slate-600 dark:text-slate-400">Split / Personal Items</span>
          <span className="font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums">
            {splitSummary.hasPersonalItems
              ? `Excluded ${formatCurrency(splitSummary.nonReimbursableTotal, currency)}`
              : splitSummary.isMultiCategory
              ? `${splitSummary.categoryTotals.length} Categories`
              : '100% Reimbursable'}
          </span>
        </div>
      </div>

      {/* Explainable "Why" Cards */}
      {liveFlags.length > 0 ? (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold text-slate-700">
            Explainable Compliance & Anomaly Notices (Non-Blocking)
          </p>
          {liveFlags.map((flag) => (
            <div
              key={flag.id}
              className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-3 ${
                flag.resolved
                  ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                  : flag.severity === 'violation'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {flag.resolved ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : flag.type === 'anomaly' ? (
                  <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      flag.severity === 'violation' ? 'text-rose-600' : 'text-amber-600'
                    }`}
                  />
                )}
                <div>
                  <p className="font-semibold">
                    {flag.title}
                    {flag.resolved ? ' — Resolved' : ''}
                  </p>
                  <p className="mt-0.5 leading-relaxed">{flag.reason}</p>
                </div>
              </div>

              {flag.matchedExpenseId && onInspectMatchedClaim && (
                <button
                  type="button"
                  onClick={() => onInspectMatchedClaim(flag.matchedExpenseId!)}
                  className="px-2.5 py-1 bg-white border border-rose-300 rounded text-[11px] font-medium text-rose-800 hover:bg-rose-100 whitespace-nowrap shrink-0"
                >
                  View {flag.matchedExpenseId}
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            All policy, duplicate, and anomaly checks pass cleanly for this claim.
          </span>
        </div>
      )}
    </div>
  );
};
