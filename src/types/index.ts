export type UserRole = 'personal' | 'employee' | 'manager' | 'finance';

export type WorkspaceMode = 'personal' | 'corporate';

export type ThemeMode = 'light' | 'dark';

export type AssistantLanguage = 'en' | 'hi' | 'mr';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export type ExpenseCategory =
  | 'Travel'
  | 'Food'
  | 'Accommodation'
  | 'Utilities'
  | 'Office Supplies'
  | 'Subscriptions'
  | 'Healthcare'
  | (string & {});

export type ExpenseStatus =
  | 'Draft'
  | 'Submitted'
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Paid'
  | 'Correction Requested';

export interface UserPersona {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  department: string;
  managerName?: string;
  spendingTier?: 'Standard' | 'Senior' | 'Executive';
  active?: boolean;
  avatarUrl: string;
  mfaEnabled: boolean;
}

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
  category?: ExpenseCategory;
  reimbursable?: boolean;
}

export interface ExtractionConfidence {
  merchant: number;
  date: number;
  totalAmount: number;
  taxAmount: number;
  currency: number;
  category: number;
}

export interface ExtractedSnapshot {
  merchant: string;
  date: string;
  totalAmount: number;
  taxAmount: number;
  currency: CurrencyCode;
  category: ExpenseCategory;
  billNumber?: string;
  lineItems: LineItem[];
}

export interface PolicyFlag {
  id: string;
  type: 'policy_limit' | 'duplicate' | 'missing_receipt' | 'anomaly' | 'fraud';
  severity: 'warning' | 'violation';
  title: string;
  reason: string;
  matchedExpenseId?: string;
  resolved: boolean;
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface ApprovalHistoryEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  action:
    | 'Created'
    | 'Submitted'
    | 'Approved'
    | 'Rejected'
    | 'Correction Requested'
    | 'Resubmitted'
    | 'Marked Paid'
    | 'Flag Resolved'
    | 'Explanation Note Added';
  note?: string;
}

export interface ReceiptAsset {
  fileName: string;
  fileType: 'image' | 'pdf' | 'sample';
  previewDataUrl?: string;
  sampleKey?: 'abc_restaurant' | 'quickcab' | 'taj_cafe';
  fileSizeBytes: number;
  receiptHash?: string;
  billNumber?: string;
}

export interface ExpenseRecord {
  id: string;
  idempotencyKey?: string;
  workspaceScope?: WorkspaceMode | 'shared';
  inputSource?: 'manual' | 'ocr' | 'voice';
  employeeId: string;
  employeeName: string;
  department: string;
  merchant: string;
  date: string; // YYYY-MM-DD
  totalAmount: number;
  receiptGrossAmount?: number;
  nonReimbursableAmount?: number;
  taxAmount: number;
  currency: CurrencyCode;
  amountInINR: number;
  category: ExpenseCategory;
  aiSuggestedCategory: ExpenseCategory;
  description: string;
  billNumber?: string;
  lineItems: LineItem[];
  status: ExpenseStatus;
  reimbursementRef?: string;
  reimbursedAt?: string;
  receipt?: ReceiptAsset;
  aiExtractedOriginal?: ExtractedSnapshot;
  confidence?: ExtractionConfidence;
  userCorrectedFields?: string[];
  flags: PolicyFlag[];
  approvalHistory: ApprovalHistoryEntry[];
  rejectionReason?: string;
  correctionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PolicyRule {
  id: string;
  category: ExpenseCategory | 'General';
  name: string;
  description: string;
  limitAmountINR: number;
  period: 'daily' | 'per_trip' | 'per_claim';
  enabled: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetId: string;
  targetLabel: string;
  details: string;
}

export interface NotificationItem {
  id: string;
  recipientRole: UserRole | 'all';
  recipientId?: string;
  category?: 'budget' | 'fraud' | 'subscription' | 'approval' | 'system';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  expenseId?: string;
  targetView?: AppView;
  type: 'info' | 'success' | 'warning' | 'error';
}

export interface NotificationPreferences {
  budgetAlerts: boolean;
  fraudAndDuplicates: boolean;
  recurringBills: boolean;
  approvalUpdates: boolean;
}

export interface IncomeRecord {
  id: string;
  userId: string;
  sourceName: string;
  category: 'Salary' | 'Freelance' | 'Dividends' | 'Bonus' | 'Other';
  amountINR: number;
  date: string;
  isRecurring: boolean;
  notes?: string;
}

export interface SavingsGoal {
  id: string;
  userId: string;
  title: string;
  targetAmountINR: number;
  currentAmountINR: number;
  targetDate: string; // YYYY-MM-DD
  priority: 'High' | 'Medium' | 'Low';
  category: string;
}

export interface SubscriptionItem {
  id: string;
  userId: string;
  name: string;
  merchant: string;
  category: ExpenseCategory;
  amountINR: number;
  cadence: 'Monthly' | 'Quarterly' | 'Annual';
  nextDueDate: string; // YYYY-MM-DD
  reminderDaysBefore: number;
  type: 'Subscription' | 'Recurring Bill';
  active: boolean;
  lastPaidDate?: string;
}

export interface DepartmentBudget {
  id: string;
  department: string;
  leadName: string;
  monthlyBudgetINR: number;
  quarterlyBudgetINR: number;
}

export interface PresetSampleReceipt {
  id: 'abc_restaurant' | 'quickcab' | 'taj_cafe';
  label: string;
  subtitle: string;
  fileName: string;
  fileSizeBytes: number;
  extracted: ExtractedSnapshot;
  confidence: ExtractionConfidence;
  description: string;
  blurPreview?: boolean;
}

export type AppView =
  | 'dashboard'
  | 'expenses'
  | 'upload'
  | 'budgets'
  | 'approvals'
  | 'insights'
  | 'analytics'
  | 'team'
  | 'settings'
  | 'policies'
  | 'assistant';
