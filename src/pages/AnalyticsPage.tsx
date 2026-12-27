import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Download,
  FileDown,
  Filter,
  PauseCircle,
  PlayCircle,
  Plus,
  Printer,
  Repeat,
  RotateCcw,
} from 'lucide-react';
import {
  Bar,
  BarChart,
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
  Area,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { ExpenseCategory, SubscriptionItem } from '../types';
import { convertFromINR, formatCurrency } from '../utils/currency';
import { downloadExpensesCsv } from '../utils/csvExport';
import { downloadMonthlyPdfReport } from '../utils/pdfReport';
import { forecastNextMonthSpend } from '../utils/intelligenceEngine';
import { PrintReportModal } from '../components/PrintReportModal';

const COLORS = ['#4f46e5', '#0f766e', '#d97706', '#0284c7', '#e11d48', '#9333ea'];

export const AnalyticsPage: React.FC = () => {
  const {
    visibleExpenses,
    visibleIncomes,
    visibleSubscriptions,
    addSubscription,
    toggleSubscription,
    markSubscriptionPaid,
    categories,
    displayCurrency,
    currentUser,
  } = useApp();

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [merchantFilter, setMerchantFilter] = useState('');
  const [printOpen, setPrintOpen] = useState(false);

  // Add subscription form
  const [subName, setSubName] = useState('');
  const [subMerchant, setSubMerchant] = useState('');
  const [subAmount, setSubAmount] = useState('');
  const [subCadence, setSubCadence] = useState<SubscriptionItem['cadence']>('Monthly');
  const [subType, setSubType] = useState<SubscriptionItem['type']>('Subscription');
  const [subCat, setSubCat] = useState<ExpenseCategory>('Subscriptions');
  const [subDue, setSubDue] = useState('2026-12-25');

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

  const totalINR = useMemo(
    () => filteredExpenses.reduce((s, e) => s + e.amountInINR, 0),
    [filteredExpenses]
  );

  const forecast = useMemo(
    () => forecastNextMonthSpend(filteredExpenses, visibleSubscriptions, visibleIncomes),
    [filteredExpenses, visibleSubscriptions, visibleIncomes]
  );

  const monthlySeries = useMemo(() => {
    return forecast.monthlySeries.map((pt) => ({
      month: pt.month,
      actual:
        pt.actualINR !== undefined
          ? convertFromINR(pt.actualINR, displayCurrency)
          : undefined,
      forecast:
        pt.forecastINR !== undefined
          ? convertFromINR(pt.forecastINR, displayCurrency)
          : undefined,
    }));
  }, [forecast.monthlySeries, displayCurrency]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { amountINR: number; count: number }>();
    for (const exp of filteredExpenses) {
      const prev = map.get(exp.category) ?? { amountINR: 0, count: 0 };
      map.set(exp.category, {
        amountINR: prev.amountINR + exp.amountInINR,
        count: prev.count + 1,
      });
    }
    return Array.from(map.entries())
      .map(([name, info]) => ({
        name,
        amountINR: info.amountINR,
        value: convertFromINR(info.amountINR, displayCurrency),
        count: info.count,
        share: totalINR > 0 ? Math.round((info.amountINR / totalINR) * 100) : 0,
      }))
      .sort((a, b) => b.amountINR - a.amountINR);
  }, [filteredExpenses, displayCurrency, totalINR]);

  const statusSeries = useMemo(() => {
    const map = new Map<string, number>();
    for (const exp of filteredExpenses) {
      map.set(exp.status, (map.get(exp.status) ?? 0) + exp.amountInINR);
    }
    return Array.from(map.entries())
      .map(([label, amountINR]) => ({
        label,
        spend: convertFromINR(amountINR, displayCurrency),
      }))
      .sort((a, b) => b.spend - a.spend);
  }, [filteredExpenses, displayCurrency]);

  const departmentSeries = useMemo(() => {
    const map = new Map<string, number>();
    for (const exp of filteredExpenses) {
      map.set(exp.department, (map.get(exp.department) ?? 0) + exp.amountInINR);
    }
    return Array.from(map.entries())
      .map(([label, amountINR]) => ({
        label,
        spend: convertFromINR(amountINR, displayCurrency),
      }))
      .sort((a, b) => b.spend - a.spend);
  }, [filteredExpenses, displayCurrency]);

  const recurringTotals = useMemo(() => {
    const active = visibleSubscriptions.filter((s) => s.active);
    const monthlyINR = active.reduce((sum, s) => {
      if (s.cadence === 'Annual') return sum + s.amountINR / 12;
      if (s.cadence === 'Quarterly') return sum + s.amountINR / 3;
      return sum + s.amountINR;
    }, 0);
    return {
      activeCount: active.length,
      monthlyINR: Math.round(monthlyINR),
      annualINR: Math.round(monthlyINR * 12),
    };
  }, [visibleSubscriptions]);

  const handleAddSub = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(subAmount) || 0;
    if (!subName.trim() || amt <= 0) return;
    addSubscription({
      name: subName.trim(),
      merchant: subMerchant.trim() || subName.trim(),
      category: subCat,
      amountINR: amt,
      cadence: subCadence,
      nextDueDate: subDue,
      reminderDaysBefore: 5,
      type: subType,
      active: true,
    });
    setSubName('');
    setSubMerchant('');
    setSubAmount('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Analytics, Forecasting & Subscriptions
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Predictive spend modeling, subscription & recurring bill reminders, and downloadable PDF statements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadExpensesCsv(filteredExpenses, 'smartspend-analytics')}
            disabled={filteredExpenses.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() =>
              downloadMonthlyPdfReport({
                title: `${currentUser.name} Analytics & Forecast Report`,
                generatedBy: currentUser.name,
                periodLabel: dateFrom || dateTo ? `${dateFrom || 'Start'} to ${dateTo || 'Present'}` : 'All Dates',
                currency: displayCurrency,
                expenses: filteredExpenses,
                predictedNextMonthINR: forecast.predictedTotalINR,
              })
            }
            disabled={filteredExpenses.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-50"
          >
            <FileDown className="w-3.5 h-3.5" />
            Download Monthly PDF
          </button>
          <button
            type="button"
            onClick={() => setPrintOpen(true)}
            disabled={filteredExpenses.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Preview
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
          <Filter className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>Filter Analytics</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
          <input
            type="text"
            aria-label="Filter analytics by merchant"
            value={merchantFilter}
            onChange={(e) => setMerchantFilter(e.target.value)}
            placeholder="Filter by merchant name..."
            className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500 shrink-0">From</span>
            <input
              type="date"
              aria-label="Analytics from date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500 shrink-0">To</span>
            <input
              type="date"
              aria-label="Analytics to date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
        </div>

        <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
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
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Top Charts: Historical + Predictive Forecast & Category Share */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Monthly Spend & Predictive Forecast
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Projected {forecast.nextMonthLabel}:{' '}
                <strong className="font-mono text-teal-700 dark:text-teal-400 tabular-nums">
                  {fmt(forecast.predictedTotalINR)}
                </strong>{' '}
                ({forecast.deltaPct >= 0 ? '+' : ''}
                {forecast.deltaPct}%)
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Range: {fmt(forecast.lowBandINR)} – {fmt(forecast.highBandINR)}
            </span>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(val: unknown, name: unknown) => [
                    formatCurrency(Number(val) || 0, displayCurrency),
                    String(name) === 'actual' ? 'Actual Spend' : 'Predicted Spend',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="actual"
                  stroke="#4f46e5"
                  fill="#4f46e5"
                  fillOpacity={0.14}
                  strokeWidth={2.5}
                />
                <Line
                  type="monotone"
                  dataKey="forecast"
                  stroke="#0f766e"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  dot={{ r: 4, fill: '#0f766e' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Category Share
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
            Total: <span className="font-mono tabular-nums font-semibold">{fmt(totalINR)}</span>
          </p>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={80}
                  paddingAngle={2}
                >
                  {categoryBreakdown.map((entry, idx) => (
                    <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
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
          <div className="divide-y divide-slate-100 dark:divide-slate-800 mt-2">
            {categoryBreakdown.map((c, idx) => (
              <div key={c.name} className="py-1.5 flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                  />
                  <span>
                    {c.name} ({c.count})
                  </span>
                </span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(c.value, displayCurrency)} · {c.share}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Next-Month Category Forecast Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Category-Level Forecast ({forecast.nextMonthLabel})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Weighted blend of historical burn and active recurring commitments
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4 text-right">Latest Month</th>
                <th className="py-2.5 px-4 text-right">Monthly Avg</th>
                <th className="py-2.5 px-4 text-right">Predicted ({forecast.nextMonthLabel})</th>
                <th className="py-2.5 px-4 text-right">Projected Delta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {forecast.byCategory.map((row) => (
                <tr key={row.category}>
                  <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                    {row.category}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {fmt(row.lastMonthINR)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {fmt(row.averageINR)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-400">
                    {fmt(row.predictedINR)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    <span
                      className={
                        row.deltaPct > 0
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }
                    >
                      {row.deltaPct >= 0 ? `+${row.deltaPct}%` : `${row.deltaPct}%`}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Subscription Tracker & Recurring Expense Reminders (#9 & #23) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Repeat className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Subscription Tracker & Recurring Expense Reminders
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {recurringTotals.activeCount} active subscriptions & recurring bills · Monthly burn:{' '}
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {fmt(recurringTotals.monthlyINR)}
              </span>{' '}
              ({fmt(recurringTotals.annualINR)}/yr)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visibleSubscriptions.map((sub) => (
            <div
              key={sub.id}
              className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                sub.active
                  ? 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40'
                  : 'border-slate-200 dark:border-slate-800 opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {sub.name}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      {sub.type}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {sub.merchant} · {sub.category} · {sub.cadence}
                  </p>
                </div>
                <span className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                  {fmt(sub.amountINR)}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700 text-xs">
                <span className="inline-flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-mono tabular-nums text-[11px]">
                  <BellRing className="w-3.5 h-3.5" />
                  Due {sub.nextDueDate} (Alert {sub.reminderDaysBefore}d prior)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleSubscription(sub.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                  >
                    {sub.active ? (
                      <>
                        <PauseCircle className="w-3 h-3" /> Pause
                      </>
                    ) : (
                      <>
                        <PlayCircle className="w-3 h-3" /> Resume
                      </>
                    )}
                  </button>
                  {sub.active && (
                    <button
                      type="button"
                      onClick={() => markSubscriptionPaid(sub.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Mark Paid
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Add Subscription / Recurring Bill Form */}
        <form
          onSubmit={handleAddSub}
          className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end"
        >
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              Subscription / Bill Name
            </label>
            <input
              type="text"
              required
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="e.g., Adobe Creative Cloud"
              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              Amount (INR)
            </label>
            <input
              type="number"
              required
              min="1"
              value={subAmount}
              onChange={(e) => setSubAmount(e.target.value)}
              placeholder="1699"
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              Cadence & Type
            </label>
            <div className="grid grid-cols-2 gap-1">
              <select
                value={subCadence}
                onChange={(e) => setSubCadence(e.target.value as SubscriptionItem['cadence'])}
                className="px-2 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
              >
                <option value="Monthly">Monthly</option>
                <option value="Quarterly">Quarterly</option>
                <option value="Annual">Annual</option>
              </select>
              <select
                value={subType}
                onChange={(e) => setSubType(e.target.value as SubscriptionItem['type'])}
                className="px-2 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
              >
                <option value="Subscription">Sub</option>
                <option value="Recurring Bill">Bill</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              Category & Next Due
            </label>
            <div className="grid grid-cols-2 gap-1">
              <select
                value={subCat}
                onChange={(e) => setSubCat(e.target.value as ExpenseCategory)}
                className="px-2 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={subDue}
                onChange={(e) => setSubDue(e.target.value)}
                className="px-1.5 py-1.5 text-[11px] font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-md"
          >
            <Plus className="w-3.5 h-3.5" /> Add Reminder
          </button>
        </form>
      </div>

      {/* Status & Department Bar Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Spend by Claim Status
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Filtered expenditure across approval lifecycle stages
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(val: unknown) =>
                    formatCurrency(Number(val) || 0, displayCurrency)
                  }
                />
                <Bar dataKey="spend" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {currentUser.role !== 'employee' && currentUser.role !== 'personal' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Spend by Department
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Departmental allocation across filtered claims
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={departmentSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(val: unknown) =>
                      formatCurrency(Number(val) || 0, displayCurrency)
                    }
                  />
                  <Bar dataKey="spend" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      <PrintReportModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        expenses={filteredExpenses}
        displayCurrency={displayCurrency}
        title="SmartSpend AI — Analytics & Spend Summary"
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
