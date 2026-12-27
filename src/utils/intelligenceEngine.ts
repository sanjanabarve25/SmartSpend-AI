import {
  CurrencyCode,
  ExpenseCategory,
  ExpenseRecord,
  IncomeRecord,
  PolicyRule,
  SavingsGoal,
  SubscriptionItem,
} from '../types';
import { convertToINR, formatCurrency } from './currency';

export interface FraudAssessment {
  score: number; // 0 - 100
  level: 'Low' | 'Medium' | 'High';
  reasons: string[];
}

export interface ApprovalRecommendation {
  verdict: 'Approve' | 'Review' | 'Reject';
  confidence: number;
  summary: string;
  reasons: string[];
}

export interface ForecastCategoryRow {
  category: ExpenseCategory;
  lastMonthINR: number;
  averageINR: number;
  predictedINR: number;
  deltaPct: number;
}

export interface PredictiveForecastResult {
  nextMonthKey: string;
  nextMonthLabel: string;
  predictedTotalINR: number;
  lowBandINR: number;
  highBandINR: number;
  currentMonthINR: number;
  deltaPct: number;
  monthlySeries: Array<{
    month: string;
    actualINR?: number;
    forecastINR?: number;
    incomeINR?: number;
  }>;
  byCategory: ForecastCategoryRow[];
}

export interface BudgetRecommendationRow {
  category: ExpenseCategory;
  currentLimitINR: number;
  avgMonthlySpendINR: number;
  recommendedLimitINR: number;
  potentialMonthlySavingsINR: number;
  rationale: string;
}

export interface HealthScoreFactor {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  detail: string;
}

export interface FinancialHealthScoreResult {
  score: number;
  grade: 'Optimal' | 'Strong' | 'Fair' | 'Needs Attention';
  factors: HealthScoreFactor[];
  tips: string[];
}

export interface FinancialInsightCard {
  id: string;
  title: string;
  metric: string;
  description: string;
  tone: 'positive' | 'warning' | 'info';
}

