import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  Eye,
  HeartPulse,
  Lightbulb,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { convertFromINR, formatCurrency } from '../utils/currency';
import {
  computeFinancialHealthScore,
  evaluateFraudRisk,
  forecastNextMonthSpend,
  generateFinancialInsights,
} from '../utils/intelligenceEngine';
import { runGroundedAssistantQuery } from '../utils/aiAssistant';
import { StatusBadge } from '../components/StatusBadge';

export const InsightsFraudPage: React.FC = () => {
  const {
    visibleExpenses,
    visibleIncomes,
    visibleGoals,
    visibleSubscriptions,
    monthlyLimitINR,
    assistantLanguage,
    currentUser,
    displayCurrency,
    setSelectedExpenseId,
    setActiveView,
  } = useApp();

  const [quickPrompt, setQuickPrompt] = useState('');
  const [quickAnswer, setQuickAnswer] = useState<string | null>(null);

  const fmt = (inr: number) =>
    formatCurrency(convertFromINR(inr, displayCurrency), displayCurrency);

  const healthScore = useMemo(
    () =>
      computeFinancialHealthScore({
        expenses: visibleExpenses,
        incomes: visibleIncomes,
        monthlyLimitINR,
        goals: visibleGoals,
        subscriptions: visibleSubscriptions,
      }),
    [visibleExpenses, visibleIncomes, monthlyLimitINR, visibleGoals, visibleSubscriptions]
  );

  const forecast = useMemo(
    () => forecastNextMonthSpend(visibleExpenses, visibleSubscriptions, visibleIncomes),
    [visibleExpenses, visibleSubscriptions, visibleIncomes]
  );

  const insights = useMemo(
    () =>
      generateFinancialInsights({
        expenses: visibleExpenses,
        subscriptions: visibleSubscriptions,
        monthlyLimitINR,
        incomes: visibleIncomes,
      }),
    [visibleExpenses, visibleSubscriptions, monthlyLimitINR, visibleIncomes]
  );

  const suspiciousClaims = useMemo(() => {
    return visibleExpenses
      .map((exp) => ({
        expense: exp,
        fraud: evaluateFraudRisk(exp, visibleExpenses),
      }))
      .filter(
        ({ expense, fraud }) =>
          fraud.score >= 30 ||
          expense.flags.some((f) => !f.resolved) ||
          expense.flags.some((f) => f.type === 'duplicate' || f.type === 'anomaly')
      )
      .sort((a, b) => b.fraud.score - a.fraud.score);
  }, [visibleExpenses]);

  const handleQuickAsk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim()) return;
    const res = runGroundedAssistantQuery(
      quickPrompt,
      visibleExpenses,
      currentUser.role,
      displayCurrency,
      assistantLanguage,
      {
        incomes: visibleIncomes,
        goals: visibleGoals,
        subscriptions: visibleSubscriptions,
        monthlyLimitINR,
      }
    );
    setQuickAnswer(res.answer);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            AI Insights, Forecasting & Fraud Center
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Financial health diagnostics, next-month predictive forecasting, duplicate receipt detection, and anomaly surveillance.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveView('assistant')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg self-start"
        >
          <Bot className="w-4 h-4" />
          Open Full Multilingual Assistant
        </button>
      </div>

      {/* Top Row: Financial Health Score (#5) + Predictive Forecasting (#3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Health Score */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Financial Health Score
              </h2>
            </div>
            <span className="px-2.5 py-1 text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg tabular-nums">
              {healthScore.score}/100 · {healthScore.grade}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center">
              <p className="text-4xl font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {healthScore.score}
              </p>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                out of 100
              </p>
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mt-1">
                {healthScore.grade} Standing
              </p>
            </div>

            <div className="sm:col-span-8 space-y-2.5">
              {healthScore.factors.map((f) => {
                const pct = Math.round((f.score / f.maxScore) * 100);
                return (
                  <div key={f.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {f.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {f.score}/{f.maxScore}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{f.detail}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              AI Action Recommendations
            </p>
            {healthScore.tips.map((tip) => (
              <p
                key={tip}
                className="text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <span>{tip}</span>
              </p>
            ))}
          </div>
        </section>

        {/* Predictive Expense Forecast (#3) */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Predictive Spend Forecast
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {forecast.nextMonthLabel}
            </span>
          </div>

          <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
            <p className="text-xs text-indigo-800 dark:text-indigo-300 font-medium">
              Projected Outflow ({forecast.nextMonthLabel})
            </p>
            <div className="flex items-baseline justify-between gap-2 mt-1">
              <p className="text-2xl font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {fmt(forecast.predictedTotalINR)}
              </p>
              <span
                className={`text-xs font-mono font-semibold tabular-nums ${
                  forecast.deltaPct > 5
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {forecast.deltaPct >= 0 ? '+' : ''}
                {forecast.deltaPct}% vs latest
              </span>
            </div>
            <p className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 mt-1">
              Confidence Band: {fmt(forecast.lowBandINR)} – {fmt(forecast.highBandINR)}
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Top Forecasted Categories
            </p>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {forecast.byCategory.slice(0, 5).map((row) => (
                <div key={row.category} className="py-2 flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {row.category}
                  </span>
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                      Avg {fmt(row.averageINR)}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {fmt(row.predictedINR)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Personalized Financial Insights (#22) */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {insights.map((ins) => (
          <div
            key={ins.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {ins.title}
              </span>
              <Lightbulb
                className={`w-4 h-4 shrink-0 ${
                  ins.tone === 'warning'
                    ? 'text-amber-600'
                    : ins.tone === 'positive'
                    ? 'text-emerald-600'
                    : 'text-indigo-600'
                }`}
              />
            </div>
            <p className="text-lg font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {ins.metric}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {ins.description}
            </p>
          </div>
        ))}
      </section>

      {/* AI Fraud, Duplicate & Anomaly Surveillance Center (#1, #2, #8) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              AI Fraud, Duplicate Receipt & Anomaly Alerts ({suspiciousClaims.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Perceptual hash matching · OCR divergence · Category Z-score outliers
          </span>
        </div>

        {suspiciousClaims.length === 0 ? (
          <div className="p-10 text-center">
            <ShieldCheck className="w-9 h-9 text-emerald-600 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              All scanned receipts and claims look clean
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              No duplicate hashes, policy breaches, or statistical spend anomalies detected.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {suspiciousClaims.map(({ expense, fraud }) => (
              <div
                key={expense.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {expense.id}
                    </span>
                    <StatusBadge status={expense.status} />
                    <span
                      className={`px-2 py-0.5 text-[11px] font-mono font-semibold tabular-nums rounded border ${
                        fraud.level === 'High'
                          ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                          : fraud.level === 'Medium'
                          ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Fraud Risk: {fraud.score}/100 ({fraud.level})
                    </span>
                    {expense.receipt?.receiptHash && (
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        Hash: {expense.receipt.receiptHash}
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {expense.merchant} ·{' '}
                    <span className="font-normal text-xs text-slate-600 dark:text-slate-400">
                      {expense.employeeName} · {expense.category} · {expense.date}
                    </span>
                  </p>

                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {fraud.reasons.map((r) => (
                      <li key={r} className="flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>

                  {expense.flags.some((f) => f.matchedExpenseId) && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {expense.flags
                        .filter((f) => f.matchedExpenseId)
                        .map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setSelectedExpenseId(f.matchedExpenseId!)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800 rounded-md"
                          >
                            Compare Matched Receipt {f.matchedExpenseId}
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-base font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {fmt(expense.amountInINR)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedExpenseId(expense.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Inspect Claim
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Quick Inline Multilingual Ask Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Quick AI Query (EN / हिन्दी / मराठी)
            </h2>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Active Language: {assistantLanguage.toUpperCase()}
          </span>
        </div>

        <form onSubmit={handleQuickAsk} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={quickPrompt}
            onChange={(e) => setQuickPrompt(e.target.value)}
            placeholder="e.g., Are there any duplicate receipts? / अगले महीने का खर्च अनुमान बताएं"
            className="flex-1 px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg whitespace-nowrap"
          >
            Ask AI
          </button>
        </form>

        {quickAnswer && (
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200">
            {quickAnswer}
          </div>
        )}
      </section>
    </div>
  );
};
