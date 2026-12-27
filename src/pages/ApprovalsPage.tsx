import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Check,
  CheckCircle2,
  Eye,
  FolderKanban,
  Info,
  MessageSquareWarning,
  Plus,
  Save,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ExpenseRecord, PolicyRule } from '../types';
import { convertFromINR, formatCurrency } from '../utils/currency';
import {
  computeApprovalRecommendation,
  evaluateFraudRisk,
} from '../utils/intelligenceEngine';
import { computeClaimRiskSignals, RiskSignal } from '../utils/policyEngine';
import { StatusBadge } from '../components/StatusBadge';

type SectionTab = 'queue' | 'reimbursements' | 'policies';
type QueueTab = 'pending' | 'high_attention' | 'clean' | 'resolved';

const SIGNAL_STYLES: Record<RiskSignal['tone'], string> = {
  danger:
    'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  warning:
    'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  info:
    'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  neutral:
    'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
};

const DEFAULT_CATEGORIES = [
  'Travel',
  'Food',
  'Accommodation',
  'Utilities',
  'Office Supplies',
  'Subscriptions',
  'Healthcare',
];

export const ApprovalsPage: React.FC = () => {
  const {
    currentUser,
    expenses,
    displayCurrency,
    approveExpense,
    rejectExpense,
    requestCorrection,
    resolveFlag,
    markExpensePaid,
    markBatchPaid,
    policyRules,
    updatePolicyRule,
    categories,
    addCategory,
    removeCategory,
    setSelectedExpenseId,
  } = useApp();

  const [sectionTab, setSectionTab] = useState<SectionTab>('queue');
  const [queueTab, setQueueTab] = useState<QueueTab>('pending');

  // Action modal state
  const [modalState, setModalState] = useState<{
    type: 'reject' | 'correction' | 'resolve_flag';
    expense: ExpenseRecord;
    flagId?: string;
    flagTitle?: string;
  } | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [modalError, setModalError] = useState('');

  // Policy rules state
  const [draftLimits, setDraftLimits] = useState<Record<string, string>>({});
  const [savedRuleId, setSavedRuleId] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState('');

  const corpExpenses = useMemo(
    () => expenses.filter((e) => e.workspaceScope !== 'personal'),
    [expenses]
  );

  const signalMap = useMemo(() => {
    const map = new Map<
      string,
      {
        signals: RiskSignal[];
        isHighAttention: boolean;
        fraud: ReturnType<typeof evaluateFraudRisk>;
        recommendation: ReturnType<typeof computeApprovalRecommendation>;
      }
    >();
    for (const exp of corpExpenses) {
      const signals = computeClaimRiskSignals(exp, corpExpenses);
      const fraud = evaluateFraudRisk(exp, corpExpenses);
      const recommendation = computeApprovalRecommendation(exp, corpExpenses);
      map.set(exp.id, {
        signals,
        isHighAttention: signals.some((s) => s.isHighAttention),
        fraud,
        recommendation,
      });
    }
    return map;
  }, [corpExpenses]);

  const pendingExpenses = useMemo(
    () =>
      corpExpenses.filter(
        (e) => e.status === 'Pending Approval' || e.status === 'Submitted'
      ),
    [corpExpenses]
  );

  const filteredList = useMemo(() => {
    if (queueTab === 'pending') return pendingExpenses;
    if (queueTab === 'high_attention') {
      return pendingExpenses.filter((e) => signalMap.get(e.id)?.isHighAttention);
    }
    if (queueTab === 'clean') {
      return pendingExpenses.filter((e) => !signalMap.get(e.id)?.isHighAttention);
    }
    return corpExpenses.filter(
      (e) =>
        e.status === 'Approved' ||
        e.status === 'Rejected' ||
        e.status === 'Paid' ||
        (e.flags.length > 0 && e.flags.every((f) => f.resolved))
    );
  }, [corpExpenses, pendingExpenses, signalMap, queueTab]);

  const counts = useMemo(() => {
    const highAttention = pendingExpenses.filter(
      (e) => signalMap.get(e.id)?.isHighAttention
    ).length;
    const clean = pendingExpenses.length - highAttention;
    const resolved = corpExpenses.filter(
      (e) =>
        e.status === 'Approved' ||
        e.status === 'Rejected' ||
        e.status === 'Paid' ||
        (e.flags.length > 0 && e.flags.every((f) => f.resolved))
    ).length;

    return {
      pending: pendingExpenses.length,
      highAttention,
      clean,
      resolved,
    };
  }, [corpExpenses, pendingExpenses, signalMap]);

  // Reimbursement pipeline (#16)
  const reimbursementStats = useMemo(() => {
    const awaitingPayout = corpExpenses.filter((e) => e.status === 'Approved');
    const paid = corpExpenses.filter((e) => e.status === 'Paid');
    const pendingApproval = corpExpenses.filter(
      (e) => e.status === 'Pending Approval' || e.status === 'Submitted'
    );
    const rejected = corpExpenses.filter((e) => e.status === 'Rejected');

    return {
      awaitingPayout,
      paid,
      pendingTotal: pendingApproval.reduce((s, e) => s + e.amountInINR, 0),
      approvedTotal: awaitingPayout.reduce((s, e) => s + e.amountInINR, 0),
      paidTotal: paid.reduce((s, e) => s + e.amountInINR, 0),
      rejectedCount: rejected.length,
    };
  }, [corpExpenses]);

  const fmt = (inr: number) =>
    formatCurrency(convertFromINR(inr, displayCurrency), displayCurrency);

  const openModal = (
    type: 'reject' | 'correction' | 'resolve_flag',
    expense: ExpenseRecord,
    flagId?: string,
    flagTitle?: string
  ) => {
    setModalState({ type, expense, flagId, flagTitle });
    setNoteInput('');
    setModalError('');
  };

  const handleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalState) return;
    if (!noteInput.trim()) {
      setModalError('A mandatory explanation note is required for audit compliance.');
      return;
    }

    if (modalState.type === 'reject') {
      rejectExpense(modalState.expense.id, noteInput);
    } else if (modalState.type === 'correction') {
      requestCorrection(modalState.expense.id, noteInput);
    } else if (modalState.type === 'resolve_flag' && modalState.flagId) {
      resolveFlag(modalState.expense.id, modalState.flagId, noteInput);
    }
    setModalState(null);
  };

  const handleSaveRule = (rule: PolicyRule) => {
    if (currentUser.role !== 'finance') return;
    const raw = draftLimits[rule.id];
    const parsed = raw !== undefined ? parseFloat(raw) : rule.limitAmountINR;
    if (!Number.isFinite(parsed) || parsed < 0) return;
    updatePolicyRule(rule.id, { limitAmountINR: parsed });
    setSavedRuleId(rule.id);
    window.setTimeout(() => setSavedRuleId(null), 1800);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    setCategoryError('');
    const res = addCategory(newCategoryName);
    if (!res.ok) {
      setCategoryError(res.error || 'Could not add category.');
      return;
    }
    setNewCategoryName('');
  };

  const renderSignalIcon = (tone: RiskSignal['tone']) => {
    if (tone === 'danger') return <ShieldAlert className="w-3 h-3 shrink-0" />;
    if (tone === 'warning') return <AlertTriangle className="w-3 h-3 shrink-0" />;
    if (tone === 'info') return <Info className="w-3 h-3 shrink-0" />;
    return <ShieldCheck className="w-3 h-3 shrink-0" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Approvals, Reimbursements & Policies
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            AI-assisted claim triage, Finance payout tracking, and configurable corporate policy thresholds.
          </p>
        </div>

        {/* Top-level Section Tabs */}
        <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700 self-start">
          <button
            type="button"
            onClick={() => setSectionTab('queue')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              sectionTab === 'queue'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Approval Queue ({counts.pending})
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('reimbursements')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              sectionTab === 'reimbursements'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Reimbursements ({reimbursementStats.awaitingPayout.length} Due)
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('policies')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              sectionTab === 'policies'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Expense Policies ({policyRules.length})
          </button>
        </div>
      </div>

      {/* SECTION 1: APPROVAL QUEUE */}
      {sectionTab === 'queue' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQueueTab('pending')}
              className={`px-3.5 py-2 text-xs font-medium tabular-nums rounded-lg border transition-colors whitespace-nowrap ${
                queueTab === 'pending'
                  ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              All Pending ({counts.pending})
            </button>
            <button
              type="button"
              onClick={() => setQueueTab('high_attention')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium tabular-nums rounded-lg border transition-colors whitespace-nowrap ${
                queueTab === 'high_attention'
                  ? 'bg-rose-700 text-white border-rose-700'
                  : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-950'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              High Attention ({counts.highAttention})
            </button>
            <button
              type="button"
              onClick={() => setQueueTab('clean')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium tabular-nums rounded-lg border transition-colors whitespace-nowrap ${
                queueTab === 'clean'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-950'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              Clean / Routine ({counts.clean})
            </button>
            <button
              type="button"
              onClick={() => setQueueTab('resolved')}
              className={`px-3.5 py-2 text-xs font-medium tabular-nums rounded-lg border transition-colors whitespace-nowrap ${
                queueTab === 'resolved'
                  ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-600'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              Resolved ({counts.resolved})
            </button>
          </div>

          {filteredList.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto mb-3" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Queue is clear
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                No claims match the selected triage filter right now.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredList.map((exp) => {
                const isPending =
                  exp.status === 'Pending Approval' || exp.status === 'Submitted';
                const triage = signalMap.get(exp.id);
                const signals = triage?.signals ?? [];
                const fraud = triage?.fraud;
                const rec = triage?.recommendation;

                return (
                  <div
                    key={exp.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors rounded-xl p-5 space-y-4"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {exp.id}
                          </span>
                          <StatusBadge status={exp.status} />
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {exp.employeeName} · {exp.department}
                          </span>
                          {fraud && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono tabular-nums font-medium rounded border ${
                                fraud.level === 'High'
                                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                  : fraud.level === 'Medium'
                                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              AI Risk: {fraud.score}/100 ({fraud.level})
                            </span>
                          )}
                        </div>
                        <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                          {exp.merchant}
                        </h2>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {exp.category} · <span className="font-mono tabular-nums">{exp.date}</span> · {exp.description}
                        </p>

                        {/* AI Smart Approval Recommendation (#7) */}
                        {rec && (
                          <div
                            className={`mt-2 px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
                              rec.verdict === 'Approve'
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                                : rec.verdict === 'Reject'
                                ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                                : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              <strong>AI Recommendation: {rec.verdict}</strong> ({rec.confidence}% conf.) — {rec.summary}
                            </span>
                          </div>
                        )}

                        {/* Risk & Trust Badges */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {signals.map((sig) => (
                            <span
                              key={sig.id}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium border rounded-md ${SIGNAL_STYLES[sig.tone]}`}
                            >
                              {renderSignalIcon(sig.tone)}
                              <span>{sig.label}</span>
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-3 shrink-0">
                        <div className="lg:text-right">
                          <p className="text-lg font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {fmt(exp.amountInINR)}
                          </p>
                          {exp.currency !== displayCurrency && (
                            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              Orig: {formatCurrency(exp.totalAmount, exp.currency)}
                            </p>
                          )}
                          {(exp.nonReimbursableAmount ?? 0) > 0 && (
                            <p className="text-[11px] font-mono tabular-nums text-amber-700 dark:text-amber-400">
                              Excl. {formatCurrency(exp.nonReimbursableAmount!, exp.currency)} personal
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedExpenseId(exp.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Inspect
                          </button>

                          {isPending && (
                            <>
                              {!triage?.isHighAttention ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    approveExpense(
                                      exp.id,
                                      'Quick-approved as Clean / Routine claim'
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                                >
                                  <Zap className="w-3.5 h-3.5" />
                                  Quick Approve
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    approveExpense(exp.id, 'Approved in manager queue')
                                  }
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Approve
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openModal('correction', exp)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-orange-800 dark:text-orange-200 bg-orange-50 dark:bg-orange-950/60 border border-orange-200 dark:border-orange-800 hover:bg-orange-100 rounded-lg"
                              >
                                <MessageSquareWarning className="w-3.5 h-3.5" />
                                Correction
                              </button>
                              <button
                                type="button"
                                onClick={() => openModal('reject', exp)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 rounded-lg"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Flags Section */}
                    {exp.flags.length > 0 && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                        {exp.flags.map((flag) => (
                          <div
                            key={flag.id}
                            className={`p-3 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                              flag.resolved
                                ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                                : flag.severity === 'violation'
                                ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                                : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              {flag.resolved ? (
                                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              ) : (
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                              )}
                              <div>
                                <span className="font-semibold">
                                  {flag.title}
                                  {flag.resolved ? ' (Resolved)' : ''}:{' '}
                                </span>
                                <span>{flag.reason}</span>
                                {flag.resolved && flag.resolutionNote && (
                                  <p className="text-[11px] text-emerald-800 dark:text-emerald-300 mt-1">
                                    Resolution note ({flag.resolvedBy}): &ldquo;{flag.resolutionNote}&rdquo;
                                  </p>
                                )}
                              </div>
                            </div>

                            {!flag.resolved && (
                              <button
                                type="button"
                                onClick={() =>
                                  openModal('resolve_flag', exp, flag.id, flag.title)
                                }
                                className="self-start sm:self-center px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap shrink-0"
                              >
                                Resolve Flag
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: REIMBURSEMENT TRACKER (#16) */}
      {sectionTab === 'reimbursements' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Pending Approval</p>
              <p className="text-xl font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                {fmt(reimbursementStats.pendingTotal)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Approved (Ready for Payout)</p>
              <p className="text-xl font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-1">
                {fmt(reimbursementStats.approvedTotal)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Paid / Disbursed</p>
              <p className="text-xl font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
                {fmt(reimbursementStats.paidTotal)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Rejected Claims</p>
              <p className="text-xl font-mono font-bold text-rose-700 dark:text-rose-400 tabular-nums mt-1">
                {reimbursementStats.rejectedCount}
              </p>
            </div>
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Banknote className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Approved Claims Awaiting Payout ({reimbursementStats.awaitingPayout.length})
                </h2>
              </div>

              {currentUser.role === 'finance' ? (
                reimbursementStats.awaitingPayout.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      markBatchPaid(reimbursementStats.awaitingPayout.map((e) => e.id))
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Pay All Approved ({reimbursementStats.awaitingPayout.length})
                  </button>
                )
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Switch to Finance / Admin role to disburse payouts
                </span>
              )}
            </div>

            {reimbursementStats.awaitingPayout.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                All approved corporate claims have been disbursed.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {reimbursementStats.awaitingPayout.map((exp) => (
                  <div
                    key={exp.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {exp.id}
                        </span>
                        <StatusBadge status={exp.status} />
                        <span className="text-xs text-slate-600 dark:text-slate-400">
                          {exp.employeeName} · {exp.department}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {exp.merchant} · <span className="text-xs font-normal text-slate-500">{exp.date}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {fmt(exp.amountInINR)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedExpenseId(exp.id)}
                        className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg"
                      >
                        Inspect
                      </button>
                      {currentUser.role === 'finance' && (
                        <button
                          type="button"
                          onClick={() => markExpensePaid(exp.id)}
                          className="px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
                        >
                          Mark Paid
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Settlement Ledger ({reimbursementStats.paid.length} Paid)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-4">Claim</th>
                    <th className="py-2.5 px-4">Employee</th>
                    <th className="py-2.5 px-4">Merchant</th>
                    <th className="py-2.5 px-4">Settlement Ref</th>
                    <th className="py-2.5 px-4 text-right">Disbursed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {reimbursementStats.paid.map((exp) => (
                    <tr
                      key={exp.id}
                      onClick={() => setSelectedExpenseId(exp.id)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono tabular-nums text-indigo-700 dark:text-indigo-400">
                        {exp.id}
                      </td>
                      <td className="py-3 px-4 text-slate-800 dark:text-slate-200">
                        {exp.employeeName}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {exp.merchant}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                        {exp.reimbursementRef || 'NEFT-SETTLED'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {fmt(exp.amountInINR)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 3: EXPENSE POLICIES (#15) */}
      {sectionTab === 'policies' && (
        <div className="space-y-6">
          {currentUser.role !== 'finance' && (
            <div className="p-3.5 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200">
              Manager view is read-only for policy limits. Switch to <strong>Finance / Admin</strong> to modify corporate policy thresholds or categories.
            </div>
          )}

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <Shield className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Active Policy Thresholds (INR Base)
              </h2>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {policyRules.map((rule) => {
                const currentInput = draftLimits[rule.id] ?? String(rule.limitAmountINR);
                const isChanged =
                  draftLimits[rule.id] !== undefined &&
                  Number(draftLimits[rule.id]) !== rule.limitAmountINR;
                const canEdit = currentUser.role === 'finance';

                return (
                  <div
                    key={rule.id}
                    className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-0.5 max-w-xl">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {rule.name}
                        </p>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          · {rule.category} · {rule.period.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{rule.description}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-mono text-slate-500">₹</span>
                        <input
                          type="number"
                          min="0"
                          step="50"
                          disabled={!canEdit}
                          aria-label={`Limit for ${rule.name}`}
                          value={currentInput}
                          onChange={(e) =>
                            setDraftLimits((prev) => ({
                              ...prev,
                              [rule.id]: e.target.value,
                            }))
                          }
                          className="w-28 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-60"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => updatePolicyRule(rule.id, { enabled: !rule.enabled })}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          rule.enabled
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {rule.enabled ? 'Enabled' : 'Disabled'}
                      </button>

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleSaveRule(rule)}
                          disabled={!isChanged && savedRuleId !== rule.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-lg transition-colors"
                        >
                          {savedRuleId === rule.id ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> Saved
                            </>
                          ) : (
                            <>
                              <Save className="w-3.5 h-3.5" /> Update
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  Corporate Expense Categories ({categories.length})
                </h2>
              </div>

              {currentUser.role === 'finance' && (
                <form onSubmit={handleAddCategory} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="New category (e.g., Client Gifts)"
                    className="px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Category
                  </button>
                </form>
              )}
            </div>

            <div className="p-6">
              {categoryError && (
                <p className="text-xs font-medium text-rose-700 dark:text-rose-400 mb-3">
                  {categoryError}
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {categories.map((cat) => {
                  const isCore = DEFAULT_CATEGORIES.includes(cat);
                  return (
                    <div
                      key={cat}
                      className="flex items-center justify-between px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50/70 dark:bg-slate-800/40"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {cat}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isCore ? 'Core Policy Category' : 'Custom Organization Category'}
                        </p>
                      </div>
                      {!isCore && currentUser.role === 'finance' && (
                        <button
                          type="button"
                          onClick={() => removeCategory(cat)}
                          aria-label={`Remove ${cat}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Mandatory Reason / Resolution Modal */}
      {modalState && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {modalState.type === 'reject' && 'Reject Expense Claim'}
              {modalState.type === 'correction' && 'Request Employee Correction'}
              {modalState.type === 'resolve_flag' && 'Resolve Policy / Anomaly Flag'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {modalState.expense.id} · {modalState.expense.merchant} ({fmt(modalState.expense.amountInINR)})
            </p>
            {modalState.flagTitle && (
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300 mt-2">
                Flag: {modalState.flagTitle}
              </p>
            )}

            <form onSubmit={handleModalSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {modalState.type === 'reject' && 'Mandatory Rejection Reason'}
                  {modalState.type === 'correction' && 'Correction Instructions for Employee'}
                  {modalState.type === 'resolve_flag' && 'Mandatory Flag Resolution Note'}
                </label>
                <textarea
                  rows={3}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Enter clear, auditable justification..."
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {modalError && (
                <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{modalError}</p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalState(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 text-xs font-medium text-white rounded-lg ${
                    modalState.type === 'reject'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {modalState.type === 'reject' && 'Confirm Rejection'}
                  {modalState.type === 'correction' && 'Send Back for Correction'}
                  {modalState.type === 'resolve_flag' && 'Save Resolution to Audit Log'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
