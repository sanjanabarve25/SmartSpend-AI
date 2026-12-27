import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  AppView,
  AssistantLanguage,
  AuditLogEntry,
  CurrencyCode,
  DepartmentBudget,
  ExpenseCategory,
  ExpenseRecord,
  ExpenseStatus,
  ExtractedSnapshot,
  ExtractionConfidence,
  IncomeRecord,
  LineItem,
  NotificationItem,
  NotificationPreferences,
  PolicyRule,
  ReceiptAsset,
  SavingsGoal,
  SubscriptionItem,
  ThemeMode,
  UserPersona,
  UserRole,
  WorkspaceMode,
} from '../types';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_DEPARTMENT_BUDGETS,
  INITIAL_EXPENSES,
  INITIAL_GOALS,
  INITIAL_INCOMES,
  INITIAL_NOTIFICATION_PREFS,
  INITIAL_NOTIFICATIONS,
  INITIAL_POLICY_RULES,
  INITIAL_SUBSCRIPTIONS,
  INITIAL_TEAM_MEMBERS,
  SEEDED_PERSONAS,
} from '../data/mockData';
import { convertToINR } from '../utils/currency';
import { computeReceiptFingerprint, evaluateFraudRisk } from '../utils/intelligenceEngine';
import { evaluateExpensePolicies } from '../utils/policyEngine';

const STORAGE_KEY = 'smartspend_ai_state_v2';

const DEFAULT_CATEGORIES: string[] = [
  'Travel',
  'Food',
  'Accommodation',
  'Utilities',
  'Office Supplies',
  'Subscriptions',
  'Healthcare',
];

interface PersistedState {
  isAuthenticated: boolean;
  activeUserId: string;
  registeredUsers: UserPersona[];
  expenses: ExpenseRecord[];
  categories: string[];
  policyRules: PolicyRule[];
  auditLogs: AuditLogEntry[];
  notifications: NotificationItem[];
  displayCurrency: CurrencyCode;
  theme: ThemeMode;
  workspaceMode: WorkspaceMode;
  assistantLanguage: AssistantLanguage;
  monthlyLimitINR: number;
  incomes: IncomeRecord[];
  goals: SavingsGoal[];
  subscriptions: SubscriptionItem[];
  departmentBudgets: DepartmentBudget[];
  notificationPrefs: NotificationPreferences;
}

export interface CreateExpensePayload {
  idempotencyKey?: string;
  inputSource?: 'manual' | 'ocr' | 'voice';
  merchant: string;
  date: string;
  totalAmount: number;
  receiptGrossAmount?: number;
  nonReimbursableAmount?: number;
  taxAmount: number;
  currency: CurrencyCode;
  category: ExpenseCategory;
  aiSuggestedCategory: ExpenseCategory;
  description: string;
  billNumber?: string;
  lineItems: LineItem[];
  status: 'Draft' | 'Submitted' | 'Pending Approval';
  receipt?: ReceiptAsset;
  aiExtractedOriginal?: ExtractedSnapshot;
  confidence?: ExtractionConfidence;
  userCorrectedFields?: string[];
}

