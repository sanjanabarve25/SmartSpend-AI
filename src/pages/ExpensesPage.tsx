import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileDown,
  FileText,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ExpenseCategory, ExpenseStatus, IncomeRecord } from '../types';
import { convertFromINR, formatCurrency } from '../utils/currency';
import { downloadExpensesCsv } from '../utils/csvExport';
import { downloadMonthlyPdfReport } from '../utils/pdfReport';
import { evaluateFraudRisk } from '../utils/intelligenceEngine';
import { StatusBadge } from '../components/StatusBadge';
import { PrintReportModal } from '../components/PrintReportModal';

const STATUS_FILTERS: Array<'All' | ExpenseStatus> = [
  'All',
  'Pending Approval',
  'Approved',
  'Correction Requested',
  'Rejected',
  'Paid',
  'Draft',
];

export const ExpensesPage: React.FC = () => {
  const {
    visibleExpenses,
    visibleIncomes,
    addIncome,
    removeIncome,
    categories,
    currentUser,
    displayCurrency,
    globalSearch,
    setGlobalSearch,
    setSelectedExpenseId,
    openAddExpense,
  } = useApp();

  const categoryOptions: Array<'All' | ExpenseCategory> = ['All', ...categories];

  const [ledgerTab, setLedgerTab] = useState<'expenses' | 'income'>('expenses');
  const [search, setSearch] = useState(globalSearch);
  const [statusFilter, setStatusFilter] = useState<'All' | ExpenseStatus>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ExpenseCategory>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [printOpen, setPrintOpen] = useState(false);

  // Quick Income Entry Form
  const [incSource, setIncSource] = useState('');
  const [incCategory, setIncCategory] = useState<IncomeRecord['category']>('Salary');
  const [incAmount, setIncAmount] = useState('');
  const [incDate, setIncDate] = useState(new Date().toISOString().slice(0, 10));
  const [incRecurring, setIncRecurring] = useState(false);

  useEffect(() => {
    setSearch(globalSearch);
  }, [globalSearch]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleExpenses
      .filter((exp) => {
        if (statusFilter !== 'All' && exp.status !== statusFilter) return false;
        if (categoryFilter !== 'All' && exp.category !== categoryFilter) return false;
        if (dateFrom && exp.date < dateFrom) return false;
        if (dateTo && exp.date > dateTo) return false;
        if (q) {
          const hit =
            exp.merchant.toLowerCase().includes(q) ||
            exp.id.toLowerCase().includes(q) ||
            exp.employeeName.toLowerCase().includes(q) ||
            exp.category.toLowerCase().includes(q) ||
            exp.description.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [visibleExpenses, search, statusFilter, categoryFilter, dateFrom, dateTo]);

  const totalFilteredINR = useMemo(
    () => filteredExpenses.reduce((sum, e) => sum + e.amountInINR, 0),
    [filteredExpenses]
  );

  const totalIncomeINR = useMemo(
    () => visibleIncomes.reduce((sum, i) => sum + i.amountINR, 0),
    [visibleIncomes]
  );

  const handleAddIncome = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(incAmount) || 0;
    if (!incSource.trim() || amt <= 0) return;
    addIncome({
      sourceName: incSource.trim(),
      category: incCategory,
      amountINR: amt,
      date: incDate,
      isRecurring: incRecurring,
    });
    setIncSource('');
    setIncAmount('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {currentUser.role === 'personal' || currentUser.role === 'employee'
              ? 'My Expenses & Cash Flow'
              : 'Organization Expense Ledger'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {filteredExpenses.length} matching item{filteredExpenses.length === 1 ? '' : 's'} · Total{' '}
            <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
              {formatCurrency(
                convertFromINR(totalFilteredINR, displayCurrency),
                displayCurrency
              )}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadExpensesCsv(filteredExpenses)}
            disabled={filteredExpenses.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() =>
              downloadMonthlyPdfReport({
                title: `${currentUser.name} Expense Ledger`,
                generatedBy: currentUser.name,
                periodLabel: dateFrom || dateTo ? `${dateFrom || 'Start'} to ${dateTo || 'Present'}` : 'All Dates',
                currency: displayCurrency,
                expenses: filteredExpenses,
              })
            }
            disabled={filteredExpenses.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Download PDF
          </button>
          <button
            type="button"
            onClick={() => setPrintOpen(true)}
            disabled={filteredExpenses.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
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
            New Expense
          </button>
        </div>
      </div>

      {/* Expense vs Income Ledger Switcher (Personal / Employee) */}
      {(currentUser.role === 'personal' || currentUser.role === 'employee') && (
        <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => setLedgerTab('expenses')}
            className={`px-3.5 py-1.5 rounded-md font-medium ${
              ledgerTab === 'expenses'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            Expense Ledger ({visibleExpenses.length})
          </button>
          <button
            type="button"
            onClick={() => setLedgerTab('income')}
            className={`px-3.5 py-1.5 rounded-md font-medium ${
              ledgerTab === 'income'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            Income Tracking ({visibleIncomes.length})
          </button>
        </div>
      )}

      {ledgerTab === 'income' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddIncome}
            className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <Wallet className="w-4 h-4" />
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Log Income Source
              </h2>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                Source Name
              </label>
              <input
                type="text"
                required
                value={incSource}
                onChange={(e) => setIncSource(e.target.value)}
                placeholder="e.g., Monthly Salary, Freelance Invoice"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Category
                </label>
                <select
                  value={incCategory}
                  onChange={(e) => setIncCategory(e.target.value as IncomeRecord['category'])}
                  className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Salary">Salary</option>
                  <option value="Freelance">Freelance</option>
                  <option value="Dividends">Dividends</option>
                  <option value="Bonus">Bonus</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Amount (INR)
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={incAmount}
                  onChange={(e) => setIncAmount(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <input
                type="date"
                value={incDate}
                onChange={(e) => setIncDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={incRecurring}
                  onChange={(e) => setIncRecurring(e.target.checked)}
                />
                Monthly Recurring
              </label>
            </div>
            <button
              type="submit"
              className="w-full py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
            >
              Add Income Record
            </button>
          </form>

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Recorded Incomes
              </h2>
              <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                Total: {formatCurrency(convertFromINR(totalIncomeINR, displayCurrency), displayCurrency)}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {visibleIncomes.map((inc) => (
                <div key={inc.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {inc.sourceName}
                      {inc.isRecurring && (
                        <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          Recurring
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {inc.category} · {inc.date}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      +{formatCurrency(convertFromINR(inc.amountINR, displayCurrency), displayCurrency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeIncome(inc.id)}
                      aria-label="Remove income"
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Filters Toolbar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setGlobalSearch(e.target.value);
                  }}
                  placeholder="Search merchant, claim ID, employee, or notes..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="lg:col-span-3">
                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as 'All' | ExpenseCategory)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                >
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c === 'All' ? 'All Categories' : c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <input
                  type="date"
                  aria-label="From date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="lg:col-span-2">
                <input
                  type="date"
                  aria-label="To date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            {/* Segmented Status Filters */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {STATUS_FILTERS.map((st) => {
                const active = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Data Grid */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {filteredExpenses.length === 0 ? (
              <div className="p-12 text-center">
                <FileText className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  No matching expenses found
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                  Adjust your search filters or capture a new expense via OCR or voice.
                </p>
                <button
                  type="button"
                  onClick={() => openAddExpense('ocr')}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Expense
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-4">ID / Date</th>
                      {currentUser.role !== 'employee' && currentUser.role !== 'personal' && (
                        <th className="py-3 px-4">Claimant</th>
                      )}
                      <th className="py-3 px-4">Merchant & Category</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Policy & AI Risk</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {filteredExpenses.map((exp) => {
                      const unresolvedFlags = exp.flags.filter((f) => !f.resolved);
                      const risk = evaluateFraudRisk(exp, visibleExpenses);
                      return (
                        <tr
                          key={exp.id}
                          onClick={() => setSelectedExpenseId(exp.id)}
                          className="group hover:bg-indigo-50/40 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <p className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 group-hover:text-indigo-600">
                              {exp.id}
                            </p>
                            <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                              {exp.date}
                            </p>
                          </td>
                          {currentUser.role !== 'employee' && currentUser.role !== 'personal' && (
                            <td className="py-3 px-4 whitespace-nowrap">
                              <p className="font-medium text-slate-900 dark:text-slate-100">
                                {exp.employeeName}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {exp.department}
                              </p>
                            </td>
                          )}
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {exp.merchant}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {exp.category} · {exp.inputSource ? exp.inputSource.toUpperCase() : 'OCR'}
                              {exp.reimbursementRef ? ` · ${exp.reimbursementRef}` : ''}
                            </p>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <StatusBadge status={exp.status} />
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              {unresolvedFlags.length > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-medium tabular-nums">
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                  {unresolvedFlags.length} Flag{unresolvedFlags.length > 1 ? 's' : ''}
                                </span>
                              ) : (
                                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                  Compliant
                                </span>
                              )}
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums border ${
                                  risk.level === 'High'
                                    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                    : risk.level === 'Medium'
                                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                <ShieldAlert className="w-3 h-3" />
                                {risk.score}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                              {formatCurrency(
                                convertFromINR(exp.amountInINR, displayCurrency),
                                displayCurrency
                              )}
                            </p>
                            {exp.currency !== displayCurrency && (
                              <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                                Orig: {formatCurrency(exp.totalAmount, exp.currency)}
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <PrintReportModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        expenses={filteredExpenses}
        displayCurrency={displayCurrency}
        title={
          currentUser.role === 'employee' || currentUser.role === 'personal'
            ? `${currentUser.name} — Expense Summary`
            : 'SmartSpend Organization Expense Summary'
        }
        generatedBy={currentUser.name}
        filterCriteria={{
          dateFrom,
          dateTo,
          merchant: search,
          category: categoryFilter,
          status: statusFilter,
        }}
      />
    </div>
  );
};
