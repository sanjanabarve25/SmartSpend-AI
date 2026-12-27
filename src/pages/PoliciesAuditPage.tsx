import React, { useMemo, useState } from 'react';
import { Check, FolderKanban, History, Plus, Save, Search, Shield, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PolicyRule } from '../types';
import { formatCurrency } from '../utils/currency';

const DEFAULT_CATEGORIES = ['Travel', 'Food', 'Accommodation', 'Utilities', 'Office Supplies'];

export const PoliciesAuditPage: React.FC = () => {
  const {
    policyRules,
    updatePolicyRule,
    auditLogs,
    categories,
    addCategory,
    removeCategory,
  } = useApp();

  const [draftLimits, setDraftLimits] = useState<Record<string, string>>({});
  const [savedId, setSavedId] = useState<string | null>(null);
  const [auditSearch, setAuditSearch] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState('');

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

  const handleSaveRule = (rule: PolicyRule) => {
    const raw = draftLimits[rule.id];
    const parsed = raw !== undefined ? parseFloat(raw) : rule.limitAmountINR;
    if (!Number.isFinite(parsed) || parsed < 0) return;
    updatePolicyRule(rule.id, { limitAmountINR: parsed });
    setSavedId(rule.id);
    window.setTimeout(() => setSavedId(null), 1800);
  };

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (log) =>
        log.actorName.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.targetLabel.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Policy Rules & Immutable Audit Log
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure automated expense limits and review every compliance and approval event.
        </p>
      </div>

      {/* Configurable Policy Rules */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <Shield className="w-4 h-4 text-indigo-600" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Active Policy Thresholds (INR Base)
          </h2>
        </div>

        <div className="divide-y divide-slate-100">
          {policyRules.map((rule) => {
            const currentInput =
              draftLimits[rule.id] ?? String(rule.limitAmountINR);
            const isChanged =
              draftLimits[rule.id] !== undefined &&
              Number(draftLimits[rule.id]) !== rule.limitAmountINR;

            return (
              <div
                key={rule.id}
                className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-0.5 max-w-xl">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{rule.name}</p>
                    <span className="text-xs text-slate-500">
                      · {rule.category} · {rule.period.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{rule.description}</p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-mono text-slate-500">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      aria-label={`Limit for ${rule.name}`}
                      value={currentInput}
                      onChange={(e) =>
                        setDraftLimits((prev) => ({
                          ...prev,
                          [rule.id]: e.target.value,
                        }))
                      }
                      className="w-28 px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updatePolicyRule(rule.id, { enabled: !rule.enabled })
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      rule.enabled
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {rule.enabled ? 'Enabled' : 'Disabled'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSaveRule(rule)}
                    disabled={!isChanged && savedId !== rule.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500 text-white rounded-lg transition-colors"
                  >
                    {savedId === rule.id ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Saved
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" /> Update
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 tabular-nums">
          Current active defaults: Food {formatCurrency(policyRules[0]?.limitAmountINR ?? 1000, 'INR')} daily · Travel {formatCurrency(policyRules[1]?.limitAmountINR ?? 5000, 'INR')} per trip · Receipt mandatory above {formatCurrency(policyRules[2]?.limitAmountINR ?? 500, 'INR')}.
        </div>
      </section>

      {/* Expense Category Management */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-indigo-600" />
            <h2 className="font-display text-base font-semibold text-slate-900 tabular-nums">
              Expense Categories ({categories.length})
            </h2>
          </div>

          <form onSubmit={handleAddCategory} className="flex items-center gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category (e.g., Client Gifts)"
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add Category
            </button>
          </form>
        </div>

        <div className="p-6">
          {categoryError && (
            <p className="text-xs font-medium text-rose-700 mb-3">{categoryError}</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {categories.map((cat) => {
              const isCore = DEFAULT_CATEGORIES.includes(cat);
              return (
                <div
                  key={cat}
                  className="flex items-center justify-between px-3.5 py-2.5 border border-slate-200 rounded-lg bg-slate-50/70"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900">{cat}</p>
                    <p className="text-[11px] text-slate-500">
                      {isCore ? 'Core Policy Category' : 'Custom Organization Category'}
                    </p>
                  </div>
                  {!isCore && (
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

      {/* Immutable Audit Log */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" />
            <h2 className="font-display text-base font-semibold text-slate-900 tabular-nums">
              Immutable Audit Trail ({filteredLogs.length})
            </h2>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Filter audit events..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-4">Actor</th>
                <th className="py-2.5 px-4">Event</th>
                <th className="py-2.5 px-4">Target</th>
                <th className="py-2.5 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="font-medium text-slate-900">{log.actorName}</span>
                    <span className="text-slate-500"> · {log.actorRole}</span>
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] font-medium text-indigo-700 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-3 px-4 text-slate-800 whitespace-nowrap">
                    {log.targetLabel}
                  </td>
                  <td className="py-3 px-4 text-slate-600">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