export function computeReceiptFingerprint(params: {
  fileName?: string;
  fileSizeBytes?: number;
  merchant: string;
  date: string;
  totalAmount: number;
  billNumber?: string;
}): string {
  const normMerchant = params.merchant.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const normBill = (params.billNumber || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const sizeBucket = params.fileSizeBytes ? Math.round(params.fileSizeBytes / 1024) : 0;
  const seed = `${normMerchant}|${params.date}|${Math.round(params.totalAmount)}|${normBill}|${sizeBucket}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `phash-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function findDuplicateReceiptMatch(
  candidate: {
    id?: string;
    merchant: string;
    date: string;
    totalAmount: number;
    currency: CurrencyCode;
    receiptHash?: string;
    billNumber?: string;
  },
  existingExpenses: ExpenseRecord[]
): { match?: ExpenseRecord; matchType?: 'hash' | 'bill_number' | 'metadata_tuple' } {
  const amountInINR = convertToINR(candidate.totalAmount, candidate.currency);
  const normMerchant = candidate.merchant.trim().toLowerCase();
  const normBill = candidate.billNumber?.trim().toLowerCase();

  for (const exp of existingExpenses) {
    if (candidate.id && exp.id === candidate.id) continue;

    if (
      candidate.receiptHash &&
      exp.receipt?.receiptHash &&
      candidate.receiptHash === exp.receipt.receiptHash
    ) {
      return { match: exp, matchType: 'hash' };
    }

    const expBill = (exp.billNumber || exp.receipt?.billNumber || '').trim().toLowerCase();
    if (normBill && expBill && normBill === expBill) {
      return { match: exp, matchType: 'bill_number' };
    }

    const sameMerchant = exp.merchant.trim().toLowerCase() === normMerchant;
    const sameDate = exp.date === candidate.date;
    const closeAmount =
      amountInINR > 0 && Math.abs(exp.amountInINR - amountInINR) / amountInINR <= 0.02;

    if (sameMerchant && sameDate && closeAmount) {
      return { match: exp, matchType: 'metadata_tuple' };
    }
  }

  return {};
}

export function evaluateFraudRisk(
  expense: ExpenseRecord,
  allExpenses: ExpenseRecord[]
): FraudAssessment {
  let score = 8; // baseline clean score
  const reasons: string[] = [];

  const hasDuplicate = expense.flags.some((f) => f.type === 'duplicate' && !f.resolved);
  if (hasDuplicate) {
    score += 38;
    reasons.push('Matches a previously submitted receipt or identical merchant/amount/date claim.');
  }

  const hasMissingReceipt = expense.flags.some(
    (f) => f.type === 'missing_receipt' && !f.resolved
  );
  if (hasMissingReceipt) {
    score += 22;
    reasons.push('High-value claim submitted without mandatory supporting receipt.');
  }

  const hasLimitBreach = expense.flags.some(
    (f) => f.type === 'policy_limit' && !f.resolved
  );
  if (hasLimitBreach) {
    score += 14;
    reasons.push('Exceeds configured corporate policy cap.');
  }

  // OCR total divergence > 20%
  if (
    expense.aiExtractedOriginal &&
    expense.aiExtractedOriginal.totalAmount > 0 &&
    Math.abs(expense.totalAmount - expense.aiExtractedOriginal.totalAmount) /
      expense.aiExtractedOriginal.totalAmount >
      0.2
  ) {
    score += 24;
    reasons.push(
      `Manual edit diverged >20% from OCR extracted total (${formatCurrency(
        expense.aiExtractedOriginal.totalAmount,
        expense.aiExtractedOriginal.currency
      )}).`
    );
  }

  // Statistical outlier (> 2.5x category mean)
  const peers = allExpenses.filter(
    (e) => e.category === expense.category && e.id !== expense.id && e.status !== 'Rejected'
  );
  if (peers.length >= 2) {
    const mean = peers.reduce((s, e) => s + e.amountInINR, 0) / peers.length;
    if (mean > 0 && expense.amountInINR >= mean * 2.5) {
      score += 18;
      reasons.push(
        `Amount is ${(expense.amountInINR / mean).toFixed(1)}x the ${expense.category} baseline average.`
      );
    }
  }

  // Weekend / off-pattern timing
  const hasWeekendFlag = expense.flags.some(
    (f) => f.id === 'flag-anomaly-weekend' && !f.resolved
  );
  if (hasWeekendFlag) {
    score += 12;
    reasons.push('Weekend transaction timestamp outside standard corporate operating days.');
  }

  // Round-number high value heuristic (>= ₹2,000 divisible by 500 without itemized lines)
  if (
    expense.amountInINR >= 2000 &&
    expense.amountInINR % 500 === 0 &&
    expense.lineItems.length <= 1
  ) {
    score += 10;
    reasons.push('Exact round-number high claim without itemized receipt breakdown.');
  }

  const clamped = Math.min(98, Math.max(4, Math.round(score)));
  const level: FraudAssessment['level'] =
    clamped >= 70 ? 'High' : clamped >= 35 ? 'Medium' : 'Low';

  if (reasons.length === 0) {
    reasons.push('No duplicate, OCR-tampering, or statistical anomaly indicators detected.');
  }

  return { score: clamped, level, reasons };
}

export function computeApprovalRecommendation(
  expense: ExpenseRecord,
  allExpenses: ExpenseRecord[]
): ApprovalRecommendation {
  const fraud = evaluateFraudRisk(expense, allExpenses);
  const unresolvedFlags = expense.flags.filter((f) => !f.resolved);
  const hasDuplicate = unresolvedFlags.some((f) => f.type === 'duplicate');
  const hasMissingReceipt = unresolvedFlags.some((f) => f.type === 'missing_receipt');

  if (hasDuplicate && fraud.score >= 60) {
    return {
      verdict: 'Reject',
      confidence: 92,
      summary: 'Duplicate receipt risk detected alongside elevated risk score.',
      reasons: fraud.reasons.slice(0, 3),
    };
  }

  if (hasMissingReceipt && expense.amountInINR > 1000) {
    return {
      verdict: 'Reject',
      confidence: 88,
      summary: 'Mandatory receipt missing for claim well above policy threshold.',
      reasons: fraud.reasons.slice(0, 3),
    };
  }

  if (unresolvedFlags.length > 0 || fraud.level !== 'Low') {
    return {
      verdict: 'Review',
      confidence: 87,
      summary: `${unresolvedFlags.length} active flag(s) and ${fraud.level.toLowerCase()} risk (${fraud.score}/100) require manager verification.`,
      reasons: fraud.reasons.slice(0, 3),
    };
  }

  return {
    verdict: 'Approve',
    confidence: 95,
    summary: 'Verified receipt, compliant with policy caps, and low fraud risk.',
    reasons: [
      `Fraud risk score is low (${fraud.score}/100).`,
      'All policy thresholds and receipt requirements passed.',
    ],
  };
}

export function forecastNextMonthSpend(
  expenses: ExpenseRecord[],
  subscriptions: SubscriptionItem[],
  incomes: IncomeRecord[] = []
): PredictiveForecastResult {
  const valid = expenses.filter((e) => e.status !== 'Rejected');
  const byMonth = new Map<string, number>();
  for (const exp of valid) {
    const ym = exp.date.slice(0, 7);
    byMonth.set(ym, (byMonth.get(ym) ?? 0) + exp.amountInINR);
  }

  const incomeByMonth = new Map<string, number>();
  for (const inc of incomes) {
    const ym = inc.date.slice(0, 7);
    incomeByMonth.set(ym, (incomeByMonth.get(ym) ?? 0) + inc.amountINR);
  }

  const sortedMonths = Array.from(byMonth.keys()).sort();
  const latestYm = sortedMonths[sortedMonths.length - 1] ?? new Date().toISOString().slice(0, 7);
  const [ly, lm] = latestYm.split('-').map(Number);
  const nextDate = new Date(ly, lm, 1); // lm is 1-based so Date(ly, lm, 1) is next month
  const nextMonthKey = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const nextMonthLabel = `${monthNames[nextDate.getMonth()]} ${nextDate.getFullYear()}`;

  // Weighted moving average over trailing up to 3 months
  const recentKeys = sortedMonths.slice(-3);
  const weights = recentKeys.length === 3 ? [0.2, 0.3, 0.5] : recentKeys.length === 2 ? [0.35, 0.65] : [1];
  let weightedBase = 0;
  recentKeys.forEach((k, idx) => {
    weightedBase += (byMonth.get(k) ?? 0) * (weights[idx] ?? 1);
  });

  const recurringMonthlyINR = subscriptions
    .filter((s) => s.active)
    .reduce((sum, s) => {
      if (s.cadence === 'Annual') return sum + s.amountINR / 12;
      if (s.cadence === 'Quarterly') return sum + s.amountINR / 3;
      return sum + s.amountINR;
    }, 0);

  // Combine historical weighted spend + recurring baseline buffer (small 3% seasonal drift)
  const predictedTotalINR = Math.round(
    Math.max(recurringMonthlyINR, weightedBase * 0.92 + recurringMonthlyINR * 0.25)
  );
  const lowBandINR = Math.round(predictedTotalINR * 0.9);
  const highBandINR = Math.round(predictedTotalINR * 1.12);

  const currentMonthINR = Math.round(byMonth.get(latestYm) ?? 0);
  const deltaPct =
    currentMonthINR > 0
      ? Math.round(((predictedTotalINR - currentMonthINR) / currentMonthINR) * 1000) / 10
      : 0;

  // Per-category forecasts
  const categories = Array.from(new Set(valid.map((e) => e.category)));
  const monthCount = Math.max(1, sortedMonths.length);
  const byCategory: ForecastCategoryRow[] = categories
    .map((cat) => {
      const catAll = valid.filter((e) => e.category === cat);
      const lastMonthINR = catAll
        .filter((e) => e.date.startsWith(latestYm))
        .reduce((s, e) => s + e.amountInINR, 0);
      const averageINR = Math.round(
        catAll.reduce((s, e) => s + e.amountInINR, 0) / monthCount
      );
      const subForCat = subscriptions
        .filter((s) => s.active && s.category === cat)
        .reduce((s, item) => s + (item.cadence === 'Monthly' ? item.amountINR : item.amountINR / 12), 0);

      const predictedINR = Math.round(lastMonthINR * 0.55 + averageINR * 0.45 + subForCat * 0.15);
      const catDelta =
        lastMonthINR > 0
          ? Math.round(((predictedINR - lastMonthINR) / lastMonthINR) * 1000) / 10
          : 0;

      return {
        category: cat,
        lastMonthINR: Math.round(lastMonthINR),
        averageINR,
        predictedINR,
        deltaPct: catDelta,
      };
    })
    .sort((a, b) => b.predictedINR - a.predictedINR);

  const monthlySeries: PredictiveForecastResult['monthlySeries'] = sortedMonths.map((m) => ({
    month: m,
    actualINR: Math.round(byMonth.get(m) ?? 0),
    incomeINR: Math.round(incomeByMonth.get(m) ?? 0),
  }));

  if (monthlySeries.length > 0) {
    // Bridge last actual point into forecast line cleanly
    monthlySeries[monthlySeries.length - 1].forecastINR =
      monthlySeries[monthlySeries.length - 1].actualINR;
  }
  monthlySeries.push({
    month: `${nextMonthKey} (Est.)`,
    forecastINR: predictedTotalINR,
    incomeINR:
      incomes.filter((i) => i.isRecurring).reduce((s, i) => s + i.amountINR, 0) || undefined,
  });

  return {
    nextMonthKey,
    nextMonthLabel,
    predictedTotalINR,
    lowBandINR,
    highBandINR,
    currentMonthINR,
    deltaPct,
    monthlySeries,
    byCategory,
  };
}

export function generateBudgetRecommendations(
  categories: string[],
  expenses: ExpenseRecord[],
  policyRules: PolicyRule[],
  monthlyIncomeINR: number
): BudgetRecommendationRow[] {
  const valid = expenses.filter((e) => e.status !== 'Rejected');
  const uniqueMonths = Math.max(1, new Set(valid.map((e) => e.date.slice(0, 7))).size);

  return categories.map((cat) => {
    const rule = policyRules.find((r) => r.category === cat);
    const currentLimitINR =
      rule?.period === 'daily'
        ? (rule.limitAmountINR || 1000) * 5
        : (rule?.limitAmountINR || 5000) * 2;

    const totalCatSpend = valid
      .filter((e) => e.category === cat)
      .reduce((s, e) => s + e.amountInINR, 0);
    const avgMonthlySpendINR = Math.round(totalCatSpend / uniqueMonths);

    const isDiscretionary = cat === 'Food' || cat === 'Travel' || cat === 'Subscriptions';
    const rawRec =
      avgMonthlySpendINR > 0
        ? Math.round((avgMonthlySpendINR * (isDiscretionary ? 0.9 : 1.05)) / 100) * 100
        : Math.round(Math.min(currentLimitINR, monthlyIncomeINR * 0.12) / 100) * 100;

    const recommendedLimitINR = Math.max(1000, rawRec);
    const potentialMonthlySavingsINR = Math.max(
      0,
      avgMonthlySpendINR > recommendedLimitINR
        ? avgMonthlySpendINR - recommendedLimitINR
        : currentLimitINR - recommendedLimitINR
    );

    const rationale =
      avgMonthlySpendINR > currentLimitINR
        ? `Historical avg (${formatCurrency(avgMonthlySpendINR, 'INR')}) exceeds current target; recalibrate & trim discretionary spikes.`
        : isDiscretionary
        ? `Trimming 10% from ${cat} average frees ${formatCurrency(potentialMonthlySavingsINR, 'INR')}/mo for savings goals.`
        : `Aligned to stable ${uniqueMonths}-month ${cat} baseline with a 5% buffer.`;

    return {
      category: cat,
      currentLimitINR,
      avgMonthlySpendINR,
      recommendedLimitINR,
      potentialMonthlySavingsINR,
      rationale,
    };
  });
}

export function computeFinancialHealthScore(params: {
  expenses: ExpenseRecord[];
  incomes: IncomeRecord[];
  monthlyLimitINR: number;
  goals: SavingsGoal[];
  subscriptions: SubscriptionItem[];
}): FinancialHealthScoreResult {
  const { expenses, incomes, monthlyLimitINR, goals, subscriptions } = params;
  const activeExpenses = expenses.filter((e) => e.status !== 'Rejected');

  const months = Array.from(new Set(activeExpenses.map((e) => e.date.slice(0, 7)))).sort();
  const activeMonth = months[months.length - 1] ?? new Date().toISOString().slice(0, 7);

  const monthSpendINR = activeExpenses
    .filter((e) => e.date.startsWith(activeMonth))
    .reduce((s, e) => s + e.amountInINR, 0);

  const monthIncomeINR = incomes
    .filter((i) => i.date.startsWith(activeMonth) || i.isRecurring)
    .reduce((s, i) => s + i.amountINR, 0);

  // 1. Savings Rate (max 25)
  const effectiveIncome = monthIncomeINR > 0 ? monthIncomeINR : Math.max(monthlyLimitINR * 1.4, 50000);
  const savingsRatePct = Math.max(
    0,
    Math.round(((effectiveIncome - monthSpendINR) / effectiveIncome) * 100)
  );
  const savingsScore = Math.min(25, Math.round((savingsRatePct / 30) * 25));

  // 2. Budget Adherence (max 25)
  const limitRatio = monthlyLimitINR > 0 ? monthSpendINR / monthlyLimitINR : 0.7;
  const budgetScore =
    limitRatio <= 0.8
      ? 25
      : limitRatio <= 1
      ? Math.round(25 - (limitRatio - 0.8) * 35)
      : Math.max(6, Math.round(18 - (limitRatio - 1) * 30));

  // 3. Recurring Load Control (max 20)
  const recurringMonthlyINR = subscriptions
    .filter((s) => s.active)
    .reduce((sum, s) => sum + (s.cadence === 'Monthly' ? s.amountINR : s.amountINR / 12), 0);
  const recurringRatioPct = Math.round((recurringMonthlyINR / effectiveIncome) * 100);
  const recurringScore =
    recurringRatioPct <= 15 ? 20 : recurringRatioPct <= 30 ? 15 : Math.max(6, 20 - (recurringRatioPct - 15));

  // 4. Compliance & Anomaly Cleanliness (max 15)
  const cleanCount = activeExpenses.filter(
    (e) => e.flags.filter((f) => !f.resolved).length === 0
  ).length;
  const cleanRate = activeExpenses.length > 0 ? cleanCount / activeExpenses.length : 1;
  const complianceScore = Math.round(cleanRate * 15);

  // 5. Savings Goal Momentum (max 15)
  const avgGoalProgress =
    goals.length > 0
      ? goals.reduce(
          (s, g) => s + Math.min(1, g.targetAmountINR > 0 ? g.currentAmountINR / g.targetAmountINR : 0),
          0
        ) / goals.length
      : 0.5;
  const goalScore = Math.round(avgGoalProgress * 15);

  const totalScore = Math.min(
    100,
    Math.max(10, savingsScore + budgetScore + recurringScore + complianceScore + goalScore)
  );

  const grade: FinancialHealthScoreResult['grade'] =
    totalScore >= 85
      ? 'Optimal'
      : totalScore >= 70
      ? 'Strong'
      : totalScore >= 50
      ? 'Fair'
      : 'Needs Attention';

  const factors: HealthScoreFactor[] = [
    {
      id: 'f-savings',
      label: 'Savings Rate',
      score: savingsScore,
      maxScore: 25,
      detail: `${savingsRatePct}% net cash retained vs. monthly inflow`,
    },
    {
      id: 'f-budget',
      label: 'Budget Adherence',
      score: budgetScore,
      maxScore: 25,
      detail: `${Math.round(limitRatio * 100)}% of ${formatCurrency(monthlyLimitINR, 'INR')} monthly ceiling used`,
    },
    {
      id: 'f-recurring',
      label: 'Recurring Load',
      score: recurringScore,
      maxScore: 20,
      detail: `${recurringRatioPct}% committed to active subscriptions & bills`,
    },
    {
      id: 'f-clean',
      label: 'Policy & Fraud Cleanliness',
      score: complianceScore,
      maxScore: 15,
      detail: `${Math.round(cleanRate * 100)}% transactions free of unresolved flags`,
    },
    {
      id: 'f-goals',
      label: 'Goal Momentum',
      score: goalScore,
      maxScore: 15,
      detail: `${Math.round(avgGoalProgress * 100)}% average completion across ${goals.length} goal(s)`,
    },
  ];

  const tips: string[] = [];
  if (budgetScore < 20) {
    tips.push(
      `Current month spend is near your ${formatCurrency(monthlyLimitINR, 'INR')} limit—pause non-essential dining or supplies.`
    );
  }
  if (complianceScore < 13) {
    tips.push('Resolve flagged policy/duplicate alerts in Approvals or Claims Inspector to boost compliance score.');
  }
  if (goalScore < 11) {
    tips.push('Automate a monthly transfer toward your top-priority Savings Goal to build momentum.');
  }
  if (recurringRatioPct > 18) {
    tips.push('Audit active subscriptions in Analytics & Reports to cancel underused recurring plans.');
  }
  if (tips.length === 0) {
    tips.push('Strong cash-flow discipline—consider increasing your Emergency Fund savings target by 5%.');
  }

  return { score: totalScore, grade, factors, tips: tips.slice(0, 3) };
}

export function generateFinancialInsights(params: {
  expenses: ExpenseRecord[];
  subscriptions: SubscriptionItem[];
  monthlyLimitINR: number;
  incomes: IncomeRecord[];
}): FinancialInsightCard[] {
  const { expenses, subscriptions, monthlyLimitINR, incomes } = params;
  const active = expenses.filter((e) => e.status !== 'Rejected');
  const totalSpend = active.reduce((s, e) => s + e.amountInINR, 0);

  const weekendSpend = active
    .filter((e) => {
      const [y, m, d] = e.date.split('-').map(Number);
      if (!y || !m || !d) return false;
      const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      return day === 0 || day === 6;
    })
    .reduce((s, e) => s + e.amountInINR, 0);

  const weekendShare = totalSpend > 0 ? Math.round((weekendSpend / totalSpend) * 100) : 0;

  const catTotals = new Map<string, number>();
  for (const e of active) {
    catTotals.set(e.category, (catTotals.get(e.category) ?? 0) + e.amountInINR);
  }
  const topCat = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1])[0];

  const recurringAnnual = subscriptions
    .filter((s) => s.active)
    .reduce((sum, s) => sum + (s.cadence === 'Monthly' ? s.amountINR * 12 : s.amountINR), 0);

  const flaggedCount = active.filter((e) => e.flags.some((f) => !f.resolved)).length;
  const monthlyIncome = incomes.filter((i) => i.isRecurring).reduce((s, i) => s + i.amountINR, 0);

  return [
    {
      id: 'ins-top-cat',
      title: topCat ? `${topCat[0]} Leads Total Outflow` : 'Balanced Category Mix',
      metric: topCat ? formatCurrency(topCat[1], 'INR') : '₹0.00',
      description: topCat
        ? `${topCat[0]} accounts for ${Math.round((topCat[1] / Math.max(1, totalSpend)) * 100)}% of tracked spend. Applying a 10% cap saves ${formatCurrency(topCat[1] * 0.1, 'INR')}.`
        : 'Add more transactions to surface category dominance.',
      tone: 'info',
    },
    {
      id: 'ins-weekend',
      title: 'Weekend Spending Pattern',
      metric: `${weekendShare}% on Sat/Sun`,
      description:
        weekendShare > 25
          ? 'High weekend expenditure detected—review discretionary dining and hotel charges.'
          : 'Weekend spending stays well within healthy bounds.',
      tone: weekendShare > 25 ? 'warning' : 'positive',
    },
    {
      id: 'ins-subs',
      title: 'Annualized Recurring Commitment',
      metric: formatCurrency(recurringAnnual, 'INR') + '/yr',
      description: `${subscriptions.filter((s) => s.active).length} active subscriptions & recurring bills tracked against your ${formatCurrency(monthlyLimitINR, 'INR')} monthly ceiling.`,
      tone: 'info',
    },
    {
      id: 'ins-risk-surplus',
      title: flaggedCount > 0 ? 'Unresolved Compliance Alerts' : 'Monthly Cash-Flow Headroom',
      metric:
        flaggedCount > 0
          ? `${flaggedCount} Alert${flaggedCount > 1 ? 's' : ''}`
          : monthlyIncome > 0
          ? `${formatCurrency(Math.max(0, monthlyIncome - monthlyLimitINR), 'INR')} buffer`
          : '100% Clean',
      description:
        flaggedCount > 0
          ? 'Resolving policy, duplicate, or anomaly alerts prevents payout delays and fraud leakage.'
          : 'All claims are clean and recurring income comfortably covers your monthly spending limit.',
      tone: flaggedCount > 0 ? 'warning' : 'positive',
    },
  ];
}
