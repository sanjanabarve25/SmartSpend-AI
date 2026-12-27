import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  MessageSquarePlus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CurrencyCode, ExpenseCategory } from '../types';
import { convertFromINR, formatCurrency, formatExchangeBadge } from '../utils/currency';
import {
  computeApprovalRecommendation,
  evaluateFraudRisk,
} from '../utils/intelligenceEngine';
import { ReceiptViewer } from './ReceiptViewer';
import { StatusBadge } from './StatusBadge';
import { PolicyImpactCard } from './PolicyImpactCard';

export const ExpenseDetailDrawer: React.FC = () => {
  const {
    expenses,
    categories,
    policyRules,
    selectedExpenseId,
    setSelectedExpenseId,
    displayCurrency,
    currentUser,
    updateAndResubmitExpense,
    resolveFlag,
    addExpenseNote,
    approveExpense,
    markExpensePaid,
  } = useApp();

  const expense = expenses.find((e) => e.id === selectedExpenseId);

  const [isEditing, setIsEditing] = useState(false);
  const [editMerchant, setEditMerchant] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editCategory, setEditCategory] = useState<ExpenseCategory>('Food');
  const [editCurrency, setEditCurrency] = useState<CurrencyCode>('INR');
  const [editDescription, setEditDescription] = useState('');

  const [resolvingFlagId, setResolvingFlagId] = useState<string | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');

  const [isAddingNote, setIsAddingNote] = useState(false);
  const [explanationNote, setExplanationNote] = useState('');

  useEffect(() => {
    if (expense) {
      setIsEditing(false);
      setResolvingFlagId(null);
      setResolutionNote('');
      setIsAddingNote(false);
      setExplanationNote('');
      setEditMerchant(expense.merchant);
      setEditDate(expense.date);
      setEditAmount(String(expense.totalAmount));
      setEditCategory(expense.category);
      setEditCurrency(expense.currency);
      setEditDescription(expense.description);
    }
  }, [expense]);

  const fraudAssessment = useMemo(
    () => (expense ? evaluateFraudRisk(expense, expenses) : null),
    [expense, expenses]
  );

  const approvalRec = useMemo(
    () => (expense ? computeApprovalRecommendation(expense, expenses) : null),
    [expense, expenses]
  );

  if (!expense) return null;

  const canEmployeeEdit =
    expense.employeeId === currentUser.id &&
    (expense.status === 'Draft' || expense.status === 'Correction Requested');

  const canReviewFlags = currentUser.role === 'manager' || currentUser.role === 'finance';

  const convertedDisplayAmount = formatCurrency(
    convertFromINR(expense.amountInINR, displayCurrency),
    displayCurrency
  );

  const handleResubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(editAmount) || 0;
    if (!editMerchant.trim() || amt <= 0) return;
    updateAndResubmitExpense(
      expense.id,
      {
        merchant: editMerchant.trim(),
        date: editDate,
        totalAmount: amt,
        currency: editCurrency,
        category: editCategory,
        description: editDescription.trim(),
      },
      'Pending Approval'
    );
    setIsEditing(false);
  };

  const canAddExplanationNote =
    expense.employeeId === currentUser.id || canReviewFlags;

  const handleResolveFlagSubmit = (flagId: string) => {
    if (!resolutionNote.trim()) return;
    resolveFlag(expense.id, flagId, resolutionNote);
    setResolvingFlagId(null);
    setResolutionNote('');
  };

  const handleAddNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!explanationNote.trim()) return;
    addExpenseNote(expense.id, explanationNote);
    setExplanationNote('');
    setIsAddingNote(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print">
      <div
        className="fixed inset-0 bg-slate-900/50"
        onClick={() => setSelectedExpenseId(null)}
      />
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col z-10 text-slate-900 dark:text-slate-100">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {expense.id}
              </span>
              <StatusBadge status={expense.status} />
              {expense.inputSource && (
                <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  {expense.inputSource}
                </span>
              )}
              {fraudAssessment && (
                <span
                  className={`text-[11px] font-mono tabular-nums px-2 py-0.5 rounded border ${
                    fraudAssessment.level === 'High'
                      ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                      : fraudAssessment.level === 'Medium'
                      ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  }`}
                >
                  Risk {fraudAssessment.score}/100 ({fraudAssessment.level})
                </span>
              )}
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-1 truncate">
              {expense.merchant}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setSelectedExpenseId(null)}
            aria-label="Close expense detail"
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Smart Approval Recommendation (for Manager/Finance) */}
          {canReviewFlags &&
            approvalRec &&
            (expense.status === 'Pending Approval' || expense.status === 'Submitted') && (
              <div
                className={`p-3.5 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                  approvalRec.verdict === 'Approve'
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : approvalRec.verdict === 'Reject'
                    ? 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                    : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      AI Smart Approval Recommendation: {approvalRec.verdict} (
                      <span className="font-mono tabular-nums">{approvalRec.confidence}%</span>{' '}
                      confidence)
                    </p>
                    <p className="mt-0.5">{approvalRec.summary}</p>
                  </div>
                </div>
              </div>
            )}

          {/* Rejection / Correction / Payout Banners */}
          {expense.status === 'Rejected' && expense.rejectionReason && (
            <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200">
              <p className="font-semibold">Rejection Reason</p>
              <p className="mt-1">{expense.rejectionReason}</p>
            </div>
          )}

          {expense.status === 'Paid' && expense.reimbursementRef && (
            <div className="p-3.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs text-teal-900 dark:text-teal-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 shrink-0" />
                <span>
                  Reimbursement Disbursed · Ref:{' '}
                  <strong className="font-mono">{expense.reimbursementRef}</strong>
                </span>
              </div>
              {expense.reimbursedAt && (
                <span className="font-mono tabular-nums text-[11px]">
                  {expense.reimbursedAt.slice(0, 10)}
                </span>
              )}
            </div>
          )}

          {expense.status === 'Correction Requested' && expense.correctionNote && (
            <div className="p-3.5 rounded-lg bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800 text-xs text-orange-900 dark:text-orange-200 flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">Reviewer Requested Correction</p>
                <p className="mt-1">{expense.correctionNote}</p>
              </div>
              {canEmployeeEdit && !isEditing && (
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-white dark:bg-slate-800 border border-orange-300 dark:border-orange-700 rounded-md text-xs font-medium text-orange-900 dark:text-orange-200 hover:bg-orange-100 shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit & Resubmit
                </button>
              )}
            </div>
          )}

          {/* Edit & Resubmit Form */}
          {isEditing ? (
            <form
              onSubmit={handleResubmit}
              className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Update Claim & Resubmit
                </h3>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Merchant
                  </label>
                  <input
                    type="text"
                    value={editMerchant}
                    onChange={(e) => setEditMerchant(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Amount ({editCurrency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Notes
                  </label>
                  <input
                    type="text"
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-md"
                >
                  Save & Resubmit for Approval
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Amount</p>
                  <p className="text-base font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {convertedDisplayAmount}
                  </p>
                  {expense.currency !== 'INR' && (
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Orig: {formatCurrency(expense.totalAmount, expense.currency)} ·{' '}
                      {formatExchangeBadge(expense.currency)}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Date</p>
                  <p className="text-sm font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                    {expense.date}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Category</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                    {expense.category}
                  </p>
                  {expense.aiSuggestedCategory !== expense.category && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      AI suggested: {expense.aiSuggestedCategory}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Owner</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                    {expense.employeeName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {expense.department}
                  </p>
                </div>
              </div>

              {(expense.billNumber || expense.receipt?.receiptHash) && (
                <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {expense.billNumber && <span>Bill #: {expense.billNumber}</span>}
                  {expense.receipt?.receiptHash && (
                    <span>Receipt Hash: {expense.receipt.receiptHash}</span>
                  )}
                </div>
              )}

              {(expense.nonReimbursableAmount ?? 0) > 0 && (
                <div className="grid grid-cols-3 gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Receipt Gross</span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                      {formatCurrency(
                        expense.receiptGrossAmount ?? expense.totalAmount,
                        expense.currency
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Personal Excluded</span>
                    <span className="font-mono tabular-nums font-medium text-amber-700 dark:text-amber-400">
                      -{formatCurrency(expense.nonReimbursableAmount ?? 0, expense.currency)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500 dark:text-slate-400 block">Net Claim</span>
                    <span className="font-mono tabular-nums font-bold text-indigo-700 dark:text-indigo-400">
                      {formatCurrency(expense.totalAmount, expense.currency)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Description */}
          <div>
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Business / Personal Purpose
            </h3>
            <p className="text-sm text-slate-800 dark:text-slate-200">{expense.description}</p>
          </div>

          {/* AI Fraud & Risk Analysis Card */}
          {fraudAssessment && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  AI Fraud & Anomaly Assessment
                </span>
                <span className="font-mono tabular-nums font-semibold">
                  {fraudAssessment.score}/100 ({fraudAssessment.level})
                </span>
              </div>
              <ul className="list-disc pl-4 text-slate-600 dark:text-slate-300 space-y-0.5">
                {fraudAssessment.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Proactive Policy Meter & Compliance Impact */}
          <PolicyImpactCard
            currentExpenseId={expense.id}
            employeeId={expense.employeeId}
            merchant={expense.merchant}
            date={expense.date}
            totalAmount={expense.totalAmount}
            currency={expense.currency}
            category={expense.category}
            hasReceipt={Boolean(expense.receipt)}
            lineItems={expense.lineItems}
            existingExpenses={expenses}
            policyRules={policyRules}
            liveFlags={expense.flags}
            onInspectMatchedClaim={(matchedId) => setSelectedExpenseId(matchedId)}
          />

          {/* Policy Flags & Reviewer Resolution */}
          {expense.flags.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Policy & Anomaly Flags ({expense.flags.length})
                </h3>
                {canAddExplanationNote && !isAddingNote && (
                  <button
                    type="button"
                    onClick={() => setIsAddingNote(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-400 hover:text-indigo-800"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    Add Explanatory Note
                  </button>
                )}
              </div>
              {expense.flags.map((flag) => (
                <div
                  key={flag.id}
                  className={`p-3.5 rounded-lg border text-xs ${
                    flag.resolved
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                      : flag.severity === 'violation'
                      ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                      : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      {flag.resolved ? (
                        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            flag.severity === 'violation' ? 'text-rose-600' : 'text-amber-600'
                          }`}
                        />
                      )}
                      <div>
                        <p className="font-semibold">
                          {flag.title} {flag.resolved ? '— Resolved' : ''}
                        </p>
                        <p className="mt-0.5">{flag.reason}</p>
                        {flag.resolved && flag.resolutionNote && (
                          <p className="mt-1.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                            Resolution ({flag.resolvedBy}): "{flag.resolutionNote}"
                          </p>
                        )}
                      </div>
                    </div>

                    {!flag.resolved && canReviewFlags && resolvingFlagId !== flag.id && (
                      <button
                        type="button"
                        onClick={() => setResolvingFlagId(flag.id)}
                        className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-[11px] font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 shrink-0"
                      >
                        Resolve Flag
                      </button>
                    )}
                  </div>

                  {resolvingFlagId === flag.id && (
                    <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-700 space-y-2">
                      <input
                        type="text"
                        value={resolutionNote}
                        onChange={(e) => setResolutionNote(e.target.value)}
                        placeholder="Mandatory resolution justification (logged to audit trail)..."
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setResolvingFlagId(null)}
                          className="px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-400"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolveFlagSubmit(flag.id)}
                          disabled={!resolutionNote.trim()}
                          className="px-3 py-1 text-[11px] font-medium bg-indigo-600 text-white rounded disabled:opacity-50"
                        >
                          Save Resolution
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Collapsible Explanation Note Form */}
          {isAddingNote && canAddExplanationNote && (
            <form
              onSubmit={handleAddNoteSubmit}
              className="p-3.5 rounded-lg bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-2"
            >
              <label className="block text-xs font-semibold text-indigo-950 dark:text-indigo-200">
                Add Explanation Note (Recorded in Claim Timeline & Audit Log)
              </label>
              <textarea
                rows={2}
                value={explanationNote}
                onChange={(e) => setExplanationNote(e.target.value)}
                placeholder="Explain client meeting context, split receipt details, or why an exception occurred..."
                className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingNote(false);
                    setExplanationNote('');
                  }}
                  className="px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!explanationNote.trim()}
                  className="px-3 py-1 text-[11px] font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded disabled:opacity-50"
                >
                  Save Note
                </button>
              </div>
            </form>
          )}

          {/* Original AI vs User-Edited OCR Audit */}
          {expense.aiExtractedOriginal && (
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Receipt & OCR Audit (Original AI vs. Current Claim)
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                  {expense.userCorrectedFields && expense.userCorrectedFields.length > 0
                    ? `User corrected: ${expense.userCorrectedFields.join(', ')}`
                    : 'Matched AI extraction'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Original Merchant:</span>
                  <p className="font-mono text-slate-800 dark:text-slate-200">
                    {expense.aiExtractedOriginal.merchant}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Original Total:</span>
                  <p className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {formatCurrency(
                      expense.aiExtractedOriginal.totalAmount,
                      expense.aiExtractedOriginal.currency
                    )}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Original Date:</span>
                  <p className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {expense.aiExtractedOriginal.date}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Line Items */}
          {expense.lineItems.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                Line Items Breakdown
              </h3>
              <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="text-left py-2 px-3 font-medium">Description</th>
                      <th className="text-left py-2 px-3 font-medium">Category / Type</th>
                      <th className="text-right py-2 px-3 font-medium">Qty</th>
                      <th className="text-right py-2 px-3 font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {expense.lineItems.map((li) => {
                      const isReimb = li.reimbursable !== false;
                      return (
                        <tr key={li.id} className={!isReimb ? 'bg-slate-50/80 dark:bg-slate-800/40' : ''}>
                          <td className="py-2 px-3 text-slate-800 dark:text-slate-200">
                            {li.description}
                          </td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                            <span>{li.category ?? expense.category}</span>
                            {!isReimb && (
                              <span className="ml-1.5 text-[10px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                Personal
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {li.quantity}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono tabular-nums ${
                              isReimb
                                ? 'text-slate-900 dark:text-slate-100'
                                : 'line-through text-slate-400'
                            }`}
                          >
                            {formatCurrency(li.total, expense.currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Receipt Preview */}
          <div>
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
              Receipt Preview
            </h3>
            <ReceiptViewer receipt={expense.receipt} compact />
          </div>

          {/* Approval History Timeline */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Approval & Activity Timeline
              </h3>
              {canAddExplanationNote && !isAddingNote && (
                <button
                  type="button"
                  onClick={() => setIsAddingNote(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-400 hover:text-indigo-800"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  Add Note
                </button>
              )}
            </div>
            <div className="space-y-3">
              {expense.approvalHistory.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-start gap-3 text-xs border-b border-slate-100 dark:border-slate-800 pb-2.5 last:border-0"
                >
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {entry.action} · {entry.actorName}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                        {new Date(entry.timestamp).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    {entry.note && (
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5">{entry.note}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Drawer Footer Quick Actions */}
        {(canEmployeeEdit ||
          (canReviewFlags &&
            (expense.status === 'Pending Approval' ||
              expense.status === 'Submitted' ||
              (currentUser.role === 'finance' && expense.status === 'Approved')))) && (
          <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-end gap-2.5">
            {canEmployeeEdit && !isEditing && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
              >
                Edit & Submit Claim
              </button>
            )}
            {canReviewFlags &&
              (expense.status === 'Pending Approval' || expense.status === 'Submitted') && (
                <button
                  type="button"
                  onClick={() => approveExpense(expense.id, 'Approved from claim inspector')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve Claim
                </button>
              )}
            {currentUser.role === 'finance' && expense.status === 'Approved' && (
              <button
                type="button"
                onClick={() => markExpensePaid(expense.id)}
                className="px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
              >
                Mark as Paid
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
