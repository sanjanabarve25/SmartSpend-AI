import {
  CurrencyCode,
  ExpenseCategory,
  ExpenseRecord,
  LineItem,
  PolicyFlag,
  PolicyRule,
} from '../types';
import { convertToINR, formatCurrency } from './currency';
import { findDuplicateReceiptMatch } from './intelligenceEngine';

interface EvaluationInput {
  id?: string;
  employeeId?: string;
  merchant: string;
  date: string;
  totalAmount: number;
  currency: CurrencyCode;
  category: ExpenseCategory;
  hasReceipt: boolean;
  receiptHash?: string;
  billNumber?: string;
  lineItems?: LineItem[];
}

export interface LineItemSplitSummary {
  grossTotal: number;
  reimbursableTotal: number;
  nonReimbursableTotal: number;
  categoryTotals: Array<{ category: ExpenseCategory; total: number }>;
  hasPersonalItems: boolean;
  isMultiCategory: boolean;
}

export function computeLineItemTotals(
  lineItems: LineItem[] | undefined,
  fallbackTotal: number,
  defaultCategory: ExpenseCategory
): LineItemSplitSummary {
  if (!lineItems || lineItems.length === 0) {
    return {
      grossTotal: fallbackTotal,
      reimbursableTotal: fallbackTotal,
      nonReimbursableTotal: 0,
      categoryTotals: [{ category: defaultCategory, total: fallbackTotal }],
      hasPersonalItems: false,
      isMultiCategory: false,
    };
  }

  let grossTotal = 0;
  let reimbursableTotal = 0;
  let nonReimbursableTotal = 0;
  const catMap = new Map<ExpenseCategory, number>();
  let hasPersonalItems = false;

  for (const item of lineItems) {
    const itemTotal = Number(item.total) || 0;
    grossTotal += itemTotal;
    if (item.reimbursable === false) {
      hasPersonalItems = true;
      nonReimbursableTotal += itemTotal;
    } else {
      reimbursableTotal += itemTotal;
      const cat = item.category ?? defaultCategory;
      catMap.set(cat, (catMap.get(cat) ?? 0) + itemTotal);
    }
  }

  const categoryTotals = Array.from(catMap.entries())
    .map(([category, total]) => ({
      category,
      total: Math.round(total * 100) / 100,
    }))
    .sort((a, b) => b.total - a.total);

  return {
    grossTotal: Math.round(grossTotal * 100) / 100,
    reimbursableTotal: Math.round(reimbursableTotal * 100) / 100,
    nonReimbursableTotal: Math.round(nonReimbursableTotal * 100) / 100,
    categoryTotals,
    hasPersonalItems,
    isMultiCategory: categoryTotals.length > 1,
  };
}

export interface PolicyBudgetImpact {
  ruleName: string;
  periodLabel: string;
  limitINR: number;
  spentBeforeINR: number;
  currentClaimINR: number;
  projectedTotalINR: number;
  remainingAfterINR: number;
  excessINR: number;
  percentUsedAfter: number;
  receiptThresholdINR: number;
  receiptRequired: boolean;
  hasReceipt: boolean;
}

export function computePolicyBudgetImpact(
  candidate: EvaluationInput,
  existingExpenses: ExpenseRecord[],
  rules: PolicyRule[]
): PolicyBudgetImpact {
  const currentClaimINR = convertToINR(candidate.totalAmount, candidate.currency);
  const categoryRule = rules.find(
    (r) => r.category === candidate.category && r.enabled
  );
  const receiptRule = rules.find(
    (r) => r.id === 'rule-receipt-mandatory' && r.enabled
  );

  const limitINR = categoryRule?.limitAmountINR ?? 5000;
  const period = categoryRule?.period ?? 'per_claim';

  let spentBeforeINR = 0;
  if (period === 'daily' && candidate.date) {
    spentBeforeINR = existingExpenses
      .filter(
        (e) =>
          (!candidate.id || e.id !== candidate.id) &&
          (!candidate.employeeId || e.employeeId === candidate.employeeId) &&
          e.category === candidate.category &&
          e.date === candidate.date &&
          e.status !== 'Rejected'
      )
      .reduce((sum, e) => sum + e.amountInINR, 0);
  }

  const projectedTotalINR = Math.round((spentBeforeINR + currentClaimINR) * 100) / 100;
  const remainingAfterINR = Math.max(0, Math.round((limitINR - projectedTotalINR) * 100) / 100);
  const excessINR = Math.max(0, Math.round((projectedTotalINR - limitINR) * 100) / 100);
  const percentUsedAfter = limitINR > 0 ? Math.min(200, Math.round((projectedTotalINR / limitINR) * 100)) : 0;

  const receiptThresholdINR = receiptRule?.limitAmountINR ?? 500;
  const receiptRequired = Boolean(receiptRule && currentClaimINR > receiptThresholdINR);

  return {
    ruleName: categoryRule?.name ?? `${candidate.category} Guideline`,
    periodLabel: period.replace('_', ' '),
    limitINR,
    spentBeforeINR,
    currentClaimINR,
    projectedTotalINR,
    remainingAfterINR,
    excessINR,
    percentUsedAfter,
    receiptThresholdINR,
    receiptRequired,
    hasReceipt: candidate.hasReceipt,
  };
}