interface AppContextValue {
  isAuthenticated: boolean;
  currentUser: UserPersona;
  allUsers: UserPersona[];
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  uploadInitialMode: 'ocr' | 'voice' | 'manual';
  setUploadInitialMode: (mode: 'ocr' | 'voice' | 'manual') => void;
  openAddExpense: (mode: 'ocr' | 'voice' | 'manual') => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  workspaceMode: WorkspaceMode;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  assistantLanguage: AssistantLanguage;
  setAssistantLanguage: (lang: AssistantLanguage) => void;
  displayCurrency: CurrencyCode;
  setDisplayCurrency: (currency: CurrencyCode) => void;
  monthlyLimitINR: number;
  setMonthlyLimitINR: (limitINR: number) => void;
  expenses: ExpenseRecord[];
  visibleExpenses: ExpenseRecord[];
  incomes: IncomeRecord[];
  visibleIncomes: IncomeRecord[];
  addIncome: (income: Omit<IncomeRecord, 'id' | 'userId'>) => void;
  removeIncome: (id: string) => void;
  goals: SavingsGoal[];
  visibleGoals: SavingsGoal[];
  addGoal: (goal: Omit<SavingsGoal, 'id' | 'userId'>) => void;
  contributeToGoal: (id: string, amountINR: number) => void;
  removeGoal: (id: string) => void;
  subscriptions: SubscriptionItem[];
  visibleSubscriptions: SubscriptionItem[];
  addSubscription: (sub: Omit<SubscriptionItem, 'id' | 'userId'>) => void;
  toggleSubscription: (id: string) => void;
  markSubscriptionPaid: (id: string) => void;
  departmentBudgets: DepartmentBudget[];
  updateDepartmentBudget: (id: string, updates: Partial<DepartmentBudget>) => void;
  notificationPrefs: NotificationPreferences;
  updateNotificationPrefs: (updates: Partial<NotificationPreferences>) => void;
  categories: string[];
  addCategory: (name: string) => { ok: boolean; error?: string };
  removeCategory: (name: string) => void;
  policyRules: PolicyRule[];
  auditLogs: AuditLogEntry[];
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  selectedExpenseId: string | null;
  setSelectedExpenseId: (id: string | null) => void;
  loginAsPersona: (role: UserRole) => void;
  loginWithEmail: (email: string) => { ok: boolean; requiresMfa?: boolean; user?: UserPersona; error?: string };
  completeMfaLogin: (userId: string) => void;
  registerUser: (name: string, email: string, department: string, role: UserRole) => void;
  logout: () => void;
  switchDemoRole: (role: UserRole) => void;
  addTeamMember: (member: Omit<UserPersona, 'id' | 'avatarUrl' | 'roleLabel' | 'mfaEnabled'>) => void;
  updateTeamMember: (id: string, updates: Partial<UserPersona>) => void;
  createExpense: (payload: CreateExpensePayload) => ExpenseRecord;
  updateAndResubmitExpense: (
    expenseId: string,
    updates: Partial<CreateExpensePayload>,
    newStatus?: ExpenseStatus
  ) => void;
  approveExpense: (expenseId: string, note?: string) => void;
  markExpensePaid: (expenseId: string) => void;
  markBatchPaid: (expenseIds: string[]) => void;
  rejectExpense: (expenseId: string, reason: string) => void;
  requestCorrection: (expenseId: string, note: string) => void;
  resolveFlag: (expenseId: string, flagId: string, resolutionNote: string) => void;
  addExpenseNote: (expenseId: string, note: string) => void;
  updatePolicyRule: (ruleId: string, updates: Partial<PolicyRule>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

const ROLE_LABEL_MAP: Record<UserRole, string> = {
  personal: 'Personal User',
  employee: 'Employee',
  manager: 'Manager',
  finance: 'Finance / Admin',
};

function defaultState(): PersistedState {
  return {
    isAuthenticated: true,
    activeUserId: SEEDED_PERSONAS[0].id,
    registeredUsers: INITIAL_TEAM_MEMBERS.concat(
      SEEDED_PERSONAS.filter((p) => p.role === 'personal')
    ),
    expenses: INITIAL_EXPENSES,
    categories: DEFAULT_CATEGORIES,
    policyRules: INITIAL_POLICY_RULES,
    auditLogs: INITIAL_AUDIT_LOGS,
    notifications: INITIAL_NOTIFICATIONS,
    displayCurrency: 'INR',
    theme: 'light',
    workspaceMode: 'corporate',
    assistantLanguage: 'en',
    monthlyLimitINR: 35000,
    incomes: INITIAL_INCOMES,
    goals: INITIAL_GOALS,
    subscriptions: INITIAL_SUBSCRIPTIONS,
    departmentBudgets: INITIAL_DEPARTMENT_BUDGETS,
    notificationPrefs: INITIAL_NOTIFICATION_PREFS,
  };
}

function loadInitialState(): PersistedState {
  const base = defaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (parsed && Array.isArray(parsed.expenses) && Array.isArray(parsed.policyRules)) {
        return {
          ...base,
          ...parsed,
          categories:
            Array.isArray(parsed.categories) && parsed.categories.length > 0
              ? parsed.categories
              : DEFAULT_CATEGORIES,
          incomes: Array.isArray(parsed.incomes) ? parsed.incomes : base.incomes,
          goals: Array.isArray(parsed.goals) ? parsed.goals : base.goals,
          subscriptions: Array.isArray(parsed.subscriptions)
            ? parsed.subscriptions
            : base.subscriptions,
          departmentBudgets: Array.isArray(parsed.departmentBudgets)
            ? parsed.departmentBudgets
            : base.departmentBudgets,
          notificationPrefs: parsed.notificationPrefs ?? base.notificationPrefs,
        };
      }
    }
  } catch {
    // ignore storage corruption
  }
  return base;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const [activeView, setActiveViewState] = useState<AppView>('dashboard');
  const [selectedExpenseId, setSelectedExpenseId] = useState<string | null>(null);
  const [uploadInitialMode, setUploadInitialMode] = useState<'ocr' | 'voice' | 'manual'>('ocr');
  const [globalSearch, setGlobalSearch] = useState<string>('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
  }, [state.theme]);

  const currentUser = useMemo(() => {
    return (
      state.registeredUsers.find((u) => u.id === state.activeUserId) ??
      state.registeredUsers[0] ??
      SEEDED_PERSONAS[0]
    );
  }, [state.registeredUsers, state.activeUserId]);

  const setActiveView = (view: AppView) => {
    const normalizedView: AppView = view === 'policies' ? 'approvals' : view;
    if (
      (normalizedView === 'approvals' || normalizedView === 'team') &&
      (currentUser.role === 'employee' || currentUser.role === 'personal')
    ) {
      setActiveViewState('dashboard');
      return;
    }
    setActiveViewState(normalizedView);
  };

  useEffect(() => {
    if (
      (activeView === 'approvals' || activeView === 'team') &&
      (currentUser.role === 'employee' || currentUser.role === 'personal')
    ) {
      setActiveViewState('dashboard');
    }
  }, [currentUser.role, activeView]);

  const openAddExpense = (mode: 'ocr' | 'voice' | 'manual') => {
    setUploadInitialMode(mode);
    setActiveViewState('upload');
  };

  const visibleExpenses = useMemo(() => {
    if (currentUser.role === 'personal' || currentUser.role === 'employee') {
      return state.expenses.filter((e) => e.employeeId === currentUser.id);
    }
    return state.expenses.filter((e) => e.workspaceScope !== 'personal');
  }, [state.expenses, currentUser]);

  const visibleIncomes = useMemo(() => {
    if (currentUser.role === 'personal' || currentUser.role === 'employee') {
      return state.incomes.filter((i) => i.userId === currentUser.id);
    }
    return state.incomes;
  }, [state.incomes, currentUser]);

  const visibleGoals = useMemo(() => {
    if (currentUser.role === 'personal' || currentUser.role === 'employee') {
      return state.goals.filter((g) => g.userId === currentUser.id);
    }
    return state.goals;
  }, [state.goals, currentUser]);

  const visibleSubscriptions = useMemo(() => {
    if (currentUser.role === 'personal' || currentUser.role === 'employee') {
      return state.subscriptions.filter((s) => s.userId === currentUser.id);
    }
    return state.subscriptions;
  }, [state.subscriptions, currentUser]);

  const roleNotifications = useMemo(() => {
    return state.notifications.filter(
      (n) =>
        n.recipientRole === 'all' ||
        (n.recipientRole === currentUser.role &&
          (!n.recipientId || n.recipientId === currentUser.id))
    );
  }, [state.notifications, currentUser]);

  const unreadNotificationCount = useMemo(
    () => roleNotifications.filter((n) => !n.read).length,
    [roleNotifications]
  );

  const toggleTheme = () => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'light' ? 'dark' : 'light',
    }));
  };

  const setTheme = (theme: ThemeMode) => {
    setState((prev) => ({ ...prev, theme }));
  };

  const setWorkspaceMode = (mode: WorkspaceMode) => {
    const targetRole: UserRole = mode === 'personal' ? 'personal' : 'employee';
    const target = state.registeredUsers.find((u) => u.role === targetRole);
    setState((prev) => ({
      ...prev,
      workspaceMode: mode,
      activeUserId:
        mode === 'personal'
          ? target?.id ?? prev.activeUserId
          : currentUser.role === 'personal'
          ? target?.id ?? prev.activeUserId
          : prev.activeUserId,
    }));
  };

  const setAssistantLanguage = (lang: AssistantLanguage) => {
    setState((prev) => ({ ...prev, assistantLanguage: lang }));
  };

  const setMonthlyLimitINR = (limitINR: number) => {
    const clean = Math.max(1000, Math.round(limitINR));
    setState((prev) => ({ ...prev, monthlyLimitINR: clean }));
  };

  const switchDemoRole = (role: UserRole) => {
    const target = state.registeredUsers.find((u) => u.role === role);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      activeUserId: target.id,
      workspaceMode: role === 'personal' ? 'personal' : 'corporate',
    }));
  };

  const loginAsPersona = (role: UserRole) => {
    switchDemoRole(role);
    setActiveViewState('dashboard');
  };

  const loginWithEmail = (email: string) => {
    const normalized = email.trim().toLowerCase();
    const user = state.registeredUsers.find(
      (u) => u.email.toLowerCase() === normalized
    );
    if (!user) {
      return {
        ok: false,
        error: 'Account not found. Use one of the demo emails or register a new profile.',
      };
    }
    if (user.mfaEnabled) {
      return { ok: true, requiresMfa: true, user };
    }
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      activeUserId: user.id,
      workspaceMode: user.role === 'personal' ? 'personal' : 'corporate',
    }));
    setActiveViewState('dashboard');
    return { ok: true, requiresMfa: false, user };
  };

  const completeMfaLogin = (userId: string) => {
    const user = state.registeredUsers.find((u) => u.id === userId);
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      activeUserId: userId,
      workspaceMode: user?.role === 'personal' ? 'personal' : 'corporate',
    }));
    setActiveViewState('dashboard');
  };

  const registerUser = (
    name: string,
    email: string,
    department: string,
    role: UserRole
  ) => {
    const newUser: UserPersona = {
      id: `usr-${Date.now()}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role,
      roleLabel: ROLE_LABEL_MAP[role],
      department: department.trim() || (role === 'personal' ? 'Personal Finance' : 'Operations'),
      managerName: role === 'employee' ? 'Priya Nair' : undefined,
      spendingTier: role === 'finance' ? 'Executive' : role === 'manager' ? 'Senior' : 'Standard',
      active: true,
      avatarUrl: SEEDED_PERSONAS[0].avatarUrl,
      mfaEnabled: false,
    };
    setState((prev) => ({
      ...prev,
      registeredUsers: [...prev.registeredUsers, newUser],
      activeUserId: newUser.id,
      isAuthenticated: true,
      workspaceMode: role === 'personal' ? 'personal' : 'corporate',
    }));
    setActiveViewState('dashboard');
  };

  const logout = () => {
    setState((prev) => ({ ...prev, isAuthenticated: false }));
    setSelectedExpenseId(null);
  };

  const setDisplayCurrency = (currency: CurrencyCode) => {
    setState((prev) => ({ ...prev, displayCurrency: currency }));
  };

  const addTeamMember = (
    member: Omit<UserPersona, 'id' | 'avatarUrl' | 'roleLabel' | 'mfaEnabled'>
  ) => {
    if (currentUser.role !== 'finance') return;
    const nowIso = new Date().toISOString();
    const newMember: UserPersona = {
      ...member,
      id: `usr-${Date.now()}`,
      roleLabel: ROLE_LABEL_MAP[member.role],
      avatarUrl: SEEDED_PERSONAS[0].avatarUrl,
      mfaEnabled: true,
      active: true,
    };
    const audit: AuditLogEntry = {
      id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
      timestamp: nowIso,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'EMPLOYEE_ADDED',
      targetId: newMember.id,
      targetLabel: `${newMember.name} (${newMember.roleLabel})`,
      details: `Added to ${newMember.department} under ${newMember.managerName || 'Leadership'}.`,
    };
    setState((prev) => ({
      ...prev,
      registeredUsers: [...prev.registeredUsers, newMember],
      auditLogs: [audit, ...prev.auditLogs],
    }));
  };

  const updateTeamMember = (id: string, updates: Partial<UserPersona>) => {
    if (currentUser.role !== 'finance') return;
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const target = prev.registeredUsers.find((u) => u.id === id);
      if (!target) return prev;
      const nextRole = updates.role ?? target.role;
      const updatedUser: UserPersona = {
        ...target,
        ...updates,
        roleLabel: ROLE_LABEL_MAP[nextRole],
      };
      const audit: AuditLogEntry = {
        id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
        timestamp: nowIso,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'EMPLOYEE_UPDATED',
        targetId: id,
        targetLabel: updatedUser.name,
        details: `Updated role/status: ${updatedUser.roleLabel} · ${updatedUser.active !== false ? 'Active' : 'Inactive'}.`,
      };
      return {
        ...prev,
        registeredUsers: prev.registeredUsers.map((u) => (u.id === id ? updatedUser : u)),
        auditLogs: [audit, ...prev.auditLogs],
      };
    });
  };

  const addIncome = (income: Omit<IncomeRecord, 'id' | 'userId'>) => {
    const record: IncomeRecord = {
      ...income,
      id: `INC-${Date.now()}`,
      userId: currentUser.id,
    };
    setState((prev) => ({
      ...prev,
      incomes: [record, ...prev.incomes],
    }));
  };

  const removeIncome = (id: string) => {
    setState((prev) => ({
      ...prev,
      incomes: prev.incomes.filter((i) => i.id !== id),
    }));
  };

  const addGoal = (goal: Omit<SavingsGoal, 'id' | 'userId'>) => {
    const newGoal: SavingsGoal = {
      ...goal,
      id: `GOAL-${Date.now()}`,
      userId: currentUser.id,
    };
    setState((prev) => ({
      ...prev,
      goals: [...prev.goals, newGoal],
    }));
  };

  const contributeToGoal = (id: string, amountINR: number) => {
    if (amountINR <= 0) return;
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id === id
          ? { ...g, currentAmountINR: Math.round((g.currentAmountINR + amountINR) * 100) / 100 }
          : g
      ),
    }));
  };

  const removeGoal = (id: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== id),
    }));
  };

  const addSubscription = (sub: Omit<SubscriptionItem, 'id' | 'userId'>) => {
    const newSub: SubscriptionItem = {
      ...sub,
      id: `SUB-${Date.now()}`,
      userId: currentUser.id,
    };
    setState((prev) => ({
      ...prev,
      subscriptions: [newSub, ...prev.subscriptions],
    }));
  };

  const toggleSubscription = (id: string) => {
    setState((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.map((s) =>
        s.id === id ? { ...s, active: !s.active } : s
      ),
    }));
  };

  const markSubscriptionPaid = (id: string) => {
    const sub = state.subscriptions.find((s) => s.id === id);
    if (!sub) return;
    const today = new Date().toISOString().slice(0, 10);
    createExpense({
      inputSource: 'manual',
      merchant: sub.merchant,
      date: today,
      totalAmount: sub.amountINR,
      taxAmount: Math.round(sub.amountINR * 0.15 * 100) / 100,
      currency: 'INR',
      category: sub.category,
      aiSuggestedCategory: sub.category,
      description: `Recurring ${sub.type}: ${sub.name}`,
      lineItems: [
        {
          id: `li-sub-${Date.now()}`,
          description: sub.name,
          quantity: 1,
          unitPrice: sub.amountINR,
          total: sub.amountINR,
          category: sub.category,
          reimbursable: true,
        },
      ],
      status: currentUser.role === 'personal' ? 'Submitted' : 'Pending Approval',
    });

    const [y, m, d] = sub.nextDueDate.split('-').map(Number);
    const nextDt = new Date(y || 2026, (m || 12) - 1, d || 15);
    if (sub.cadence === 'Monthly') nextDt.setMonth(nextDt.getMonth() + 1);
    else if (sub.cadence === 'Quarterly') nextDt.setMonth(nextDt.getMonth() + 3);
    else nextDt.setFullYear(nextDt.getFullYear() + 1);

    const nextDueDate = nextDt.toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.map((s) =>
        s.id === id ? { ...s, lastPaidDate: today, nextDueDate } : s
      ),
    }));
  };

  const updateDepartmentBudget = (id: string, updates: Partial<DepartmentBudget>) => {
    if (currentUser.role !== 'finance') return;
    setState((prev) => ({
      ...prev,
      departmentBudgets: prev.departmentBudgets.map((d) =>
        d.id === id ? { ...d, ...updates } : d
      ),
    }));
  };

  const updateNotificationPrefs = (updates: Partial<NotificationPreferences>) => {
    setState((prev) => ({
      ...prev,
      notificationPrefs: { ...prev.notificationPrefs, ...updates },
    }));
  };

  const createExpense = (payload: CreateExpensePayload): ExpenseRecord => {
    if (payload.idempotencyKey) {
      const existing = state.expenses.find(
        (e) => e.idempotencyKey && e.idempotencyKey === payload.idempotencyKey
      );
      if (existing) {
        return existing;
      }
    }

    const nowIso = new Date().toISOString();
    const id = `EXP-2026-${Math.floor(1050 + Math.random() * 8900)}`;
    const amountInINR = convertToINR(payload.totalAmount, payload.currency);

    const receiptHash = payload.receipt
      ? payload.receipt.receiptHash ??
        computeReceiptFingerprint({
          fileName: payload.receipt.fileName,
          fileSizeBytes: payload.receipt.fileSizeBytes,
          merchant: payload.merchant,
          date: payload.date,
          totalAmount: payload.totalAmount,
          billNumber: payload.billNumber ?? payload.receipt.billNumber,
        })
      : undefined;

    const enrichedReceipt: ReceiptAsset | undefined = payload.receipt
      ? {
          ...payload.receipt,
          receiptHash,
          billNumber: payload.billNumber ?? payload.receipt.billNumber,
        }
      : undefined;

    const flags = evaluateExpensePolicies(
      {
        employeeId: currentUser.id,
        merchant: payload.merchant,
        date: payload.date,
        totalAmount: payload.totalAmount,
        currency: payload.currency,
        category: payload.category,
        hasReceipt: Boolean(enrichedReceipt),
        receiptHash,
        billNumber: payload.billNumber,
        lineItems: payload.lineItems,
      },
      state.expenses,
      state.policyRules
    );

    const isPersonal = currentUser.role === 'personal';
    const effectiveStatus: ExpenseStatus =
      isPersonal && payload.status !== 'Draft' ? 'Paid' : payload.status;

    const newRecord: ExpenseRecord = {
      id,
      idempotencyKey: payload.idempotencyKey,
      workspaceScope: isPersonal ? 'personal' : 'corporate',
      inputSource: payload.inputSource ?? (enrichedReceipt ? 'ocr' : 'manual'),
      employeeId: currentUser.id,
      employeeName: currentUser.name,
      department: currentUser.department,
      merchant: payload.merchant,
      date: payload.date,
      totalAmount: payload.totalAmount,
      receiptGrossAmount: payload.receiptGrossAmount ?? payload.totalAmount,
      nonReimbursableAmount: payload.nonReimbursableAmount ?? 0,
      taxAmount: payload.taxAmount,
      currency: payload.currency,
      amountInINR,
      category: payload.category,
      aiSuggestedCategory: payload.aiSuggestedCategory,
      description: payload.description,
      billNumber: payload.billNumber,
      lineItems: payload.lineItems,
      status: effectiveStatus,
      receipt: enrichedReceipt,
      aiExtractedOriginal: payload.aiExtractedOriginal,
      confidence: payload.confidence,
      userCorrectedFields: payload.userCorrectedFields,
      flags,
      approvalHistory: [
        {
          id: `ah-${Date.now()}`,
          timestamp: nowIso,
          actorName: currentUser.name,
          actorRole: currentUser.role,
          action: payload.status === 'Draft' ? 'Created' : 'Submitted',
          note:
            payload.status === 'Draft'
              ? 'Saved as draft'
              : flags.length > 0
              ? `Submitted via ${payload.inputSource ?? 'form'} with ${flags.length} alert(s)`
              : `Logged cleanly via ${payload.inputSource ?? 'form'}`,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const fraud = evaluateFraudRisk(newRecord, state.expenses);

    const newAudit: AuditLogEntry = {
      id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
      timestamp: nowIso,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: payload.status === 'Draft' ? 'EXPENSE_DRAFT_SAVED' : 'EXPENSE_SUBMITTED',
      targetId: id,
      targetLabel: `${payload.merchant} (₹${amountInINR.toFixed(2)})`,
      details:
        flags.length > 0
          ? `Submitted with flags: ${flags.map((f) => f.title).join(', ')}`
          : `Expense created without policy flags (Fraud risk: ${fraud.score}/100).`,
    };

    const extraNotifs: NotificationItem[] = [];
    if (payload.status !== 'Draft' && !isPersonal && state.notificationPrefs.approvalUpdates) {
      extraNotifs.push({
        id: `notif-${Date.now()}`,
        recipientRole: 'manager',
        category: flags.length > 0 ? 'fraud' : 'approval',
        title: flags.length > 0 ? `Flagged Claim: ${payload.merchant}` : `New Claim: ${payload.merchant}`,
        message: `${currentUser.name} submitted ${id} for ₹${amountInINR.toFixed(2)} (Risk: ${fraud.score}/100).`,
        timestamp: nowIso,
        read: false,
        expenseId: id,
        targetView: 'approvals',
        type: flags.length > 0 ? 'warning' : 'info',
      });
    }

    if (
      state.notificationPrefs.fraudAndDuplicates &&
      (fraud.level === 'High' || flags.some((f) => f.type === 'duplicate'))
    ) {
      extraNotifs.push({
        id: `notif-fraud-${Date.now() + 1}`,
        recipientRole: isPersonal ? 'personal' : 'finance',
        recipientId: isPersonal ? currentUser.id : undefined,
        category: 'fraud',
        title: `AI Fraud / Duplicate Alert: ${payload.merchant}`,
        message: `${id} scored ${fraud.score}/100 risk. Review duplicate & anomaly checks immediately.`,
        timestamp: nowIso,
        read: false,
        expenseId: id,
        targetView: 'insights',
        type: 'error',
      });
    }

    // Budget alert check
    const ym = payload.date.slice(0, 7);
    const monthTotalAfter =
      state.expenses
        .filter((e) => e.employeeId === currentUser.id && e.date.startsWith(ym) && e.status !== 'Rejected')
        .reduce((s, e) => s + e.amountInINR, 0) + amountInINR;

    if (
      state.notificationPrefs.budgetAlerts &&
      monthTotalAfter >= state.monthlyLimitINR * 0.85
    ) {
      extraNotifs.push({
        id: `notif-bgt-${Date.now() + 2}`,
        recipientRole: currentUser.role,
        recipientId: currentUser.id,
        category: 'budget',
        title: 'Monthly Spending Limit Alert',
        message: `You have reached ${Math.round((monthTotalAfter / state.monthlyLimitINR) * 100)}% of your ₹${state.monthlyLimitINR.toLocaleString('en-IN')} monthly ceiling.`,
        timestamp: nowIso,
        read: false,
        targetView: 'budgets',
        type: monthTotalAfter > state.monthlyLimitINR ? 'error' : 'warning',
      });
    }

    setState((prev) => ({
      ...prev,
      expenses: [newRecord, ...prev.expenses],
      auditLogs: [newAudit, ...prev.auditLogs],
      notifications: [...extraNotifs, ...prev.notifications],
    }));

    return newRecord;
  };

  const updateAndResubmitExpense = (
    expenseId: string,
    updates: Partial<CreateExpensePayload>,
    newStatus: ExpenseStatus = 'Pending Approval'
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const target = prev.expenses.find((e) => e.id === expenseId);
      if (!target) return prev;

      const merchant = updates.merchant ?? target.merchant;
      const date = updates.date ?? target.date;
      const totalAmount = updates.totalAmount ?? target.totalAmount;
      const currency = updates.currency ?? target.currency;
      const category = updates.category ?? target.category;
      const receipt = updates.receipt ?? target.receipt;
      const billNumber = updates.billNumber ?? target.billNumber;
      const amountInINR = convertToINR(totalAmount, currency);

      const flags = evaluateExpensePolicies(
        {
          id: expenseId,
          employeeId: target.employeeId,
          merchant,
          date,
          totalAmount,
          currency,
          category,
          hasReceipt: Boolean(receipt),
          receiptHash: receipt?.receiptHash,
          billNumber,
          lineItems: updates.lineItems ?? target.lineItems,
        },
        prev.expenses,
        prev.policyRules,
        target.flags
      );

      const updatedExpense: ExpenseRecord = {
        ...target,
        merchant,
        date,
        totalAmount,
        receiptGrossAmount: updates.receiptGrossAmount ?? target.receiptGrossAmount ?? totalAmount,
        nonReimbursableAmount: updates.nonReimbursableAmount ?? target.nonReimbursableAmount ?? 0,
        taxAmount: updates.taxAmount ?? target.taxAmount,
        currency,
        amountInINR,
        category,
        billNumber,
        description: updates.description ?? target.description,
        lineItems: updates.lineItems ?? target.lineItems,
        receipt,
        status: newStatus,
        correctionNote: newStatus === 'Pending Approval' ? undefined : target.correctionNote,
        flags,
        updatedAt: nowIso,
        approvalHistory: [
          ...target.approvalHistory,
          {
            id: `ah-${Date.now()}`,
            timestamp: nowIso,
            actorName: currentUser.name,
            actorRole: currentUser.role,
            action: 'Resubmitted',
            note: 'Updated details and resubmitted for review',
          },
        ],
      };

      const audit: AuditLogEntry = {
        id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
        timestamp: nowIso,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'EXPENSE_RESUBMITTED',
        targetId: expenseId,
        targetLabel: `${merchant} (₹${amountInINR.toFixed(2)})`,
        details: 'Claim updated and resubmitted for manager approval.',
      };

      return {
        ...prev,
        expenses: prev.expenses.map((e) => (e.id === expenseId ? updatedExpense : e)),
        auditLogs: [audit, ...prev.auditLogs],
      };
    });
  };

  const approveExpense = (expenseId: string, note?: string) => {
    if (currentUser.role === 'employee' || currentUser.role === 'personal') return;
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const target = prev.expenses.find((e) => e.id === expenseId);
      if (!target) return prev;
      const updated: ExpenseRecord = {
        ...target,
        status: 'Approved',
        updatedAt: nowIso,
        approvalHistory: [
          ...target.approvalHistory,
          {
            id: `ah-${Date.now()}`,
            timestamp: nowIso,
            actorName: currentUser.name,
            actorRole: currentUser.role,
            action: 'Approved',
            note: note || 'Approved by reviewer',
          },
        ],
      };
      const audit: AuditLogEntry = {
        id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
        timestamp: nowIso,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'EXPENSE_APPROVED',
        targetId: expenseId,
        targetLabel: `${target.merchant} (₹${target.amountInINR.toFixed(2)})`,
        details: note || 'Claim approved for reimbursement.',
      };
      const notif: NotificationItem = {
        id: `notif-${Date.now()}`,
        recipientRole: 'employee',
        recipientId: target.employeeId,
        category: 'approval',
        title: `Claim Approved: ${target.merchant}`,
        message: `${target.id} (₹${target.amountInINR.toFixed(2)}) was approved by ${currentUser.name}.`,
        timestamp: nowIso,
        read: false,
        expenseId,
        targetView: 'expenses',
        type: 'success',
      };
      return {
        ...prev,
        expenses: prev.expenses.map((e) => (e.id === expenseId ? updated : e)),
        auditLogs: [audit, ...prev.auditLogs],
        notifications: [notif, ...prev.notifications],
      };
    });
  };

  const markExpensePaid = (expenseId: string) => {
    if (currentUser.role !== 'finance') return;
    const nowIso = new Date().toISOString();
    const payoutRef = `NEFT-DEC-${expenseId.slice(-4)}`;
    setState((prev) => {
      const target = prev.expenses.find((e) => e.id === expenseId);
      if (!target) return prev;
      const updated: ExpenseRecord = {
        ...target,
        status: 'Paid',
        reimbursementRef: payoutRef,
        reimbursedAt: nowIso,
        updatedAt: nowIso,
        approvalHistory: [
          ...target.approvalHistory,
          {
            id: `ah-${Date.now()}`,
            timestamp: nowIso,
            actorName: currentUser.name,
            actorRole: currentUser.role,
            action: 'Marked Paid',
            note: `Disbursed via Finance settlement (${payoutRef})`,
          },
        ],
      };
      const audit: AuditLogEntry = {
        id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
        timestamp: nowIso,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'REIMBURSEMENT_PAID',
        targetId: expenseId,
        targetLabel: `${target.merchant} (₹${target.amountInINR.toFixed(2)})`,
        details: `Reimbursement disbursed via ${payoutRef}.`,
      };
      const notif: NotificationItem = {
        id: `notif-${Date.now()}`,
        recipientRole: 'employee',
        recipientId: target.employeeId,
        category: 'approval',
        title: `Reimbursement Paid: ${target.merchant}`,
        message: `${target.id} (₹${target.amountInINR.toFixed(2)}) settled under ref ${payoutRef}.`,
        timestamp: nowIso,
        read: false,
        expenseId,
        targetView: 'expenses',
        type: 'success',
      };
      return {
        ...prev,
        expenses: prev.expenses.map((e) => (e.id === expenseId ? updated : e)),
        auditLogs: [audit, ...prev.auditLogs],
        notifications: [notif, ...prev.notifications],
      };
    });
  };

  const markBatchPaid = (expenseIds: string[]) => {
    if (currentUser.role !== 'finance' || expenseIds.length === 0) return;
    expenseIds.forEach((id) => markExpensePaid(id));
  };

  const rejectExpense = (expenseId: string, reason: string) => {
    if (currentUser.role === 'employee' || currentUser.role === 'personal' || !reason.trim()) return;
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const target = prev.expenses.find((e) => e.id === expenseId);
      if (!target) return prev;
      const updated: ExpenseRecord = {
        ...target,
        status: 'Rejected',
        rejectionReason: reason.trim(),
        updatedAt: nowIso,
        approvalHistory: [
          ...target.approvalHistory,
          {
            id: `ah-${Date.now()}`,
            timestamp: nowIso,
            actorName: currentUser.name,
            actorRole: currentUser.role,
            action: 'Rejected',
            note: reason.trim(),
          },
        ],
      };
      const audit: AuditLogEntry = {
        id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
        timestamp: nowIso,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'EXPENSE_REJECTED',
        targetId: expenseId,
        targetLabel: `${target.merchant} (₹${target.amountInINR.toFixed(2)})`,
        details: `Rejected with reason: ${reason.trim()}`,
      };
      const notif: NotificationItem = {
        id: `notif-${Date.now()}`,
        recipientRole: 'employee',
        recipientId: target.employeeId,
        category: 'approval',
        title: `Claim Rejected: ${target.merchant}`,
        message: `${target.id} was rejected: "${reason.trim()}"`,
        timestamp: nowIso,
        read: false,
        expenseId,
        targetView: 'expenses',
        type: 'error',
      };
      return {
        ...prev,
        expenses: prev.expenses.map((e) => (e.id === expenseId ? updated : e)),
        auditLogs: [audit, ...prev.auditLogs],
        notifications: [notif, ...prev.notifications],
      };
    });
  };

  const requestCorrection = (expenseId: string, note: string) => {
    if (currentUser.role === 'employee' || currentUser.role === 'personal' || !note.trim()) return;
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const target = prev.expenses.find((e) => e.id === expenseId);
      if (!target) return prev;
      const updated: ExpenseRecord = {
        ...target,
        status: 'Correction Requested',
        correctionNote: note.trim(),
        updatedAt: nowIso,
        approvalHistory: [
          ...target.approvalHistory,
          {
            id: `ah-${Date.now()}`,
            timestamp: nowIso,
            actorName: currentUser.name,
            actorRole: currentUser.role,
            action: 'Correction Requested',
            note: note.trim(),
          },
        ],
      };
      const audit: AuditLogEntry = {
        id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
        timestamp: nowIso,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'CORRECTION_REQUESTED',
        targetId: expenseId,
        targetLabel: `${target.merchant} (₹${target.amountInINR.toFixed(2)})`,
        details: `Sent back for correction: ${note.trim()}`,
      };
      const notif: NotificationItem = {
        id: `notif-${Date.now()}`,
        recipientRole: 'employee',
        recipientId: target.employeeId,
        category: 'approval',
        title: `Correction Requested: ${target.merchant}`,
        message: `${currentUser.name} requested changes on ${target.id}: "${note.trim()}"`,
        timestamp: nowIso,
        read: false,
        expenseId,
        targetView: 'expenses',
        type: 'warning',
      };
      return {
        ...prev,
        expenses: prev.expenses.map((e) => (e.id === expenseId ? updated : e)),
        auditLogs: [audit, ...prev.auditLogs],
        notifications: [notif, ...prev.notifications],
      };
    });
  };

  const resolveFlag = (expenseId: string, flagId: string, resolutionNote: string) => {
    if (currentUser.role === 'employee' || !resolutionNote.trim()) return;
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const target = prev.expenses.find((e) => e.id === expenseId);
      if (!target) return prev;
      const targetFlag = target.flags.find((f) => f.id === flagId);
      const updatedFlags = target.flags.map((f) =>
        f.id === flagId
          ? {
              ...f,
              resolved: true,
              resolutionNote: resolutionNote.trim(),
              resolvedBy: currentUser.name,
              resolvedAt: nowIso,
            }
          : f
      );
      const updated: ExpenseRecord = {
        ...target,
        flags: updatedFlags,
        updatedAt: nowIso,
        approvalHistory: [
          ...target.approvalHistory,
          {
            id: `ah-${Date.now()}`,
            timestamp: nowIso,
            actorName: currentUser.name,
            actorRole: currentUser.role,
            action: 'Flag Resolved',
            note: `${targetFlag?.title ?? 'Flag'}: ${resolutionNote.trim()}`,
          },
        ],
      };
      const audit: AuditLogEntry = {
        id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
        timestamp: nowIso,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'POLICY_FLAG_RESOLVED',
        targetId: expenseId,
        targetLabel: `${target.merchant} (${targetFlag?.title ?? flagId})`,
        details: `Resolution note: ${resolutionNote.trim()}`,
      };
      return {
        ...prev,
        expenses: prev.expenses.map((e) => (e.id === expenseId ? updated : e)),
        auditLogs: [audit, ...prev.auditLogs],
      };
    });
  };

  const addExpenseNote = (expenseId: string, note: string) => {
    const cleanNote = note.trim();
    if (!cleanNote) return;
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const target = prev.expenses.find((e) => e.id === expenseId);
      if (!target) return prev;
      if (
        (currentUser.role === 'employee' || currentUser.role === 'personal') &&
        target.employeeId !== currentUser.id
      ) {
        return prev;
      }

      const updated: ExpenseRecord = {
        ...target,
        updatedAt: nowIso,
        approvalHistory: [
          ...target.approvalHistory,
          {
            id: `ah-${Date.now()}`,
            timestamp: nowIso,
            actorName: currentUser.name,
            actorRole: currentUser.role,
            action: 'Explanation Note Added',
            note: cleanNote,
          },
        ],
      };

      const audit: AuditLogEntry = {
        id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
        timestamp: nowIso,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'EXPENSE_NOTE_ADDED',
        targetId: expenseId,
        targetLabel: `${target.merchant} (₹${target.amountInINR.toFixed(2)})`,
        details: `Explanation note: ${cleanNote}`,
      };

      const extraNotifs: NotificationItem[] = [];
      if (currentUser.role === 'employee') {
        extraNotifs.push({
          id: `notif-${Date.now()}`,
          recipientRole: 'manager',
          category: 'approval',
          title: `Note Added: ${target.merchant}`,
          message: `${currentUser.name} added an explanation note on ${target.id}: "${cleanNote}"`,
          timestamp: nowIso,
          read: false,
          expenseId,
          targetView: 'approvals',
          type: 'info',
        });
      }

      return {
        ...prev,
        expenses: prev.expenses.map((e) => (e.id === expenseId ? updated : e)),
        auditLogs: [audit, ...prev.auditLogs],
        notifications: [...extraNotifs, ...prev.notifications],
      };
    });
  };

  const updatePolicyRule = (ruleId: string, updates: Partial<PolicyRule>) => {
    if (currentUser.role !== 'finance') return;
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const existing = prev.policyRules.find((r) => r.id === ruleId);
      if (!existing) return prev;
      const updatedRules = prev.policyRules.map((r) =>
        r.id === ruleId ? { ...r, ...updates } : r
      );
      const audit: AuditLogEntry = {
        id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
        timestamp: nowIso,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'POLICY_RULE_UPDATED',
        targetId: ruleId,
        targetLabel: existing.name,
        details: `Updated limit to ₹${updates.limitAmountINR ?? existing.limitAmountINR} (${
          (updates.enabled ?? existing.enabled) ? 'Enabled' : 'Disabled'
        })`,
      };
      return {
        ...prev,
        policyRules: updatedRules,
        auditLogs: [audit, ...prev.auditLogs],
      };
    });
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    }));
  };

  const markAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.recipientRole === 'all' ||
        (n.recipientRole === currentUser.role &&
          (!n.recipientId || n.recipientId === currentUser.id))
          ? { ...n, read: true }
          : n
      ),
    }));
  };

  const addCategory = (name: string): { ok: boolean; error?: string } => {
    if (currentUser.role !== 'finance' && currentUser.role !== 'personal') {
      return { ok: false, error: 'Only Finance/Admin or Personal workspace owner can add categories.' };
    }
    const clean = name.trim();
    if (!clean) {
      return { ok: false, error: 'Category name cannot be empty.' };
    }
    if (state.categories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      return { ok: false, error: 'Category already exists.' };
    }
    const nowIso = new Date().toISOString();
    const audit: AuditLogEntry = {
      id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
      timestamp: nowIso,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'CATEGORY_CREATED',
      targetId: clean,
      targetLabel: clean,
      details: `Added expense category "${clean}".`,
    };
    setState((prev) => ({
      ...prev,
      categories: [...prev.categories, clean],
      auditLogs: [audit, ...prev.auditLogs],
    }));
    return { ok: true };
  };

  const removeCategory = (name: string) => {
    if (currentUser.role !== 'finance') return;
    if (DEFAULT_CATEGORIES.includes(name)) return;
    const nowIso = new Date().toISOString();
    const audit: AuditLogEntry = {
      id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
      timestamp: nowIso,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'CATEGORY_REMOVED',
      targetId: name,
      targetLabel: name,
      details: `Removed custom expense category "${name}".`,
    };
    setState((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c !== name),
      auditLogs: [audit, ...prev.auditLogs],
    }));
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(defaultState());
    setActiveViewState('dashboard');
    setSelectedExpenseId(null);
    setGlobalSearch('');
  };

  return (
    <AppContext.Provider
      value={{
        isAuthenticated: state.isAuthenticated,
        currentUser,
        allUsers: state.registeredUsers,
        activeView,
        setActiveView,
        uploadInitialMode,
        setUploadInitialMode,
        openAddExpense,
        globalSearch,
        setGlobalSearch,
        theme: state.theme,
        toggleTheme,
        setTheme,
        workspaceMode: state.workspaceMode,
        setWorkspaceMode,
        assistantLanguage: state.assistantLanguage,
        setAssistantLanguage,
        displayCurrency: state.displayCurrency,
        setDisplayCurrency,
        monthlyLimitINR: state.monthlyLimitINR,
        setMonthlyLimitINR,
        expenses: state.expenses,
        visibleExpenses,
        incomes: state.incomes,
        visibleIncomes,
        addIncome,
        removeIncome,
        goals: state.goals,
        visibleGoals,
        addGoal,
        contributeToGoal,
        removeGoal,
        subscriptions: state.subscriptions,
        visibleSubscriptions,
        addSubscription,
        toggleSubscription,
        markSubscriptionPaid,
        departmentBudgets: state.departmentBudgets,
        updateDepartmentBudget,
        notificationPrefs: state.notificationPrefs,
        updateNotificationPrefs,
        categories: state.categories,
        addCategory,
        removeCategory,
        policyRules: state.policyRules,
        auditLogs: state.auditLogs,
        notifications: roleNotifications,
        unreadNotificationCount,
        selectedExpenseId,
        setSelectedExpenseId,
        loginAsPersona,
        loginWithEmail,
        completeMfaLogin,
        registerUser,
        logout,
        switchDemoRole,
        addTeamMember,
        updateTeamMember,
        createExpense,
        updateAndResubmitExpense,
        approveExpense,
        markExpensePaid,
        markBatchPaid,
        rejectExpense,
        requestCorrection,
        resolveFlag,
        addExpenseNote,
        updatePolicyRule,
        markNotificationRead,
        markAllNotificationsRead,
        resetDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
