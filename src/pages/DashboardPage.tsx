import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CalendarClock,
  ChevronRight,
  Download,
  FileDown,
  Filter,
  HeartPulse,
  Mic,
  Plus,
  Printer,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { ExpenseCategory } from '../types';
import { convertFromINR, formatCurrency } from '../utils/currency';
import { downloadExpensesCsv } from '../utils/csvExport';
import { downloadMonthlyPdfReport } from '../utils/pdfReport';
import {
  computeFinancialHealthScore,
  evaluateFraudRisk,
  forecastNextMonthSpend,
} from '../utils/intelligenceEngine';
import { StatusBadge } from '../components/StatusBadge';
import { PrintReportModal } from '../components/PrintReportModal';
import { PolicyGuardrailsStrip } from '../components/PolicyGuardrailsStrip';

const CHART_COLORS = ['#4f46e5', '#0f766e', '#d97706', '#0284c7', '#64748b', '#9333ea', '#e11d48'];

export const DashboardPage: React.FC = () => {
  const {
    currentUser,
    visibleExpenses,
    visibleIncomes,
    visibleGoals,
    visibleSubscriptions,
    monthlyLimitINR,
    policyRules,
    categories,
    auditLogs,
    displayCurrency,
    setActiveView,
    openAddExpense,
    setSelectedExpenseId,
    approveExpense,
  } = useApp();

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [merchantFilter, setMerchantFilter] = useState('');
  const [timeframe, setTimeframe] = useState<'6M' | 'YTD' | 'All'>('6M');
  const [printOpen, setPrintOpen] = useState(false);

  const fmt = (inr: number) =>
    formatCurrency(convertFromINR(inr, displayCurrency), displayCurrency);

  const hasFilters = Boolean(dateFrom || dateTo || merchantFilter.trim());

  const filteredExpenses = useMemo(() => {
    const q = merchantFilter.trim().toLowerCase();
    return visibleExpenses.filter((exp) => {
      if (dateFrom && exp.date < dateFrom) return false;
      if (dateTo && exp.date > dateTo) return false;
      if (q && !exp.merchant.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [visibleExpenses, dateFrom, dateTo, merchantFilter]);

  const needsAttentionClaims = useMemo(() => {
    return visibleExpenses
      .filter(
        (exp) =>
          exp.status === 'Correction Requested' ||
          exp.status === 'Rejected' ||
          exp.flags.some((f) => !f.resolved)
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [visibleExpenses]);

  const forecast = useMemo(
    () => forecastNextMonthSpend(filteredExpenses, visibleSubscriptions, visibleIncomes),
    [filteredExpenses, visibleSubscriptions, visibleIncomes]
  );

  const healthScore = useMemo(
    () =>
      computeFinancialHealthScore({
        expenses: filteredExpenses,
        incomes: visibleIncomes,
        monthlyLimitINR,
        goals: visibleGoals,
        subscriptions: visibleSubscriptions,
      }),
    [filteredExpenses, visibleIncomes, monthlyLimitINR, visibleGoals, visibleSubscriptions]
  );

  const stats = useMemo(() => {
    const totalINR = filteredExpenses.reduce((s, e) => s + e.amountInINR, 0);
    const months = Array.from(new Set(filteredExpenses.map((e) => e.date.slice(0, 7)))).sort();
    const latestMonth = months[months.length - 1] ?? '2026-12';
    const prevMonth = months[months.length - 2];

    const monthINR = filteredExpenses
      .filter((e) => e.date.startsWith(latestMonth) && e.status !== 'Rejected')
      .reduce((s, e) => s + e.amountInINR, 0);
    const prevMonthINR = prevMonth
      ? filteredExpenses
          .filter((e) => e.date.startsWith(prevMonth) && e.status !== 'Rejected')
          .reduce((s, e) => s + e.amountInINR, 0)
      : 0;

    const momPct =
      prevMonthINR > 0 ? Math.round(((monthINR - prevMonthINR) / prevMonthINR) * 1000) / 10 : 0;

    const monthlyIncomeINR = visibleIncomes
      .filter((i) => i.date.startsWith(latestMonth) || i.isRecurring)
      .reduce((s, i) => s + i.amountINR, 0);

    const pendingCount = filteredExpenses.filter(
      (e) => e.status === 'Pending Approval' || e.status === 'Submitted'
    ).length;
    const pendingINR = filteredExpenses
      .filter((e) => e.status === 'Pending Approval' || e.status === 'Submitted')
      .reduce((s, e) => s + e.amountInINR, 0);

    const budgetRemainingINR = Math.max(0, monthlyLimitINR - monthINR);
    const budgetUsedPct =
      monthlyLimitINR > 0 ? Math.round((monthINR / monthlyLimitINR) * 100) : 0;

    const cleanCount = filteredExpenses.filter((e) => e.flags.length === 0).length;
    const complianceRate =
      filteredExpenses.length > 0
        ? Math.round((cleanCount / filteredExpenses.length) * 100)
        : 100;

    return {
      totalINR,
      latestMonth,
      monthINR,
      momPct,
      monthlyIncomeINR,
      budgetRemainingINR,
      budgetUsedPct,
      pendingCount,
      pendingINR,
      complianceRate,
    };
  }, [filteredExpenses, visibleIncomes, monthlyLimitINR]);

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const exp of filteredExpenses) {
      if (exp.status === 'Rejected') continue;
      map.set(exp.category, (map.get(exp.category) ?? 0) + exp.amountInINR);
    }
    const sumINR = Array.from(map.values()).reduce((s, v) => s + v, 0);
    return Array.from(map.entries())
      .map(([name, valueINR]) => ({
        name,
        value: convertFromINR(valueINR, displayCurrency),
        pct: sumINR > 0 ? Math.round((valueINR / sumINR) * 100) : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [filteredExpenses, displayCurrency]);

  const trendSeries = useMemo(() => {
    const base = forecast.monthlySeries.map((pt) => ({
      month: pt.month,
      actual:
        pt.actualINR !== undefined
          ? convertFromINR(pt.actualINR, displayCurrency)
          : undefined,
      forecast:
        pt.forecastINR !== undefined
          ? convertFromINR(pt.forecastINR, displayCurrency)
          : undefined,
      income:
        pt.incomeINR !== undefined && pt.incomeINR > 0
          ? convertFromINR(pt.incomeINR, displayCurrency)
          : undefined,
    }));

    if (timeframe === '6M') return base.slice(-7);
    if (timeframe === 'YTD') return base.filter((b) => b.month.startsWith('2026') || b.month.includes('Est.'));
    return base;
  }, [forecast.monthlySeries, displayCurrency, timeframe]);

  const budgetVsActuals = useMemo(() => {
    const claimCountMultiplier =
      currentUser.role === 'employee' || currentUser.role === 'personal' ? 1 : 2;
    return categories.map((cat: ExpenseCategory) => {
      const catExpenses = filteredExpenses.filter(
        (e) => e.category === cat && e.status !== 'Rejected'
      );
      const actualINR = catExpenses.reduce((s, e) => s + e.amountInINR, 0);
      const rule = policyRules.find((r) => r.category === cat && r.enabled);
      const baseLimit = rule?.limitAmountINR ?? 5000;
      const budgetINR =
        (rule?.period === 'daily' ? baseLimit * 5 : baseLimit * 2) *
        claimCountMultiplier;
      const burnPct = budgetINR > 0 ? Math.round((actualINR / budgetINR) * 100) : 0;
      const varianceINR = budgetINR - actualINR;

      return {
        category: cat,
        actualINR,
        budgetINR,
        varianceINR,
        claimCount: catExpenses.length,
        burnPct,
      };
    });
  }, [categories, filteredExpenses, policyRules, currentUser.role]);

  const recentExpenses = useMemo(
    () =>
      [...filteredExpenses]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 7),
    [filteredExpenses]
  );

  const upcomingSubs = useMemo(
    () =>
      visibleSubscriptions
        .filter((s) => s.active)
        .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
        .slice(0, 3),
    [visibleSubscriptions]
  );

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {currentUser.role === 'personal' && `Personal Finance Hub · ${currentUser.name}`}
            {currentUser.role === 'employee' && `Welcome back, ${currentUser.name}`}
            {currentUser.role === 'manager' && 'Manager Overview & Team Spend'}
            {currentUser.role === 'finance' && 'Finance Command Center'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {currentUser.role === 'personal' &&
              'Predictive cash flow, monthly spending limits, savings goals, and smart alerts'}
            {currentUser.role === 'employee' &&
              `${currentUser.department} · Expense tracking, OCR & voice entry, and reimbursement status`}
            {currentUser.role === 'manager' &&
              'Monitor team claims, AI approval recommendations, and department budgets'}
            {currentUser.role === 'finance' &&
              'Organization-wide expenditure, AI fraud defense, payouts, and audit governance'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openAddExpense('voice')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Mic className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Voice Entry
          </button>
          <button
            type="button"
            onClick={() => downloadExpensesCsv(filteredExpenses)}
            disabled={filteredExpenses.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() =>
              downloadMonthlyPdfReport({
                title: `${currentUser.name} Monthly Report`,
                generatedBy: currentUser.name,
                periodLabel: dateFrom || dateTo ? `${dateFrom || 'Start'} to ${dateTo || 'Present'}` : 'All Dates',
                currency: displayCurrency,
                expenses: filteredExpenses,
                healthScore: healthScore.score,
                predictedNextMonthINR: forecast.predictedTotalINR,
              })
            }
            disabled={filteredExpenses.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            PDF Report
          </button>
          <button
            type="button"
            onClick={() => setPrintOpen(true)}
            disabled={filteredExpenses.length === 0}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
          <button
            type="button"
            onClick={() => openAddExpense('ocr')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Upload Receipt
          </button>
        </div>
      </div>

      {/* Needs Attention Callout Banner */}
      {needsAttentionClaims.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900/60 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Needs Attention ·{' '}
                <span className="font-mono tabular-nums text-amber-900 dark:text-amber-300">
                  {needsAttentionClaims.length}
                </span>{' '}
                item{needsAttentionClaims.length === 1 ? '' : 's'} with policy, duplicate, or correction alerts
              </p>
              <p className="text-xs text-amber-900/90 dark:text-amber-200/80 mt-0.5">
                Inspect flagged transactions or resolve requested corrections to keep workflows clean.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {needsAttentionClaims.slice(0, 3).map((claim) => {
              const flagCount = claim.flags.filter((f) => !f.resolved).length;
              const tagText =
                claim.status === 'Correction Requested'
                  ? 'Correction'
                  : flagCount > 0
                  ? `${flagCount} Flag${flagCount > 1 ? 's' : ''}`
                  : claim.status;

              return (
                <button
                  key={claim.id}
                  type="button"
                  onClick={() => setSelectedExpenseId(claim.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 hover:bg-amber-100/50 text-slate-900 dark:text-slate-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  <span className="font-semibold">{claim.merchant}</span>
                  <span className="text-amber-800 dark:text-amber-300 font-mono tabular-nums">
                    ({tagText})
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Policy / Limit Guardrails Strip */}
      <PolicyGuardrailsStrip />

      {/* 4-Column KPI Summary Strip (Reference Dashboard Layout) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total Expenses */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-5 transition-colors">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Expenses ({stats.latestMonth})
            </p>
            <span
              className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded ${
                stats.momPct <= 0
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
              }`}
            >
              {stats.momPct >= 0 ? `+${stats.momPct}%` : `${stats.momPct}%`} MoM
            </span>
          </div>
          <p className="text-2xl font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-2">
            {fmt(stats.totalINR)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Latest month: {fmt(stats.monthINR)} ({filteredExpenses.length} records)
          </p>
        </div>

        {/* Card 2: Income (Personal) or Budget / Pending (Corporate) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-5 transition-colors">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {currentUser.role === 'personal'
                ? 'Monthly Income & Limit'
                : 'Budget Headroom / Pending'}
            </p>
            <button
              type="button"
              onClick={() => setActiveView('budgets')}
              className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Manage
            </button>
          </div>
          {currentUser.role === 'personal' ? (
            <>
              <p className="text-2xl font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-2">
                {fmt(stats.monthlyIncomeINR)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                Limit left: {fmt(stats.budgetRemainingINR)} ({stats.budgetUsedPct}% used)
              </p>
            </>
          ) : (
            <>
              <p className="text-2xl font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-2">
                {fmt(stats.pendingINR)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {stats.pendingCount} pending · {fmt(stats.budgetRemainingINR)} limit left
              </p>
            </>
          )}
        </div>

        {/* Card 3: Financial Health Score */}
        <button
          type="button"
          onClick={() => setActiveView('insights')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
              <HeartPulse className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Financial Health Score
            </p>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
              {healthScore.grade}
            </span>
          </div>
          <p className="text-2xl font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-2">
            {healthScore.score}
            <span className="text-sm font-normal text-slate-400"> / 100</span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
            {healthScore.tips[0]}
          </p>
        </button>

        {/* Card 4: Next Month Predictive Forecast + Alerts */}
        <button
          type="button"
          onClick={() => setActiveView('insights')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Forecast ({forecast.nextMonthLabel})
            </p>
            <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {needsAttentionClaims.length} alert{needsAttentionClaims.length === 1 ? '' : 's'}
            </span>
          </div>
          <p className="text-2xl font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-2">
            {fmt(forecast.predictedTotalINR)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Band: {fmt(forecast.lowBandINR)} – {fmt(forecast.highBandINR)}
          </p>
        </button>
      </div>

      {/* Live Date-Range & Merchant Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
          <Filter className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>Scope Filter</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
          <input
            type="text"
            aria-label="Filter dashboard by merchant"
            value={merchantFilter}
            onChange={(e) => setMerchantFilter(e.target.value)}
            placeholder="Filter by merchant (e.g., Taj Cafe, IndiGo)..."
            className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">From</span>
            <input
              type="date"
              aria-label="Filter from date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">To</span>
            <input
              type="date"
              aria-label="Filter to date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {filteredExpenses.length}/{visibleExpenses.length} claims
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
                setMerchantFilter('');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Middle Charts Row: ~35% Category Breakdown Donut + ~65% Expense Trends & Forecast */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Category Breakdown
            </h2>
            <button
              type="button"
              onClick={() => setActiveView('budgets')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Budgets
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
            Spend share across active categories
          </p>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={2}
                >
                  {categoryData.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val: unknown) =>
                    formatCurrency(Number(val) || 0, displayCurrency)
                  }
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 space-y-1.5 flex-1">
            {categoryData.slice(0, 5).map((cat, idx) => (
              <div key={cat.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300 truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  <span className="truncate">{cat.name}</span>
                </span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 shrink-0">
                  {formatCurrency(cat.value, displayCurrency)} · {cat.pct}%
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Expense Trends & Predictive Forecast
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Historical outflow ({displayCurrency}) with dashed AI projection for {forecast.nextMonthLabel}
              </p>
            </div>
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 text-xs">
              {(['6M', 'YTD', 'All'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    timeframe === tf
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trendSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(val: unknown, name: unknown) => [
                    formatCurrency(Number(val) || 0, displayCurrency),
                    String(name) === 'actual'
                      ? 'Actual Spend'
                      : String(name) === 'forecast'
                      ? 'AI Forecast'
                      : 'Income',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="actual"
                  stroke="#4f46e5"
                  fill="#4f46e5"
                  fillOpacity={0.12}
                  strokeWidth={2.5}
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="forecast"
                  stroke="#0f766e"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  dot={{ r: 4, fill: '#0f766e' }}
                />
                {currentUser.role === 'personal' && (
                  <Line
                    type="monotone"
                    dataKey="income"
                    stroke="#0284c7"
                    strokeWidth={1.75}
                    dot={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2.5">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-indigo-600 inline-block" /> Actual Spend
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-teal-700 inline-block" /> AI Forecast ({forecast.nextMonthLabel})
              </span>
              {currentUser.role === 'personal' && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-sky-600 inline-block" /> Recorded Income
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveView('analytics')}
              className="font-medium text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1 hover:underline"
            >
              Deep Analytics <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Category Budget vs Actuals Compact Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Category Budget Tracking
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Filtered category burn tracked against configured targets
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('budgets')}
            className="text-xs font-medium text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1 hover:underline"
          >
            AI Budget Recommendations <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {budgetVsActuals.slice(0, 4).map((row) => {
            const isOver = row.burnPct > 100;
            const isNear = !isOver && row.burnPct >= 80;
            const barWidth = Math.min(100, row.burnPct);

            return (
              <div
                key={row.category}
                className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {row.category}{' '}
                    <span className="font-normal font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      ({row.claimCount})
                    </span>
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      isOver
                        ? 'text-rose-700 dark:text-rose-400'
                        : isNear
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {row.burnPct}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isOver ? 'bg-rose-600' : isNear ? 'bg-amber-500' : 'bg-emerald-600'
                    }`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  <span>{fmt(row.actualINR)}</span>
                  <span>Cap {fmt(row.budgetINR)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Split: Recent Transactions + Context Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent Transactions
            </h2>
            <button
              type="button"
              onClick={() => setActiveView('expenses')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4">Description</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Status & AI Risk</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {recentExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                      No transactions match the active filters.
                    </td>
                  </tr>
                ) : (
                  recentExpenses.map((exp) => {
                    const risk = evaluateFraudRisk(exp, visibleExpenses);
                    const canQuickApprove =
                      (currentUser.role === 'manager' || currentUser.role === 'finance') &&
                      (exp.status === 'Pending Approval' || exp.status === 'Submitted');
                    return (
                      <tr
                        key={exp.id}
                        onClick={() => setSelectedExpenseId(exp.id)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {exp.merchant}
                            </p>
                            {exp.inputSource && (
                              <span className="text-[10px] font-mono uppercase px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                                {exp.inputSource}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                            {exp.employeeName} · {exp.id}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {exp.category}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <StatusBadge status={exp.status} />
                            {risk.level !== 'Low' && (
                              <span
                                title={risk.reasons[0]}
                                className={`inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                                  risk.level === 'High'
                                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                }`}
                              >
                                <ShieldAlert className="w-3 h-3" />
                                {risk.score}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {exp.date}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                          {fmt(exp.amountInINR)}
                        </td>
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canQuickApprove ? (
                            <button
                              type="button"
                              onClick={() => approveExpense(exp.id, 'Quick-approved from dashboard')}
                              className="px-2 py-1 text-[11px] font-medium rounded bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              Approve
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSelectedExpenseId(exp.id)}
                              className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              Inspect
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Side Context Panels */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 mb-2">
              <Bot className="w-4 h-4" />
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Multilingual AI Assistant (EN / HI / MR)
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">
              Ask in English, हिन्दी, or मराठी for spend summaries, next-month forecasts, health scores, or fraud alerts.
            </p>
            <button
              type="button"
              onClick={() => setActiveView('assistant')}
              className="w-full py-2 px-3 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-950/80 border border-indigo-200 dark:border-indigo-800 rounded-lg transition-colors"
            >
              Open AI Expense Assistant
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                {currentUser.role === 'personal' || currentUser.role === 'employee' ? (
                  <CalendarClock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                )}
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {currentUser.role === 'personal' || currentUser.role === 'employee'
                    ? 'Upcoming Recurring Bills'
                    : 'Recent Audit Events'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() =>
                  setActiveView(
                    currentUser.role === 'personal' || currentUser.role === 'employee'
                      ? 'analytics'
                      : 'team'
                  )
                }
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                View All
              </button>
            </div>

            {currentUser.role === 'personal' || currentUser.role === 'employee' ? (
              <div className="space-y-2.5">
                {upcomingSubs.length === 0 ? (
                  <p className="text-xs text-slate-500">No active recurring bills.</p>
                ) : (
                  upcomingSubs.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {sub.name}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          Due {sub.nextDueDate} · {sub.cadence}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                        {fmt(sub.amountINR)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {auditLogs.slice(0, 4).map((log) => (
                  <div
                    key={log.id}
                    className="text-xs border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0 last:pb-0"
                  >
                    <p className="font-medium text-slate-800 dark:text-slate-200">
                      {log.targetLabel}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {log.action} · {log.actorName}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <PrintReportModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        expenses={filteredExpenses}
        displayCurrency={displayCurrency}
        title={
          currentUser.role === 'personal' || currentUser.role === 'employee'
            ? `${currentUser.name} — Expense Report`
            : 'SmartSpend AI — Organization Expense Report'
        }
        generatedBy={currentUser.name}
        filterCriteria={{
          dateFrom,
          dateTo,
          merchant: merchantFilter,
        }}
      />
    </div>
  );
};