export function evaluateExpensePolicies(
  candidate: EvaluationInput,
  existingExpenses: ExpenseRecord[],
  rules: PolicyRule[],
  existingFlags: PolicyFlag[] = []
): PolicyFlag[] {
  const flags: PolicyFlag[] = [];
  const amountInINR = convertToINR(candidate.totalAmount, candidate.currency);

  const preserveResolution = (flagId: string): Partial<PolicyFlag> => {
    const prev = existingFlags.find((f) => f.id === flagId);
    if (prev?.resolved) {
      return {
        resolved: true,
        resolutionNote: prev.resolutionNote,
        resolvedBy: prev.resolvedBy,
        resolvedAt: prev.resolvedAt,
      };
    }
    return { resolved: false };
  };

  // 1. Receipt mandatory threshold check
  const receiptRule = rules.find((r) => r.id === 'rule-receipt-mandatory' && r.enabled);
  if (receiptRule && !candidate.hasReceipt && amountInINR > receiptRule.limitAmountINR) {
    const id = 'flag-missing-receipt';
    flags.push({
      id,
      type: 'missing_receipt',
      severity: 'violation',
      title: 'Receipt Mandatory Threshold Exceeded',
      reason: `Expense of ${formatCurrency(amountInINR, 'INR')} exceeds the ${formatCurrency(
        receiptRule.limitAmountINR,
        'INR'
      )} no-receipt threshold by ${formatCurrency(
        amountInINR - receiptRule.limitAmountINR,
        'INR'
      )}. Supporting receipt attachment is required by policy.`,
      resolved: false,
      ...preserveResolution(id),
    });
  }

  // 2. Category policy limits (checking reimbursable amount / split category totals)
  const categoryRule = rules.find(
    (r) => r.category === candidate.category && r.enabled
  );
  if (categoryRule && amountInINR > categoryRule.limitAmountINR) {
    const excess = amountInINR - categoryRule.limitAmountINR;
    const id = `flag-limit-${candidate.category.toLowerCase().replace(/\s+/g, '-')}`;
    flags.push({
      id,
      type: 'policy_limit',
      severity: 'violation',
      title: `${categoryRule.name} Exceeded`,
      reason: `${candidate.category} claim of ${formatCurrency(
        amountInINR,
        'INR'
      )} exceeds the configured ${categoryRule.period.replace('_', ' ')} cap of ${formatCurrency(
        categoryRule.limitAmountINR,
        'INR'
      )} by ${formatCurrency(excess, 'INR')}.`,
      resolved: false,
      ...preserveResolution(id),
    });
  }

  // 3. Duplicate detection (receipt hash, bill number, or merchant + date + amount tuple)
  const dupResult = findDuplicateReceiptMatch(
    {
      id: candidate.id,
      merchant: candidate.merchant,
      date: candidate.date,
      totalAmount: candidate.totalAmount,
      currency: candidate.currency,
      receiptHash: candidate.receiptHash,
      billNumber: candidate.billNumber,
    },
    existingExpenses
  );

  if (dupResult.match) {
    const duplicateMatch = dupResult.match;
    const matchLabel =
      dupResult.matchType === 'hash'
        ? 'matching receipt file fingerprint'
        : dupResult.matchType === 'bill_number'
        ? 'identical bill/invoice number'
        : 'matching merchant, date, and amount';
    const id = 'flag-duplicate-claim';
    flags.push({
      id,
      type: 'duplicate',
      severity: 'violation',
      title: 'Potential Duplicate Receipt Detected',
      reason: `Detected ${matchLabel} with existing claim ${duplicateMatch.id} (${duplicateMatch.merchant} on ${duplicateMatch.date} for ${formatCurrency(
        duplicateMatch.amountInINR,
        'INR'
      )} submitted by ${duplicateMatch.employeeName}).`,
      matchedExpenseId: duplicateMatch.id,
      resolved: false,
      ...preserveResolution(id),
    });
  }

  // 4. Anomaly detection: Weekend spend
  if (candidate.date) {
    const [y, m, d] = candidate.date.split('-').map(Number);
    if (y && m && d) {
      const parsedDate = new Date(Date.UTC(y, m - 1, d));
      const dayOfWeek = parsedDate.getUTCDay();
      if (dayOfWeek === 0 || dayOfWeek === 6) {
        const dayName = dayOfWeek === 0 ? 'Sunday' : 'Saturday';
        const id = 'flag-anomaly-weekend';
        flags.push({
          id,
          type: 'anomaly',
          severity: 'warning',
          title: 'Weekend Spend Anomaly',
          reason: `Transaction occurred on a ${dayName} (${candidate.date}), outside standard weekday corporate activity.`,
          resolved: false,
          ...preserveResolution(id),
        });
      }
    }
  }

  // 5. Anomaly detection: > 3x category historical average
  const peerExpenses = existingExpenses.filter(
    (e) => e.category === candidate.category && (!candidate.id || e.id !== candidate.id)
  );
  if (peerExpenses.length >= 2) {
    const avg =
      peerExpenses.reduce((sum, item) => sum + item.amountInINR, 0) / peerExpenses.length;
    if (avg > 0 && amountInINR >= avg * 3) {
      const id = 'flag-anomaly-spike';
      flags.push({
        id,
        type: 'anomaly',
        severity: 'warning',
        title: 'Unusual Spend Spike (3x+ Category Average)',
        reason: `Amount (${formatCurrency(amountInINR, 'INR')}) is ${(
          amountInINR / avg
        ).toFixed(1)}x higher than the ${candidate.category} category average of ${formatCurrency(
          avg,
          'INR'
        )}.`,
        resolved: false,
        ...preserveResolution(id),
      });
    }
  }

  return flags;
}

