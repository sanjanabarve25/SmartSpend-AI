import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  FolderKanban,
  Gauge,
  IndianRupee,
  PiggyBank,
  Plus,
  Save,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { convertFromINR, formatCurrency } from '../utils/currency';
import { generateBudgetRecommendations } from '../utils/intelligenceEngine';
import { IncomeRecord, SavingsGoal } from '../types';

const DEFAULT_CATEGORIES = [
  'Travel',
  'Food',
  'Accommodation',
  'Utilities',
  'Office Supplies',
  'Subscriptions',
  'Healthcare',
];

export const BudgetsGoalsPage: React.FC = () => {
  const {
    currentUser,
    workspaceMode,
    visibleExpenses,
    visibleIncomes,
    addIncome,
    removeIncome,
    visibleGoals,
    addGoal,
    contributeToGoal,
    removeGoal,
    monthlyLimitINR,
    setMonthlyLimitINR,
    categories,
    addCategory,
    removeCategory,
    policyRules,
    updatePolicyRule,
    departmentBudgets,
    updateDepartmentBudget,
    displayCurrency,
  } = useApp();

  const fmt = (inr: number) =>
    formatCurrency(convertFromINR(inr, displayCurrency), displayCurrency);

  // Monthly limit editor
  const [limitDraft, setLimitDraft] = useState(String(monthlyLimitINR));
  const [limitSaved, setLimitSaved] = useState(false);

  // Income form
  const [incSource, setIncSource] = useState('');
  const [incCategory, setIncCategory] = useState<IncomeRecord['category']>('Salary');
  const [incAmount, setIncAmount] = useState('');
  const [incDate, setIncDate] = useState('2026-12-10');
  const [incRecurring, setIncRecurring] = useState(true);

  // Goal form
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('');
  const [goalDate, setGoalDate] = useState('2027-06-30');
  const [goalPriority, setGoalPriority] = useState<SavingsGoal['priority']>('High');
  const [goalCat, setGoalCat] = useState('Savings Reserve');
  const [customContributions, setCustomContributions] = useState<Record<string, string>>({});

  // Dept budget drafts
  const [deptDrafts, setDeptDrafts] = useState<Record<string, string>>({});
  const [deptSavedId, setDeptSavedId] = useState<string | null>(null);

  // Category manager
  const [newCatName, setNewCatName] = useState('');
  const [catError, setCatError] = useState('');
  const [appliedRuleCat, setAppliedRuleCat] = useState<string | null>(null);

  const activeExpenses = useMemo(
    () => visibleExpenses.filter((e) => e.status !== 'Rejected'),
    [visibleExpenses]
  );

  const latestMonth = useMemo(() => {
    const months = Array.from(new Set(activeExpenses.map((e) => e.date.slice(0, 7)))).sort();
    return months[months.length - 1] ?? '2026-12';
  }, [activeExpenses]);

  const monthSpendINR = useMemo(
    () =>
      activeExpenses
        .filter((e) => e.date.startsWith(latestMonth))
        .reduce((s, e) => s + e.amountInINR, 0),
    [activeExpenses, latestMonth]
  );

  const monthlyIncomeINR = useMemo(() => {
    const recurring = visibleIncomes
      .filter((i) => i.isRecurring)
      .reduce((s, i) => s + i.amountINR, 0);
    const oneOffThisMonth = visibleIncomes
      .filter((i) => !i.isRecurring && i.date.startsWith(latestMonth))
      .reduce((s, i) => s + i.amountINR, 0);
    return recurring + oneOffThisMonth;
  }, [visibleIncomes, latestMonth]);

  const netCashFlowINR = monthlyIncomeINR - monthSpendINR;
  const limitUsedPct = monthlyLimitINR > 0 ? Math.round((monthSpendINR / monthlyLimitINR) * 100) : 0;

  const budgetRecs = useMemo(
    () =>
      generateBudgetRecommendations(
        categories,
        activeExpenses,
        policyRules,
        monthlyIncomeINR > 0 ? monthlyIncomeINR : monthlyLimitINR * 1.5
      ),
    [categories, activeExpenses, policyRules, monthlyIncomeINR, monthlyLimitINR]
  );

  const totalRecommendedSavingsINR = useMemo(
    () => budgetRecs.reduce((s, r) => s + r.potentialMonthlySavingsINR, 0),
    [budgetRecs]
  );

  const deptSpendMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const exp of activeExpenses) {
      map.set(exp.department, (map.get(exp.department) ?? 0) + exp.amountInINR);
    }
    return map;
  }, [activeExpenses]);

  const handleSaveLimit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(limitDraft);
    if (!Number.isFinite(num) || num < 1000) return;
    setMonthlyLimitINR(num);
    setLimitSaved(true);
    window.setTimeout(() => setLimitSaved(false), 1800);
  };

  const handleAddIncome = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(incAmount);
    if (!incSource.trim() || !Number.isFinite(amt) || amt <= 0) return;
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

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(goalTarget);
    const current = Number(goalCurrent || 0);
    if (!goalTitle.trim() || !Number.isFinite(target) || target <= 0) return;
    addGoal({
      title: goalTitle.trim(),
      targetAmountINR: target,
      currentAmountINR: Math.max(0, Number.isFinite(current) ? current : 0),
      targetDate: goalDate,
      priority: goalPriority,
      category: goalCat.trim() || 'Savings',
    });
    setGoalTitle('');
    setGoalTarget('');
    setGoalCurrent('');
  };

  const handleApplyRecommendedRule = (cat: string, recMonthlyLimitINR: number) => {
    const rule = policyRules.find((r) => r.category === cat);
    if (!rule || currentUser.role !== 'finance') return;
    const perRuleLimit =
      rule.period === 'daily'
        ? Math.max(300, Math.round(recMonthlyLimitINR / 5 / 50) * 50)
        : Math.max(500, Math.round(recMonthlyLimitINR / 2 / 50) * 50);
    updatePolicyRule(rule.id, { limitAmountINR: perRuleLimit });
    setAppliedRuleCat(cat);
    window.setTimeout(() => setAppliedRuleCat(null), 1800);
  };

  const handleSaveDeptBudget = (id: string, currentMonthly: number) => {
    const raw = deptDrafts[id];
    const parsed = raw !== undefined ? Number(raw) : currentMonthly;
    if (!Number.isFinite(parsed) || parsed < 1000) return;
    updateDepartmentBudget(id, {
      monthlyBudgetINR: parsed,
      quarterlyBudgetINR: parsed * 3,
    });
    setDeptSavedId(id);
    window.setTimeout(() => setDeptSavedId(null), 1800);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    setCatError('');
    const res = addCategory(newCatName);
    if (!res.ok) {
      setCatError(res.error || 'Could not add category.');
      return;
    }
    setNewCatName('');
  };

  const showCorporateDeptSection =
    workspaceMode === 'corporate' || currentUser.role === 'manager' || currentUser.role === 'finance';
  const canEditCategories = currentUser.role === 'finance' || currentUser.role === 'personal';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Budgets, Income & Savings Goals
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track monthly spending limits, income inflows, AI-recommended category caps, departmental budgets, and goal milestones.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 rounded-lg self-start tabular-nums">
          <Sparkles className="w-3.5 h-3.5" />
          AI Potential Savings: {fmt(totalRecommendedSavingsINR)}/mo
        </span>
      </div>

      {/* Top Row: Monthly Spending Limit + Net Cash Flow */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Spending Limit (#21) */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Monthly Spending Limit
              </h2>
            </div>
            <span
              className={`px-2.5 py-0.5 text-[11px] font-medium rounded-md border tabular-nums ${
                limitUsedPct > 100
                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                  : limitUsedPct >= 80
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              }`}
            >
              {limitUsedPct}% Used ({latestMonth})
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-400">
                Current Month Spend:{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {fmt(monthSpendINR)}
                </strong>
              </span>
              <span className="text-slate-600 dark:text-slate-400">
                Ceiling:{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {fmt(monthlyLimitINR)}
                </strong>
              </span>
            </div>
            <div className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  limitUsedPct > 100
                    ? 'bg-rose-600'
                    : limitUsedPct >= 80
                    ? 'bg-amber-500'
                    : 'bg-indigo-600'
                }`}
                style={{ width: `${Math.min(100, limitUsedPct)}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {monthlyLimitINR >= monthSpendINR
                ? `${fmt(monthlyLimitINR - monthSpendINR)} remaining headroom before automated budget alerts trigger.`
                : `Exceeded ceiling by ${fmt(monthSpendINR - monthlyLimitINR)}.`}
            </p>
          </div>

          <form onSubmit={handleSaveLimit} className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
            <label htmlFor="monthly-limit-input" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
              Monthly Ceiling (INR):
            </label>
            <input
              id="monthly-limit-input"
              type="number"
              min={1000}
              step={500}
              value={limitDraft}
              onChange={(e) => setLimitDraft(e.target.value)}
              className="w-32 px-3 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
            >
              {limitSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {limitSaved ? 'Saved' : 'Update Limit'}
            </button>
          </form>
        </section>

        {/* Income & Net Cash Flow Summary (#19) */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Income Tracking & Cash Flow
              </h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
              Net: {netCashFlowINR >= 0 ? '+' : ''}
              {fmt(netCashFlowINR)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg">
              <p className="text-slate-500 dark:text-slate-400">Monthly Inflow</p>
              <p className="text-sm font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {fmt(monthlyIncomeINR)}
              </p>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg">
              <p className="text-slate-500 dark:text-slate-400">Latest Outflow</p>
              <p className="text-sm font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {fmt(monthSpendINR)}
              </p>
            </div>
            <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg">
              <p className="text-emerald-800 dark:text-emerald-300">Savings Rate</p>
              <p className="text-sm font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                {monthlyIncomeINR > 0
                  ? `${Math.max(0, Math.round((netCashFlowINR / monthlyIncomeINR) * 100))}%`
                  : 'N/A'}
              </p>
            </div>
          </div>

          <form onSubmit={handleAddIncome} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <input
              type="text"
              value={incSource}
              onChange={(e) => setIncSource(e.target.value)}
              placeholder="Income source (e.g., Freelance UX)"
              className="sm:col-span-4 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <select
              value={incCategory}
              onChange={(e) => setIncCategory(e.target.value as IncomeRecord['category'])}
              className="sm:col-span-2 px-2 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="Salary">Salary</option>
              <option value="Freelance">Freelance</option>
              <option value="Dividends">Dividends</option>
              <option value="Bonus">Bonus</option>
              <option value="Other">Other</option>
            </select>
            <input
              type="number"
              min={100}
              value={incAmount}
              onChange={(e) => setIncAmount(e.target.value)}
              placeholder="Amount ₹"
              className="sm:col-span-2 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <input
              type="date"
              value={incDate}
              onChange={(e) => setIncDate(e.target.value)}
              className="sm:col-span-2 px-2 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
            <label className="sm:col-span-12 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={incRecurring}
                onChange={(e) => setIncRecurring(e.target.checked)}
                className="rounded border-slate-300"
              />
              Mark as recurring monthly inflow
            </label>
          </form>

          {visibleIncomes.length > 0 && (
            <div className="max-h-32 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {visibleIncomes.map((inc) => (
                <div key={inc.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {inc.sourceName}{' '}
                      <span className="text-[11px] text-slate-500">
                        · {inc.category} {inc.isRecurring ? '· Recurring' : ''}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {fmt(inc.amountINR)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeIncome(inc.id)}
                      aria-label={`Remove ${inc.sourceName}`}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Savings Goals Tracker (#11, #20) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PiggyBank className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Savings Goals Tracker ({visibleGoals.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Total Saved:{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {fmt(visibleGoals.reduce((s, g) => s + g.currentAmountINR, 0))}
            </strong>{' '}
            / {fmt(visibleGoals.reduce((s, g) => s + g.targetAmountINR, 0))}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleGoals.map((goal) => {
            const pct =
              goal.targetAmountINR > 0
                ? Math.min(100, Math.round((goal.currentAmountINR / goal.targetAmountINR) * 100))
                : 0;
            const customVal = customContributions[goal.id] ?? '';

            return (
              <div
                key={goal.id}
                className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/70 dark:bg-slate-800/40 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                        <Target className="w-3 h-3" /> {goal.priority} Priority
                      </span>
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 mt-1.5">
                        {goal.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        Target Date: {goal.targetDate} · {goal.category}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeGoal(goal.id)}
                      aria-label={`Remove ${goal.title}`}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-mono tabular-nums">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {fmt(goal.currentAmountINR)}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {pct}% of {fmt(goal.targetAmountINR)}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => contributeToGoal(goal.id, 2000)}
                    className="px-2.5 py-1.5 text-[11px] font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 rounded-md text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap"
                  >
                    + ₹2,000
                  </button>
                  <input
                    type="number"
                    min={100}
                    value={customVal}
                    onChange={(e) =>
                      setCustomContributions((prev) => ({
                        ...prev,
                        [goal.id]: e.target.value,
                      }))
                    }
                    placeholder="Custom ₹"
                    className="flex-1 min-w-0 px-2 py-1.5 text-[11px] font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const amt = Number(customVal);
                      if (amt > 0) {
                        contributeToGoal(goal.id, amt);
                        setCustomContributions((prev) => ({ ...prev, [goal.id]: '' }));
                      }
                    }}
                    className="px-2.5 py-1.5 text-[11px] font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-md"
                  >
                    Fund
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <form onSubmit={handleAddGoal} className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={goalTitle}
            onChange={(e) => setGoalTitle(e.target.value)}
            placeholder="New savings goal (e.g., Home Downpayment)"
            className="sm:col-span-3 px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
          />
          <input
            type="number"
            min={500}
            value={goalTarget}
            onChange={(e) => setGoalTarget(e.target.value)}
            placeholder="Target ₹"
            className="sm:col-span-2 px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
          />
          <input
            type="number"
            min={0}
            value={goalCurrent}
            onChange={(e) => setGoalCurrent(e.target.value)}
            placeholder="Saved ₹"
            className="sm:col-span-2 px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
          />
          <input
            type="date"
            value={goalDate}
            onChange={(e) => setGoalDate(e.target.value)}
            className="sm:col-span-2 px-2.5 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
          />
          <select
            value={goalPriority}
            onChange={(e) => setGoalPriority(e.target.value as SavingsGoal['priority'])}
            className="sm:col-span-1 px-2 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
          >
            <option value="High">High</option>
            <option value="Medium">Med</option>
            <option value="Low">Low</option>
          </select>
          <button
            type="submit"
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" /> Add Goal
          </button>
        </form>
      </section>

      {/* AI Smart Budget Recommendations & Category-wise Tracking (#4) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              AI Smart Budget Recommendations & Category Tracking
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Calibrated from multi-month averages & discretionary elasticity
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4 text-right">Current Monthly Target</th>
                <th className="py-2.5 px-4 text-right">Historical Avg / Mo</th>
                <th className="py-2.5 px-4 text-right">AI Recommended Cap</th>
                <th className="py-2.5 px-4 text-right">Est. Monthly Savings</th>
                <th className="py-2.5 px-4">AI Rationale</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {budgetRecs.map((row) => {
                const hasMatchingRule = policyRules.some((r) => r.category === row.category);
                return (
                  <tr key={row.category} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                      {row.category}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {fmt(row.currentLimitINR)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {fmt(row.avgMonthlySpendINR)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-400">
                      {fmt(row.recommendedLimitINR)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {row.potentialMonthlySavingsINR > 0
                        ? `+${fmt(row.potentialMonthlySavingsINR)}`
                        : '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400 max-w-xs">
                      {row.rationale}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {currentUser.role === 'finance' && hasMatchingRule ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyRecommendedRule(row.category, row.recommendedLimitINR)
                          }
                          className="px-2.5 py-1 text-[11px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 rounded-md whitespace-nowrap"
                        >
                          {appliedRuleCat === row.category ? 'Applied!' : 'Apply Cap'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {hasMatchingRule ? 'Finance only' : 'Advisory'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Department-wise Budgets (#14) */}
      {showCorporateDeptSection && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Department-wise Budgets
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {currentUser.role === 'finance'
                ? 'Finance Admin can adjust monthly departmental caps'
                : 'Read-only departmental budget tracking'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-5">
            {departmentBudgets.map((dept) => {
              const actual = deptSpendMap.get(dept.department) ?? 0;
              const pct =
                dept.monthlyBudgetINR > 0
                  ? Math.round((actual / dept.monthlyBudgetINR) * 100)
                  : 0;
              const draft = deptDrafts[dept.id] ?? String(dept.monthlyBudgetINR);

              return (
                <div
                  key={dept.id}
                  className="p-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                        {dept.department}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Lead: {dept.leadName}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-mono tabular-nums font-semibold px-2 py-0.5 rounded border ${
                        pct > 100
                          ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                          : pct >= 80
                          ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      }`}
                    >
                      {pct}%
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-mono tabular-nums">
                      <span className="text-slate-900 dark:text-slate-100 font-semibold">
                        {fmt(actual)} tracked
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Cap: {fmt(dept.monthlyBudgetINR)}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${
                          pct > 100
                            ? 'bg-rose-600'
                            : pct >= 80
                            ? 'bg-amber-500'
                            : 'bg-indigo-600'
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>

                  {currentUser.role === 'finance' && (
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700">
                      <input
                        type="number"
                        min={1000}
                        step={1000}
                        value={draft}
                        onChange={(e) =>
                          setDeptDrafts((prev) => ({
                            ...prev,
                            [dept.id]: e.target.value,
                          }))
                        }
                        aria-label={`Monthly budget for ${dept.department}`}
                        className="flex-1 min-w-0 px-2.5 py-1 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveDeptBudget(dept.id, dept.monthlyBudgetINR)}
                        className="px-2.5 py-1 text-[11px] font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-md whitespace-nowrap"
                      >
                        {deptSavedId === dept.id ? 'Saved' : 'Save'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Custom Expense Categories */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              Expense Categories ({categories.length})
            </h2>
          </div>

          {canEditCategories && (
            <form onSubmit={handleAddCategory} className="flex items-center gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New category (e.g., Training)"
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
        <div className="p-5">
          {catError && (
            <p className="text-xs font-medium text-rose-700 dark:text-rose-400 mb-3">{catError}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => {
              const isCore = DEFAULT_CATEGORIES.includes(cat);
              return (
                <div
                  key={cat}
                  className="inline-flex items-center gap-2 px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  <span>{cat}</span>
                  {!isCore && currentUser.role === 'finance' && (
                    <button
                      type="button"
                      onClick={() => removeCategory(cat)}
                      aria-label={`Remove ${cat}`}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
