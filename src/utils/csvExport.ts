import { ExpenseRecord } from '../types';

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadExpensesCsv(expenses: ExpenseRecord[], filenamePrefix = 'smartspend-expenses') {
  const headers = [
    'Expense ID',
    'Employee',
    'Department',
    'Date',
    'Merchant',
    'Primary Category',
    'AI Suggested Category',
    'Original Currency',
    'Receipt Gross Amount',
    'Non-Reimbursable Amount',
    'Reimbursable Claim Amount',
    'Tax Amount',
    'Reimbursable INR Equivalent',
    'Status',
    'Policy Flags',
    'Line Item Allocation',
    'Description',
  ];

  const rows = expenses.map((e) => {
    const gross = e.receiptGrossAmount ?? e.totalAmount;
    const nonReimb = e.nonReimbursableAmount ?? 0;
    const splitSummary = e.lineItems
      .map(
        (li) =>
          `${li.description || 'Item'} (${li.category ?? e.category}${
            li.reimbursable === false ? ' - Non-Reimbursable' : ''
          }: ${li.total.toFixed(2)})`
      )
      .join(' | ');

    return [
      e.id,
      e.employeeName,
      e.department,
      e.date,
      e.merchant,
      e.category,
      e.aiSuggestedCategory,
      e.currency,
      gross.toFixed(2),
      nonReimb.toFixed(2),
      e.totalAmount.toFixed(2),
      e.taxAmount.toFixed(2),
      e.amountInINR.toFixed(2),
      e.status,
      e.flags.length > 0
        ? e.flags.map((f) => `${f.title}${f.resolved ? ' (Resolved)' : ''}`).join('; ')
        : 'Clean',
      splitSummary,
      e.description,
    ];
  });

  const csvContent = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `${filenamePrefix}-${today}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
