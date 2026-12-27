import React, { useState } from 'react';
import {
  BellRing,
  Check,
  HelpCircle,
  Languages,
  Moon,
  RotateCcw,
  Shield,
  Sliders,
  Sun,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AssistantLanguage, CurrencyCode, UserRole } from '../types';

export const SettingsHelpPage: React.FC = () => {
  const {
    currentUser,
    workspaceMode,
    setWorkspaceMode,
    switchDemoRole,
    theme,
    setTheme,
    displayCurrency,
    setDisplayCurrency,
    assistantLanguage,
    setAssistantLanguage,
    notificationPrefs,
    updateNotificationPrefs,
    resetDemoData,
  } = useApp();

  const [resetDone, setResetDone] = useState(false);

  const handleReset = () => {
    resetDemoData();
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 2000);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Settings, Preferences & Help Center
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Configure workspace mode, role access, display currency, multilingual defaults, and smart alert preferences.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Workspace, Role, Theme & Currency */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Workspace & Display Preferences
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Workspace Mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['personal', 'corporate'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setWorkspaceMode(mode)}
                    className={`px-3 py-2 rounded-lg border font-medium capitalize transition-colors ${
                      workspaceMode === mode
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {mode} Workspace
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Active Demo Persona (RBAC)
              </label>
              <select
                value={currentUser.role}
                onChange={(e) => switchDemoRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="personal">Personal User — Ananya Kulkarni</option>
                <option value="employee">Employee — Aarav Sharma</option>
                <option value="manager">Manager — Priya Nair</option>
                <option value="finance">Finance / Admin — Vikram Mehta</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Theme Appearance
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border font-medium ${
                      theme === 'light'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" /> Light
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border font-medium ${
                      theme === 'dark'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" /> Dark
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Display Currency
                </label>
                <select
                  value={displayCurrency}
                  onChange={(e) => setDisplayCurrency(e.target.value as CurrencyCode)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="INR">INR (₹) — Base Ledger</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                <Languages className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Default AI & Voice Language
              </label>
              <select
                value={assistantLanguage}
                onChange={(e) => setAssistantLanguage(e.target.value as AssistantLanguage)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="en">English (EN)</option>
                <option value="hi">हिन्दी (Hindi)</option>
                <option value="mr">मराठी (Marathi)</option>
              </select>
            </div>
          </div>
        </section>

        {/* Smart Notification & Alert Controls (#12) */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Smart Notification & Alert Controls
            </h2>
          </div>

          <div className="space-y-3 text-xs">
            {[
              {
                key: 'budgetAlerts' as const,
                title: 'Monthly Budget Threshold Alerts',
                desc: 'Notify when spending exceeds 85% or 100% of monthly ceiling.',
              },
              {
                key: 'fraudAndDuplicates' as const,
                title: 'AI Fraud & Duplicate Receipt Alerts',
                desc: 'Trigger immediate alert on duplicate receipt hashes or high fraud scores.',
              },
              {
                key: 'recurringBills' as const,
                title: 'Subscription & Recurring Bill Reminders',
                desc: 'Remind before scheduled SaaS renewals, utilities, and rent bills.',
              },
              {
                key: 'approvalUpdates' as const,
                title: 'Approval & Reimbursement Status Updates',
                desc: 'Notify employees and managers on submissions, approvals, and payouts.',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={notificationPrefs[item.key]}
                  onChange={(e) =>
                    updateNotificationPrefs({ [item.key]: e.target.checked })
                  }
                  className="mt-0.5 rounded border-slate-300"
                />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{item.title}</p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</p>
                </div>
              </label>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Restore seeded sample claims, policies, goals, and subscriptions.
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg whitespace-nowrap"
            >
              {resetDone ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <RotateCcw className="w-3.5 h-3.5" />}
              {resetDone ? 'Demo Data Reset' : 'Reset Demo Data'}
            </button>
          </div>
        </section>
      </div>

      {/* Help & Platform Guide */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            SmartSpend AI Intelligence Guide
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              OCR Confidence & Line-Item Splitting
            </p>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Fields below 85% OCR extraction confidence require human verification before submission. Mixed receipts can be split per line item and tagged as Personal / Non-Reimbursable.
            </p>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Duplicate Hashing & Fraud Risk (0–100)
            </p>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Every uploaded receipt generates a perceptual fingerprint alongside invoice numbers and merchant/date/amount tuples. Combined with OCR edit divergence and category Z-score outliers, SmartSpend computes a 0–100 risk score.
            </p>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Voice Entry & Multilingual Assistant
            </p>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Log expenses by speaking or testing presets in English, Hindi, or Marathi. Export a clean binary PDF monthly report anytime from Dashboard, Expenses, or Analytics.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
