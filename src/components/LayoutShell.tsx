import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  Bot,
  CheckCheck,
  CheckSquare,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  Moon,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  UploadCloud,
  Users,
  WalletCards,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppView, CurrencyCode, UserRole } from '../types';
import { convertFromINR, formatCurrency, formatExchangeBadge } from '../utils/currency';

interface LayoutShellProps {
  children: React.ReactNode;
}

interface NavItem {
  id: AppView;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
  badge?: number;
}

export const LayoutShell: React.FC<LayoutShellProps> = ({ children }) => {
  const {
    currentUser,
    activeView,
    setActiveView,
    openAddExpense,
    globalSearch,
    setGlobalSearch,
    theme,
    toggleTheme,
    displayCurrency,
    setDisplayCurrency,
    visibleExpenses,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    setSelectedExpenseId,
    switchDemoRole,
    logout,
    resetDemoData,
  } = useApp();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const pendingApprovalsCount = useMemo(
    () =>
      visibleExpenses.filter(
        (e) => e.status === 'Pending Approval' || e.status === 'Submitted'
      ).length,
    [visibleExpenses]
  );

  const fraudFlagCount = useMemo(
    () =>
      visibleExpenses.filter((e) => e.flags.some((f) => !f.resolved)).length,
    [visibleExpenses]
  );

  const navItems: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      Icon: LayoutDashboard,
      roles: ['personal', 'employee', 'manager', 'finance'],
    },
    {
      id: 'expenses',
      label:
        currentUser.role === 'personal' || currentUser.role === 'employee'
          ? 'My Expenses'
          : 'All Expenses',
      Icon: Receipt,
      roles: ['personal', 'employee', 'manager', 'finance'],
    },
    {
      id: 'upload',
      label: 'Receipt OCR & Voice',
      Icon: UploadCloud,
      roles: ['personal', 'employee', 'manager', 'finance'],
    },
    {
      id: 'budgets',
      label: 'Budgets & Goals',
      Icon: WalletCards,
      roles: ['personal', 'employee', 'manager', 'finance'],
    },
    {
      id: 'approvals',
      label: 'Approvals & Policies',
      Icon: CheckSquare,
      roles: ['manager', 'finance'],
      badge: pendingApprovalsCount,
    },
    {
      id: 'insights',
      label: 'AI Insights & Fraud',
      Icon: Sparkles,
      roles: ['personal', 'employee', 'manager', 'finance'],
      badge: fraudFlagCount > 0 ? fraudFlagCount : undefined,
    },
    {
      id: 'analytics',
      label: 'Analytics & Reports',
      Icon: BarChart3,
      roles: ['personal', 'employee', 'manager', 'finance'],
    },
    {
      id: 'team',
      label: 'Team & RBAC',
      Icon: Users,
      roles: ['manager', 'finance'],
    },
    {
      id: 'settings',
      label: 'Settings & Help',
      Icon: Settings,
      roles: ['personal', 'employee', 'manager', 'finance'],
    },
  ];

  const authorizedNav = navItems.filter((item) =>
    item.roles.includes(currentUser.role)
  );

  const activeNavMeta =
    authorizedNav.find((n) => n.id === activeView) ??
    (activeView === 'assistant'
      ? { id: 'assistant' as AppView, label: 'AI Expense Assistant', Icon: Bot }
      : undefined);

  const searchMatches = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    return visibleExpenses
      .filter(
        (e) =>
          e.merchant.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          e.id.toLowerCase().includes(q) ||
          e.employeeName.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [globalSearch, visibleExpenses]);

  const handleNavClick = (id: AppView) => {
    setActiveView(id);
    setMobileNavOpen(false);
  };

  const renderSidebarFooter = (mobile = false) => (
    <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
      {/* Notifications & Theme Quick Controls */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setNotifOpen((o) => !o);
            if (mobile) setMobileNavOpen(false);
          }}
          className="flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Bell className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Alerts</span>
          </span>
          {unreadNotificationCount > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded bg-indigo-600 text-white">
              {unreadNotificationCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle Light and Dark Theme"
          className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Light</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Dark</span>
            </>
          )}
        </button>
      </div>

      {/* User Profile Card */}
      <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg bg-slate-50/70 dark:bg-slate-800/40">
        <img
          src={currentUser.avatarUrl}
          alt={currentUser.name}
          referrerPolicy="no-referrer"
          className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            {currentUser.name}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {currentUser.roleLabel} · {currentUser.department}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={resetDemoData}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Data
        </button>
        <button
          type="button"
          onClick={logout}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 no-print">
        <div className="h-16 px-5 flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-md bg-indigo-600 flex items-center justify-center font-display font-bold text-sm text-white shrink-0">
              S
            </div>
            <div className="min-w-0">
              <span className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-white block whitespace-nowrap">
                SmartSpend AI
              </span>
            </div>
          </div>
          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            {currentUser.role === 'personal' ? 'Personal' : 'Corp'}
          </span>
        </div>

        <nav
          className="flex-1 p-3 space-y-1 overflow-y-auto"
          aria-label="Primary Navigation"
        >
          {authorizedNav.map((item) => {
            const Icon = item.Icon;
            const isActive =
              activeView === item.id ||
              (item.id === 'insights' && activeView === 'assistant') ||
              (item.id === 'approvals' && activeView === 'policies');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {renderSidebarFooter(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded bg-indigo-600 text-white font-display font-bold text-xs flex items-center justify-center">
                  S
                </div>
                <span className="font-display font-bold text-base text-slate-900 dark:text-white">
                  SmartSpend AI
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {authorizedNav.map((item) => {
                const Icon = item.Icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      isActive
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="text-xs font-mono tabular-nums px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            {renderSidebarFooter(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden xl:inline text-slate-400 dark:text-slate-500">
                {currentUser.role === 'personal' ? 'Personal' : 'Enterprise'}
              </span>
              <span className="hidden xl:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="font-display font-semibold text-slate-900 dark:text-white truncate">
                {activeNavMeta?.label ?? 'Dashboard'}
              </span>
            </div>
          </div>

          {/* Global Search Input */}
          <div className="hidden md:block relative flex-1 max-w-xs lg:max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalSearch}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setGlobalSearch(e.target.value);
                setSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && globalSearch.trim()) {
                  setSearchOpen(false);
                  setActiveView('expenses');
                }
              }}
              placeholder="Search merchant, ID, or category..."
              aria-label="Global expense search"
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {globalSearch && (
              <button
                type="button"
                onClick={() => {
                  setGlobalSearch('');
                  setSearchOpen(false);
                }}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {searchOpen && globalSearch.trim().length > 0 && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setSearchOpen(false)}
                />
                <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-40 overflow-hidden">
                  {searchMatches.length === 0 ? (
                    <p className="p-3 text-xs text-slate-500 dark:text-slate-400">
                      No matching expenses in {currentUser.roleLabel} view.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {searchMatches.map((exp) => (
                        <button
                          key={exp.id}
                          type="button"
                          onClick={() => {
                            setSelectedExpenseId(exp.id);
                            setSearchOpen(false);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                              {exp.merchant}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                              {exp.id} · {exp.category} · {exp.date}
                            </p>
                          </div>
                          <span className="text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                            {formatCurrency(
                              convertFromINR(exp.amountInINR, displayCurrency),
                              displayCurrency
                            )}
                          </span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setActiveView('expenses');
                        }}
                        className="w-full px-3 py-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-center"
                      >
                        View all results in Expense Ledger →
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* + Add Expense Primary Split Action */}
            <div className="relative">
              <div className="inline-flex items-center rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs">
                <button
                  type="button"
                  onClick={() => openAddExpense('ocr')}
                  className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 text-xs font-medium whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Add Expense</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAddMenuOpen((o) => !o)}
                  aria-label="Choose expense entry mode"
                  className="px-1.5 py-1.5 border-l border-indigo-500 hover:bg-indigo-700 rounded-r-lg"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>

              {addMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setAddMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-40 p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAddMenuOpen(false);
                        openAddExpense('ocr');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                    >
                      <UploadCloud className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      Receipt OCR Upload
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddMenuOpen(false);
                        openAddExpense('voice');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                    >
                      <Mic className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Voice Entry (EN / HI / MR)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddMenuOpen(false);
                        openAddExpense('manual');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                    >
                      <Receipt className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                      Manual Expense Entry
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Currency Switcher */}
            <div className="hidden xl:flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800">
              <label htmlFor="currency-select" className="sr-only">
                Display Currency
              </label>
              <select
                id="currency-select"
                value={displayCurrency}
                onChange={(e) => setDisplayCurrency(e.target.value as CurrencyCode)}
                className="text-xs font-mono font-medium bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
              {displayCurrency !== 'INR' && (
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 border-l border-slate-200 dark:border-slate-700 pl-1.5 whitespace-nowrap">
                  {formatExchangeBadge(displayCurrency)}
                </span>
              )}
            </div>

            {/* Persistent Role / Workspace Switcher */}
            <div className="flex items-center gap-1.5 border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/50 rounded-lg px-2.5 py-1.5">
              <span className="hidden sm:inline text-[11px] font-medium text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                Role:
              </span>
              <select
                aria-label="Demo Role Switcher"
                value={currentUser.role}
                onChange={(e) => switchDemoRole(e.target.value as UserRole)}
                className="text-xs font-semibold text-indigo-900 dark:text-indigo-100 bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="personal" className="text-slate-900">
                  Personal (Ananya)
                </option>
                <option value="employee" className="text-slate-900">
                  Employee (Aarav)
                </option>
                <option value="manager" className="text-slate-900">
                  Manager (Priya)
                </option>
                <option value="finance" className="text-slate-900">
                  Finance / Admin (Vikram)
                </option>
              </select>
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Toggle notifications"
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                    {unreadNotificationCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Smart Alerts ({unreadNotificationCount} unread)
                      </span>
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                          No notifications for {currentUser.roleLabel}.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              markNotificationRead(n.id);
                              if (n.expenseId) {
                                setSelectedExpenseId(n.expenseId);
                              } else if (n.targetView) {
                                setActiveView(n.targetView);
                              }
                              setNotifOpen(false);
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors ${
                              n.read
                                ? 'bg-white dark:bg-slate-900'
                                : 'bg-indigo-50/40 dark:bg-indigo-950/30'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                                {n.category === 'fraud' && (
                                  <ShieldAlert className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                )}
                                <span>{n.title}</span>
                              </p>
                              {!n.read && (
                                <span className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400 shrink-0">
                                  New
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">
                              {n.message}
                            </p>
                            <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 mt-1 tabular-nums">
                              {new Date(n.timestamp).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
