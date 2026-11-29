import type {
  BudgetStatusItem,
  Category,
  DatePreset,
  DeltaMetric,
  PeriodComparison,
  PeriodMetrics,
  Transaction,
} from '../types/finance';
import { getTodayLocalISO, parseLocalISODate, shiftLocalISODate } from './formatters';

export function resolvePresetRange(preset: Exclude<DatePreset, 'custom'>): {
  start: string;
  end: string;
} {
  const now = new Date();
  const today = getTodayLocalISO(now);

  if (preset === 'today') {
    return { start: today, end: today };
  }

  if (preset === 'this_week') {
    const dayOfWeek = now.getDay(); // 0 = Minggu, 1 = Senin, ...
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    return { start: getTodayLocalISO(monday), end: getTodayLocalISO(sunday) };
  }

  if (preset === 'this_month') {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { start: getTodayLocalISO(first), end: getTodayLocalISO(last) };
  }

  // this_year
  const firstJan = new Date(now.getFullYear(), 0, 1);
  const lastDec = new Date(now.getFullYear(), 11, 31);
  return { start: getTodayLocalISO(firstJan), end: getTodayLocalISO(lastDec) };
}

export function resolvePreviousRange(
  preset: DatePreset,
  start: string,
  end: string
): { start: string; end: string } {
  if (preset === 'this_month') {
    const curStart = parseLocalISODate(start);
    const prevFirst = new Date(curStart.getFullYear(), curStart.getMonth() - 1, 1);
    const prevLast = new Date(curStart.getFullYear(), curStart.getMonth(), 0);
    return { start: getTodayLocalISO(prevFirst), end: getTodayLocalISO(prevLast) };
  }

  if (preset === 'this_year') {
    const curStart = parseLocalISODate(start);
    const prevYear = curStart.getFullYear() - 1;
    return { start: `${prevYear}-01-01`, end: `${prevYear}-12-31` };
  }

  const startDate = parseLocalISODate(start);
  const endDate = parseLocalISODate(end);
  const msPerDay = 86_400_000;
  const inclusiveDays = Math.max(
    1,
    Math.round((endDate.getTime() - startDate.getTime()) / msPerDay) + 1
  );

  return {
    start: shiftLocalISODate(start, -inclusiveDays),
    end: shiftLocalISODate(start, -1),
  };
}

export function computeMetrics(transactions: Transaction[]): PeriodMetrics {
  let income = 0;
  let expense = 0;
  for (const tx of transactions) {
    if (tx.is_deleted) continue;
    if (tx.type === 'IN') income += tx.amount;
    else expense += tx.amount;
  }
  return {
    income,
    expense,
    net: income - expense,
    count: transactions.filter((t) => !t.is_deleted).length,
  };
}

function buildDelta(current: number, previous: number, allowNegativeBasis = false): DeltaMetric {
  const diff = current - previous;
  if (previous === 0) {
    return {
      current,
      previous,
      diff,
      percentChange: current === 0 ? 0 : null,
    };
  }
  const denom = allowNegativeBasis ? Math.abs(previous) : previous;
  const pct = (diff / denom) * 100;
  return {
    current,
    previous,
    diff,
    percentChange: Math.round(pct * 10) / 10,
  };
}

export function computePeriodComparison(
  allActiveTransactions: Transaction[],
  preset: DatePreset,
  start: string,
  end: string,
  selectedCategoryIds: string[],
  typeFilter: 'ALL' | 'IN' | 'OUT'
): PeriodComparison {
  const prevRange = resolvePreviousRange(preset, start, end);

  const matchesDimension = (tx: Transaction): boolean => {
    if (tx.is_deleted) return false;
    if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
    if (selectedCategoryIds.length > 0 && !selectedCategoryIds.includes(tx.category_id)) {
      return false;
    }
    return true;
  };

  const currentTxs = allActiveTransactions.filter(
    (tx) => matchesDimension(tx) && tx.date >= start && tx.date <= end
  );
  const previousTxs = allActiveTransactions.filter(
    (tx) => matchesDimension(tx) && tx.date >= prevRange.start && tx.date <= prevRange.end
  );

  const cur = computeMetrics(currentTxs);
  const prev = computeMetrics(previousTxs);

  return {
    currentRange: { start, end },
    previousRange: prevRange,
    income: buildDelta(cur.income, prev.income, false),
    expense: buildDelta(cur.expense, prev.expense, false),
    net: buildDelta(cur.net, prev.net, true),
  };
}

export function buildCashFlowTrend(
  filteredTransactions: Transaction[],
  groupByMonth: boolean
): Array<{ label: string; income: number; expense: number; net: number }> {
  const bucket = new Map<string, { income: number; expense: number }>();

  for (const tx of filteredTransactions) {
    if (tx.is_deleted) continue;
    const key = groupByMonth ? tx.date.slice(0, 7) : tx.date;
    const entry = bucket.get(key) ?? { income: 0, expense: 0 };
    if (tx.type === 'IN') entry.income += tx.amount;
    else entry.expense += tx.amount;
    bucket.set(key, entry);
  }

  return Array.from(bucket.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, val]) => ({
      label: groupByMonth ? key : key.slice(5), // MM-DD untuk harian, YYYY-MM untuk bulanan
      income: val.income,
      expense: val.expense,
      net: val.income - val.expense,
    }));
}

export function buildCategoryBreakdown(
  filteredTransactions: Transaction[],
  categories: Category[],
  targetType: 'IN' | 'OUT' = 'OUT'
): Array<{ categoryId: string; name: string; color: string; value: number; share: number }> {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, number>();
  let grandTotal = 0;

  for (const tx of filteredTransactions) {
    if (tx.is_deleted || tx.type !== targetType) continue;
    totals.set(tx.category_id, (totals.get(tx.category_id) ?? 0) + tx.amount);
    grandTotal += tx.amount;
  }

  return Array.from(totals.entries())
    .map(([categoryId, value]) => {
      const cat = catMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? 'Tanpa Kategori',
        color: cat?.color ?? '#64748B',
        value,
        share: grandTotal > 0 ? Math.round((value / grandTotal) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.value - a.value);
}

export function computeMonthlyBudgets(
  allActiveTransactions: Transaction[],
  categories: Category[],
  monthKey: string // Format: YYYY-MM
): BudgetStatusItem[] {
  const spentByCategory = new Map<string, number>();

  for (const tx of allActiveTransactions) {
    if (tx.is_deleted || tx.type !== 'OUT') continue;
    if (!tx.date.startsWith(monthKey)) continue;
    spentByCategory.set(tx.category_id, (spentByCategory.get(tx.category_id) ?? 0) + tx.amount);
  }

  return categories
    .filter((cat) => !cat.is_archived && cat.type === 'OUT' && cat.monthly_budget > 0)
    .map((cat) => {
      const spent = spentByCategory.get(cat.id) ?? 0;
      const budget = cat.monthly_budget;
      const remaining = budget - spent;
      const percentUsed = Math.round((spent / budget) * 1000) / 10;
      let status: BudgetStatusItem['status'] = 'safe';
      if (percentUsed > 100) status = 'exceeded';
      else if (percentUsed >= 80) status = 'warning';

      return {
        category: cat,
        spent,
        budget,
        remaining,
        percentUsed,
        status,
      };
    })
    .sort((a, b) => b.percentUsed - a.percentUsed);
}