export interface RiskSignal {
  id: string;
  label: string;
  tone: 'danger' | 'warning' | 'info' | 'neutral';
  isHighAttention: boolean;
}

export function computeClaimRiskSignals(
  expense: ExpenseRecord,
  allExpenses: ExpenseRecord[]
): RiskSignal[] {
  const signals: RiskSignal[] = [];

  const hasDuplicate = expense.flags.some((f) => f.type === 'duplicate' && !f.resolved);
  const hasLimitOrReceipt = expense.flags.some(
    (f) => (f.type === 'policy_limit' || f.type === 'missing_receipt') && !f.resolved
  );
  const hasAnomaly = expense.flags.some((f) => f.type === 'anomaly' && !f.resolved);

  if (hasDuplicate) {
    signals.push({
      id: 'sig-dup',
      label: 'Potential Duplicate Warning',
      tone: 'danger',
      isHighAttention: true,
    });
  }

  if (hasLimitOrReceipt) {
    signals.push({
      id: 'sig-limit',
      label: 'Policy Limit Warning',
      tone: 'danger',
      isHighAttention: true,
    });
  }

  if (hasAnomaly) {
    signals.push({
      id: 'sig-anom',
      label: 'Spend / Timing Anomaly',
      tone: 'warning',
      isHighAttention: true,
    });
  }

  // Check if OCR had low confidence (<85%) and was verified by user
  if (expense.confidence) {
    const lowScores = Object.values(expense.confidence).some((score) => score < 85);
    if (lowScores) {
      signals.push({
        id: 'sig-ocr',
        label: 'Low OCR Confidence Resolved',
        tone: 'warning',
        isHighAttention: true,
      });
    }
  }

  // First-Time Merchant check (no earlier claims with same merchant)
  const normMerchant = expense.merchant.trim().toLowerCase();
  const priorClaimsWithMerchant = allExpenses.filter(
    (other) =>
      other.id !== expense.id &&
      other.merchant.trim().toLowerCase() === normMerchant &&
      other.date <= expense.date
  );
  if (priorClaimsWithMerchant.length === 0) {
    signals.push({
      id: 'sig-first-merchant',
      label: 'First-Time Merchant',
      tone: 'info',
      isHighAttention: false,
    });
  }

  // Personal deduction or split receipt check
  if ((expense.nonReimbursableAmount ?? 0) > 0) {
    signals.push({
      id: 'sig-split',
      label: 'Personal Items Excluded',
      tone: 'info',
      isHighAttention: false,
    });
  }

  if (signals.length === 0) {
    signals.push({
      id: 'sig-clean',
      label: 'Routine / Verified Clean',
      tone: 'neutral',
      isHighAttention: false,
    });
  }

  return signals;
}
