/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { LayoutShell } from './components/LayoutShell';
import { ExpenseDetailDrawer } from './components/ExpenseDetailDrawer';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { UploadExpensePage } from './pages/UploadExpensePage';
import { ExpensesPage } from './pages/ExpensesPage';
import { BudgetsGoalsPage } from './pages/BudgetsGoalsPage';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { InsightsFraudPage } from './pages/InsightsFraudPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { TeamRbacPage } from './pages/TeamRbacPage';
import { SettingsHelpPage } from './pages/SettingsHelpPage';
import { AssistantPage } from './pages/AssistantPage';

const AppRouter: React.FC = () => {
  const { isAuthenticated, activeView, currentUser } = useApp();

  if (!isAuthenticated) {
    return <AuthPage />;
  }

  const isReviewer = currentUser.role === 'manager' || currentUser.role === 'finance';

  const renderView = () => {
    switch (activeView) {
      case 'dashboard':
        return <DashboardPage />;
      case 'expenses':
        return <ExpensesPage />;
      case 'upload':
        return <UploadExpensePage />;
      case 'budgets':
        return <BudgetsGoalsPage />;
      case 'approvals':
      case 'policies':
        return isReviewer ? <ApprovalsPage /> : <DashboardPage />;
      case 'insights':
        return <InsightsFraudPage />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'team':
        return isReviewer ? <TeamRbacPage /> : <DashboardPage />;
      case 'settings':
        return <SettingsHelpPage />;
      case 'assistant':
        return <AssistantPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <LayoutShell>
      {renderView()}
      <ExpenseDetailDrawer />
    </LayoutShell>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}
