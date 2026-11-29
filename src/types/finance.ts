export type TransactionType = 'IN' | 'OUT';

export type ActiveTab = 'summary' | 'analytics' | 'categories';

export type DatePreset = 'today' | 'this_week' | 'this_month' | 'this_year' | 'custom';

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  monthly_budget: number; // Bilangan bulat IDR (>= 0); 0 = tanpa batas anggaran
  is_archived: boolean;
}

export interface Transaction {
  id: string;
  date: string;       // ISO 8601 tanggal lokal: YYYY-MM-DD
  type: TransactionType;
  amount: number;     // Bilangan bulat positif IDR (> 0)
  category_id: string;
  note: string;
  created_at: string; // ISO 8601 UTC timestamp
  is_deleted: boolean; // Soft delete flag (4B)
}

export interface PeriodMetrics {
  income: number;
  expense: number;
  net: number;
  count: number;
}

export interface DeltaMetric {
  current: number;
  previous: number;
  diff: number;
  percentChange: number | null; // null jika basis periode sebelumnya = 0 dan saat ini != 0
}

export interface PeriodComparison {
  currentRange: { start: string; end: string };
  previousRange: { start: string; end: string };
  income: DeltaMetric;
  expense: DeltaMetric;
  net: DeltaMetric;
}

export interface BudgetStatusItem {
  category: Category;
  spent: number;
  budget: number;
  remaining: number;
  percentUsed: number;
  status: 'safe' | 'warning' | 'exceeded';
}