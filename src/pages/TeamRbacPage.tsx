import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  History,
  Plus,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { UserPersona, UserRole } from '../types';
import { convertFromINR, formatCurrency } from '../utils/currency';

const RBAC_MATRIX: Array<{
  capability: string;
  personal: string;
  employee: string;
  manager: string;
  finance: string;
}> = [
  {
    capability: 'Expense, Voice & Receipt OCR Upload',
    personal: 'Full',
    employee: 'Full',
    manager: 'Full',
    finance: 'Full',
  },
  {
    capability: 'Income, Savings Goals & Monthly Limit',
    personal: 'Full',
    employee: 'Personal Only',
    manager: 'Org Overview',
    finance: 'Full',
  },
  {
    capability: 'Approve / Reject / Request Correction',
    personal: 'N/A',
    employee: 'No',
    manager: 'Full',
    finance: 'Full',
  },
  {
    capability: 'Disburse Reimbursements & Batch Payouts',
    personal: 'N/A',
    employee: 'View Status',
    manager: 'View Status',
    finance: 'Full',
  },
  {
    capability: 'Edit Policy Limits & Department Budgets',
    personal: 'Custom Categories',
    employee: 'Read-Only',
    manager: 'Read-Only',
    finance: 'Full Admin',
  },
  {
    capability: 'Employee Directory & Audit Trail',
    personal: 'N/A',
    employee: 'Restricted',
    manager: 'View Only',
    finance: 'Full Admin',
  },
];

export const TeamRbacPage: React.FC = () => {
  const {
    currentUser,
    allUsers,
    expenses,
    auditLogs,
    displayCurrency,
    addTeamMember,
    updateTeamMember,
  } = useApp();

  const [auditSearch, setAuditSearch] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [role, setRole] = useState<UserRole>('employee');
  const [tier, setTier] = useState<UserPersona['spendingTier']>('Standard');

  const fmt = (inr: number) =>
    formatCurrency(convertFromINR(inr, displayCurrency), displayCurrency);

  const corpMembers = useMemo(
    () => allUsers.filter((u) => u.role !== 'personal'),
    [allUsers]
  );

  const spendByUser = useMemo(() => {
    const map = new Map<string, { totalINR: number; count: number }>();
    for (const exp of expenses) {
      if (exp.workspaceScope === 'personal' || exp.status === 'Rejected') continue;
      const prev = map.get(exp.employeeId) ?? { totalINR: 0, count: 0 };
      map.set(exp.employeeId, {
        totalINR: prev.totalINR + exp.amountInINR,
        count: prev.count + 1,
      });
    }
    return map;
  }, [expenses]);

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

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentUser.role !== 'finance') return;
    if (!name.trim() || !email.trim()) return;
    addTeamMember({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role,
      department: department.trim() || 'Operations',
      managerName: 'Priya Nair',
      spendingTier: tier,
      active: true,
    });
    setName('');
    setEmail('');
  };

  const isFinance = currentUser.role === 'finance';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Team Directory, RBAC & Audit History
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Manage corporate employees, verify role-based access permissions, and inspect the immutable approval audit trail.
        </p>
      </div>

      {/* Employee Management (#13) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              Employee Management ({corpMembers.length})
            </h2>
          </div>
          {!isFinance && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Switch to Finance / Admin role to add or modify team members
            </span>
          )}
        </div>

        {isFinance && (
          <form
            onSubmit={handleAddMember}
            className="px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2"
          >
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Employee full name"
              className="sm:col-span-3 px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="work@smartspend.ai"
              className="sm:col-span-3 px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Department"
              className="sm:col-span-2 px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="employee">Employee</option>
              <option value="manager">Manager</option>
              <option value="finance">Finance / Admin</option>
            </select>
            <button
              type="submit"
              className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
            >
              <UserPlus className="w-3.5 h-3.5" /> Add
            </button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-4">Employee</th>
                <th className="py-2.5 px-4">Department</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4">Spending Tier</th>
                <th className="py-2.5 px-4 text-right">Tracked Spend</th>
                <th className="py-2.5 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {corpMembers.map((member) => {
                const stats = spendByUser.get(member.id) ?? { totalINR: 0, count: 0 };
                const isActive = member.active !== false;
                return (
                  <tr key={member.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {member.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {member.email}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {member.department}
                    </td>
                    <td className="py-3 px-4">
                      {isFinance && member.id !== currentUser.id ? (
                        <select
                          value={member.role}
                          onChange={(e) =>
                            updateTeamMember(member.id, { role: e.target.value as UserRole })
                          }
                          className="px-2 py-1 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                        >
                          <option value="employee">Employee</option>
                          <option value="manager">Manager</option>
                          <option value="finance">Finance / Admin</option>
                        </select>
                      ) : (
                        <span className="px-2 py-0.5 text-[11px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded">
                          {member.roleLabel}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                      {member.spendingTier || 'Standard'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {fmt(stats.totalINR)}{' '}
                      <span className="text-[11px] text-slate-500">({stats.count})</span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isFinance && member.id !== currentUser.id ? (
                        <button
                          type="button"
                          onClick={() => updateTeamMember(member.id, { active: !isActive })}
                          className={`px-2.5 py-1 text-[11px] font-medium rounded border ${
                            isActive
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {isActive ? 'Active' : 'Inactive'}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Active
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

      {/* Role-Based Access Control Matrix (#18) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Role-Based Access Control (RBAC) Matrix
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-4">Platform Capability</th>
                <th className="py-2.5 px-4">Personal User</th>
                <th className="py-2.5 px-4">Employee</th>
                <th className="py-2.5 px-4">Manager</th>
                <th className="py-2.5 px-4">Finance / Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {RBAC_MATRIX.map((row) => (
                <tr key={row.capability} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                    {row.capability}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{row.personal}</td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{row.employee}</td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{row.manager}</td>
                  <td className="py-2.5 px-4 font-semibold text-indigo-700 dark:text-indigo-400">
                    {row.finance}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Immutable Approval History & Audit Log (#17) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600 dark:text-slate-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              Approval History & Immutable Audit Log ({filteredLogs.length})
            </h2>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Filter audit events..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-4">Actor</th>
                <th className="py-2.5 px-4">Event</th>
                <th className="py-2.5 px-4">Target</th>
                <th className="py-2.5 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {log.actorName}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400"> · {log.actorRole}</span>
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] font-medium text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-3 px-4 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {log.targetLabel}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
