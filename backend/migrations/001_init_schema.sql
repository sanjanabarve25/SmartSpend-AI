-- SmartSpend AI PostgreSQL Relational Schema & Seed Migration (Stage 7)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Controlled Enums
CREATE TYPE user_role_enum AS ENUM ('employee', 'manager', 'finance');
CREATE TYPE currency_enum AS ENUM ('INR', 'USD', 'EUR', 'GBP');
CREATE TYPE expense_status_enum AS ENUM (
  'Draft',
  'Submitted',
  'Pending Approval',
  'Approved',
  'Rejected',
  'Paid',
  'Correction Requested'
);
CREATE TYPE policy_period_enum AS ENUM ('daily', 'per_trip', 'per_claim');
CREATE TYPE flag_type_enum AS ENUM ('policy_limit', 'duplicate', 'missing_receipt', 'anomaly');
CREATE TYPE flag_severity_enum AS ENUM ('warning', 'violation');

-- 1. Organizations (Multi-tenant isolation boundary)
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  default_currency currency_enum NOT NULL DEFAULT 'INR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Users
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role user_role_enum NOT NULL DEFAULT 'employee',
  department VARCHAR(120) NOT NULL,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_users_org_role ON users(organization_id, role);

-- 3. Expense Categories
CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(80) NOT NULL,
  is_core BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (organization_id, name)
);

-- 4. Configurable Expense Policies
CREATE TABLE expense_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  category_name VARCHAR(80) NOT NULL,
  name VARCHAR(140) NOT NULL,
  description TEXT NOT NULL,
  limit_amount_inr DECIMAL(15, 2) NOT NULL CHECK (limit_amount_inr >= 0),
  period policy_period_enum NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Receipts (Private object storage metadata)
CREATE TABLE receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES users(id),
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(80) NOT NULL,
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  storage_key TEXT NOT NULL,
  sha256_checksum CHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Expenses (Core financial ledger with DECIMAL(15,2) + JSONB extraction metadata)
CREATE TABLE expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_code VARCHAR(32) NOT NULL UNIQUE,
  idempotency_key VARCHAR(120),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES users(id),
  receipt_id UUID REFERENCES receipts(id) ON DELETE SET NULL,
  merchant VARCHAR(180) NOT NULL,
  expense_date DATE NOT NULL,
  total_amount DECIMAL(15, 2) NOT NULL CHECK (total_amount > 0),
  tax_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00 CHECK (tax_amount >= 0),
  currency currency_enum NOT NULL DEFAULT 'INR',
  amount_in_inr DECIMAL(15, 2) NOT NULL CHECK (amount_in_inr > 0),
  category_name VARCHAR(80) NOT NULL,
  ai_suggested_category VARCHAR(80) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  line_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_extracted_original JSONB,
  confidence_scores JSONB,
  user_corrected_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  status expense_status_enum NOT NULL DEFAULT 'Draft',
  rejection_reason TEXT,
  correction_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, employee_id, idempotency_key)
);
CREATE INDEX idx_expenses_org_date ON expenses(organization_id, expense_date DESC);
CREATE INDEX idx_expenses_org_emp_status ON expenses(organization_id, employee_id, status);
CREATE INDEX idx_expenses_dup_lookup ON expenses(organization_id, LOWER(merchant), expense_date, amount_in_inr);

-- 7. Policy Flags & Approval Workflows
CREATE TABLE policy_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id UUID NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  flag_type flag_type_enum NOT NULL,
  severity flag_severity_enum NOT NULL,
  title VARCHAR(180) NOT NULL,
  reason TEXT NOT NULL,
  matched_expense_id UUID REFERENCES expenses(id),
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  resolution_note TEXT,
  resolved_by UUID REFERENCES users(id),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE approval_workflows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id UUID NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES users(id),
  action VARCHAR(48) NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Immutable Audit Logs
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES users(id),
  action VARCHAR(80) NOT NULL,
  target_id VARCHAR(80) NOT NULL,
  target_label VARCHAR(200) NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_org_created ON audit_logs(organization_id, created_at DESC);

-- 9. Notifications
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  recipient_user_id UUID REFERENCES users(id),
  recipient_role user_role_enum,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  expense_id UUID REFERENCES expenses(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed Organization, Default Categories, and Sample Policy Rules
INSERT INTO organizations (id, name, default_currency)
VALUES ('11111111-1111-1111-1111-111111111111', 'SmartSpend Demo Corp', 'INR');

INSERT INTO categories (organization_id, name, is_core) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Travel', TRUE),
  ('11111111-1111-1111-1111-111111111111', 'Food', TRUE),
  ('11111111-1111-1111-1111-111111111111', 'Accommodation', TRUE),
  ('11111111-1111-1111-1111-111111111111', 'Utilities', TRUE),
  ('11111111-1111-1111-1111-111111111111', 'Office Supplies', TRUE);

INSERT INTO expense_policies (organization_id, category_name, name, description, limit_amount_inr, period, enabled) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Food', 'Daily Food Limit', 'Maximum reimbursable meal spend per day.', 1000.00, 'daily', TRUE),
  ('11111111-1111-1111-1111-111111111111', 'Travel', 'Travel Limit Per Trip', 'Maximum single flight, rail, or cab claim per trip.', 5000.00, 'per_trip', TRUE),
  ('11111111-1111-1111-1111-111111111111', 'General', 'Receipt Mandatory Threshold', 'Claims above ₹500 require an uploaded receipt.', 500.00, 'per_claim', TRUE);
