import React, { useState } from 'react';
import { ArrowRight, KeyRound, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SEEDED_PERSONAS } from '../data/mockData';
import { UserPersona, UserRole } from '../types';

type AuthMode = 'login' | 'register' | 'forgot';

export const AuthPage: React.FC = () => {
  const { loginAsPersona, loginWithEmail, completeMfaLogin, registerUser } = useApp();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('aarav.sharma@smartspend.in');
  const [password, setPassword] = useState('SmartSpend#2026');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('Product Engineering');
  const [role, setRole] = useState<UserRole>('employee');
  const [error, setError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const [mfaUser, setMfaUser] = useState<UserPersona | null>(null);
  const [mfaCode, setMfaCode] = useState('482910');

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password.trim()) {
      setError('Please enter your email and password.');
      return;
    }
    const res = loginWithEmail(email);
    if (!res.ok) {
      setError(res.error || 'Authentication failed.');
      return;
    }
    if (res.requiresMfa && res.user) {
      setMfaUser(res.user);
    }
  };

  const handleMfaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaUser) return;
    if (mfaCode.trim().length !== 6) {
      setError('Enter the 6-digit verification code.');
      return;
    }
    completeMfaLogin(mfaUser.id);
    setMfaUser(null);
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !email.trim() || !password.trim()) {
      setError('All registration fields are required.');
      return;
    }
    registerUser(name, email, department, role);
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim()) {
      setError('Enter your email address.');
      return;
    }
    setResetSent(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row">
      {/* Left Brand & Value Proposition */}
      <div className="lg:w-[46%] bg-slate-900 text-white p-8 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-display font-bold text-white">
              S
            </div>
            <span className="font-display font-bold text-xl tracking-tight">SmartSpend AI</span>
          </div>
          <p className="mt-10 text-xs font-medium uppercase tracking-wider text-indigo-300">
            Intelligent Expense & Financial Intelligence
          </p>
          <h1 className="mt-3 font-display text-3xl lg:text-4xl font-bold leading-tight text-balance">
            Spend Smarter. Track Automatically. Decide Better.
          </h1>
          <p className="mt-4 text-slate-300 text-sm leading-relaxed max-w-md">
            OCR & multilingual voice entry, AI fraud & duplicate detection, predictive expense forecasting, and complete personal + corporate budgeting.
          </p>
        </div>

        <div className="mt-10 border-t border-slate-800 pt-8">
          <p className="text-xs font-medium text-slate-400 mb-3">
            One-Click Persona Sign-In (Personal & Corporate RBAC)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
            {SEEDED_PERSONAS.map((persona) => (
              <button
                key={persona.id}
                type="button"
                onClick={() => loginAsPersona(persona.role)}
                className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 text-left transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={persona.avatarUrl}
                    alt={persona.name}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-600"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{persona.name}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {persona.roleLabel} · {persona.department}
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-indigo-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {mode === 'login' && 'Sign in to your workspace'}
              {mode === 'register' && 'Create SmartSpend account'}
              {mode === 'forgot' && 'Reset workspace password'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {mode === 'login' && 'Access expenses, budgets, forecasting, and approvals.'}
              {mode === 'register' && 'Provision a personal or corporate profile locally.'}
              {mode === 'forgot' && 'We will simulate sending a secure recovery link.'}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@smartspend.in"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError('');
                      setResetSent(false);
                    }}
                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors"
              >
                Continue with Email & MFA
              </button>

              <p className="text-center text-xs text-slate-500 dark:text-slate-400 pt-2">
                New user?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className="font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700"
                >
                  Create an account
                </button>
              </p>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Ananya Verma"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ananya@smartspend.in"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Department / Scope
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                  >
                    <option value="personal">Personal User</option>
                    <option value="employee">Employee</option>
                    <option value="manager">Manager</option>
                    <option value="finance">Finance / Admin</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors"
              >
                Register & Enter Workspace
              </button>
              <p className="text-center text-xs text-slate-500">
                Already registered?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className="font-medium text-indigo-600 hover:text-indigo-700"
                >
                  Back to sign in
                </button>
              </p>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              {resetSent ? (
                <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                  <p className="font-semibold">Password reset instructions sent</p>
                  <p>
                    A simulated recovery link has been dispatched to{' '}
                    <span className="font-mono">{email}</span>.
                  </p>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Registered Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              )}
              {!resetSent && (
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors"
                >
                  Send Recovery Link
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className="w-full py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900"
              >
                Return to sign in
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Optional MFA Verification Modal */}
      {mfaUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xl">
            <div className="flex items-center gap-2.5 text-indigo-600 mb-3">
              <ShieldCheck className="w-5 h-5" />
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Two-Factor Verification
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
              Signing in as <span className="font-medium text-slate-900 dark:text-white">{mfaUser.name}</span> ({mfaUser.roleLabel}). Enter the 6-digit authenticator code (pre-filled for demo).
            </p>
            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                  className="w-full pl-9 pr-3 py-2 text-base font-mono tracking-widest bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMfaUser(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Verify & Sign In
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
