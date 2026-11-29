import type { Category, Transaction } from '../types/finance';
import { getTodayLocalISO } from './formatters';

function escapeCsvCell(rawValue: unknown): string {
  let str = rawValue === null || rawValue === undefined ? '' : String(rawValue);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportTransactionsToCsv(
  transactions: Transaction[],
  categories: Category[],
  includeDeleted = false
): void {
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
  const rows = includeDeleted
    ? transactions
    : transactions.filter((tx) => !tx.is_deleted);

  const headers = [
    'id',
    'date',
    'type',
    'amount',
    'category_name',
    'category_id',
    'note',
    'created_at',
    'is_deleted',
  ];

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((tx) =>
      [
        tx.id,
        tx.date,
        tx.type,
        tx.amount,
        categoryMap.get(tx.category_id) ?? 'Tanpa Kategori',
        tx.category_id,
        tx.note,
        tx.created_at,
        tx.is_deleted ? 'TRUE' : 'FALSE',
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerBrowserDownload(blob, `transaksi_keuangan_${getTodayLocalISO()}.csv`);
}

export function exportFullBackupToJson(
  transactions: Transaction[],
  categories: Category[],
  spreadsheetId: string
): void {
  const activeCount = transactions.filter((t) => !t.is_deleted).length;
  const payload = {
    schema_version: '2.0',
    exported_at: new Date().toISOString(),
    spreadsheet_id: spreadsheetId,
    summary: {
      total_transactions: transactions.length,
      active_transactions: activeCount,
      deleted_transactions: transactions.length - activeCount,
      total_categories: categories.length,
    },
    categories,
    transactions,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  triggerBrowserDownload(blob, `backup_keuangan_${getTodayLocalISO()}.json`);
}