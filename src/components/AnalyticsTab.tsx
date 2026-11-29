import { useMemo, useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import type { ColumnDef, SortingState } from '@tanstack/react-table';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { Category, DatePreset, DeltaMetric, Transaction } from '../types/finance';
import {
  buildCashFlowTrend,
  buildCategoryBreakdown,
  computeMonthlyBudgets,
  computePeriodComparison,
  resolvePresetRange,
} from '../utils/analytics';
import {
  formatCompactIDR,
  formatDateID,
  formatIDR,
  getCurrentMonthKey,
} from '../utils/formatters';

interface AnalyticsTabProps {
  transactions: Transaction[];
  categories: Category[];
  privacyMode: boolean;
  darkMode: boolean;
  onEditTransaction: (tx: Transaction) => void;
  onRequestDelete: (tx: Transaction) => void;
}

interface TableRowItem {
  tx: Transaction;
  date: string;
  categoryName: string;
  categoryColor: string;
  type: 'IN' | 'OUT';
  amount: number;
  note: string;
}

function DeltaBadge({
  delta,
  inverseSemantic = false,
}: {
  delta: DeltaMetric;
  inverseSemantic?: boolean;
}) {
  if (delta.percentChange === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        Baru vs periode lalu
      </span>
    );
  }

  const isPositive = delta.percentChange > 0;
  const isZero = delta.percentChange === 0;
  const isFavorable = inverseSemantic ? !isPositive : isPositive;

  if (isZero) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        0% vs periode lalu
      </span>
    );
  }

  return (
    <span
      className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        isFavorable
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
      }`}
    >
      {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {isPositive ? '+' : ''}
      {delta.percentChange}% vs lalu
    </span>
  );
}

export function AnalyticsTab({
  transactions,
  categories,
  privacyMode,
  darkMode,
  onEditTransaction,
  onRequestDelete,
}: AnalyticsTabProps) {
  const defaultMonthRange = useMemo(() => resolvePresetRange('this_month'), []);
  const [preset, setPreset] = useState<DatePreset>('this_month');
  const [startDate, setStartDate] = useState<string>(defaultMonthRange.start);
  const [endDate, setEndDate] = useState<string>(defaultMonthRange.end);
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [donutType, setDonutType] = useState<'OUT' | 'IN'>('OUT');
  const [budgetMonth, setBudgetMonth] = useState<string>(getCurrentMonthKey());

  // State TanStack Table v8
  const [sorting, setSorting] = useState<SortingState>([{ id: 'date', desc: true }]);
  const [globalFilter, setGlobalFilter] = useState<string>('');

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const handlePresetClick = (next: Exclude<DatePreset, 'custom'>) => {
    const range = resolvePresetRange(next);
    setPreset(next);
    setStartDate(range.start);
    setEndDate(range.end);
  };

  const toggleCategoryChip = (catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (tx.is_deleted) return false;
      if (tx.date < startDate || tx.date > endDate) return false;
      if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
      if (selectedCategoryIds.length > 0 && !selectedCategoryIds.includes(tx.category_id)) {
        return false;
      }
      return true;
    });
  }, [transactions, startDate, endDate, typeFilter, selectedCategoryIds]);

  const comparison = useMemo(
    () =>
      computePeriodComparison(
        transactions,
        preset,
        startDate,
        endDate,
        selectedCategoryIds,
        typeFilter
      ),
    [transactions, preset, startDate, endDate, selectedCategoryIds, typeFilter]
  );

  const trendData = useMemo(() => {
    const groupByMonth = preset === 'this_year';
    return buildCashFlowTrend(filteredTransactions, groupByMonth);
  }, [filteredTransactions, preset]);

  const categoryBreakdown = useMemo(
    () => buildCategoryBreakdown(filteredTransactions, categories, donutType),
    [filteredTransactions, categories, donutType]
  );

  const budgetStatuses = useMemo(
    () => computeMonthlyBudgets(transactions, categories, budgetMonth),
    [transactions, categories, budgetMonth]
  );

  const tableData = useMemo<TableRowItem[]>(() => {
    return filteredTransactions.map((tx) => {
      const cat = categoryMap.get(tx.category_id);
      return {
        tx,
        date: tx.date,
        categoryName: cat?.name ?? 'Tanpa Kategori',
        categoryColor: cat?.color ?? '#64748B',
        type: tx.type,
        amount: tx.amount,
        note: tx.note,
      };
    });
  }, [filteredTransactions, categoryMap]);

  const columns = useMemo<ColumnDef<TableRowItem>[]>(
    () => [
      {
        accessorKey: 'date',
        header: 'Tanggal',
        cell: (info) => (
          <span className="tabular-nums whitespace-nowrap text-xs font-medium text-slate-700 dark:text-slate-300">
            {formatDateID(info.getValue<string>())}
          </span>
        ),
      },
      {
        accessorKey: 'categoryName',
        header: 'Kategori',
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: row.original.categoryColor }}
            />
            {row.original.categoryName}
          </span>
        ),
      },
      {
        accessorKey: 'type',
        header: 'Tipe',
        cell: (info) => {
          const val = info.getValue<'IN' | 'OUT'>();
          return (
            <span
              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${
                val === 'IN'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              {val === 'IN' ? 'Masuk' : 'Keluar'}
            </span>
          );
        },
      },
      {
        accessorKey: 'amount',
        header: 'Nominal',
        cell: ({ row }) => (
          <span
            className={`tabular-nums whitespace-nowrap text-xs font-bold ${
              row.original.type === 'IN'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {row.original.type === 'IN' ? '+' : '-'}
            {formatIDR(row.original.amount, privacyMode)}
          </span>
        ),
      },
      {
        accessorKey: 'note',
        header: 'Catatan',
        cell: (info) => (
          <span className="block max-w-[200px] truncate text-xs text-slate-500 dark:text-slate-400">
            {info.getValue<string>() || '—'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => onEditTransaction(row.original.tx)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/60"
              title="Ubah"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRequestDelete(row.original.tx)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
              title="Hapus ke Tong Sampah"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ),
      },
    ],
    [privacyMode, onEditTransaction, onRequestDelete]
  );

  const table = useReactTable({
    data: tableData,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } },
  });

  const axisStroke = darkMode ? '#94A3B8' : '#64748B';
  const gridStroke = darkMode ? '#1E293B' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
    borderColor: darkMode ? '#334155' : '#E2E8F0',
    borderRadius: '12px',
    fontSize: '12px',
    color: darkMode ? '#F8FAFC' : '#0F172A',
  };

  return (
    <div className="space-y-6">
      {/* Panel Filter Multi-Dimensi */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'today', label: 'Hari Ini' },
                  { id: 'this_week', label: 'Minggu Ini' },
                  { id: 'this_month', label: 'Bulan Ini' },
                  { id: 'this_year', label: 'Tahun Ini' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handlePresetClick(item.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    preset === item.id
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setPreset('custom');
                  setStartDate(e.target.value);
                }}
                className="tabular-nums rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <span className="text-xs text-slate-400">s/d</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setPreset('custom');
                  setEndDate(e.target.value);
                }}
                className="tabular-nums rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'ALL' | 'IN' | 'OUT')}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="ALL">Semua Tipe</option>
                <option value="IN">Pemasukan</option>
                <option value="OUT">Pengeluaran</option>
              </select>
            </div>
          </div>

          {/* Multi-Kategori Chips */}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <span className="mr-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Kategori:
            </span>
            <button
              type="button"
              onClick={() => setSelectedCategoryIds([])}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                selectedCategoryIds.length === 0
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              Semua
            </button>
            {categories.map((cat) => {
              const selected = selectedCategoryIds.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleCategoryChip(cat.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    selected
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: selected ? '#FFFFFF' : cat.color }}
                  />
                  {cat.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3 Kartu Agregasi + Delta Period-over-Period (6B) */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Pemasukan Periode
            </span>
            <DeltaBadge delta={comparison.income} />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {formatIDR(comparison.income.current, privacyMode)}
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-slate-400">
            Periode lalu ({formatDateID(comparison.previousRange.start)} –{' '}
            {formatDateID(comparison.previousRange.end)}):{' '}
            {formatIDR(comparison.income.previous, privacyMode)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Pengeluaran Periode
            </span>
            <DeltaBadge delta={comparison.expense} inverseSemantic />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-extrabold text-rose-600 dark:text-rose-400">
            {formatIDR(comparison.expense.current, privacyMode)}
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-slate-400">
            Periode lalu: {formatIDR(comparison.expense.previous, privacyMode)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Arus Kas Bersih
            </span>
            <DeltaBadge delta={comparison.net} />
          </div>
          <p
            className={`tabular-nums mt-2 text-2xl font-extrabold ${
              comparison.net.current >= 0
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatIDR(comparison.net.current, privacyMode)}
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-slate-400">
            Periode lalu: {formatIDR(comparison.net.previous, privacyMode)}
          </p>
        </div>
      </section>

      {/* Pelacak Anggaran Bulanan (6C) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Anggaran Bulanan per Kategori
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ambang batas: Aman (&lt;80%), Peringatan (80–100%), Melampaui (&gt;100%)
            </p>
          </div>
          <input
            type="month"
            value={budgetMonth}
            onChange={(e) => setBudgetMonth(e.target.value)}
            className="tabular-nums rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        {budgetStatuses.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500 dark:border-slate-800">
            Belum ada kategori pengeluaran dengan batas anggaran bulanan (&gt; Rp 0). Atur di tab
            Kategori &amp; Data.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {budgetStatuses.map((item) => {
              const barColor =
                item.status === 'exceeded'
                  ? 'bg-rose-500'
                  : item.status === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500';
              const badgeStyle =
                item.status === 'exceeded'
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  : item.status === 'warning'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300';

              return (
                <div
                  key={item.category.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: item.category.color }}
                      />
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                        {item.category.name}
                      </span>
                    </div>
                    <span
                      className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${badgeStyle}`}
                    >
                      {item.status !== 'safe' && <AlertTriangle className="h-3 w-3" />}
                      {item.percentUsed}%
                    </span>
                  </div>

                  <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${Math.min(100, item.percentUsed)}%` }}
                    />
                  </div>

                  <div className="tabular-nums mt-2 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Terpakai: {formatIDR(item.spent, privacyMode)}</span>
                    <span>
                      {item.remaining >= 0
                        ? `Sisa: ${formatIDR(item.remaining, privacyMode)}`
                        : `Lebih: ${formatIDR(Math.abs(item.remaining), privacyMode)}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Grafik Recharts (Area Tren & Donat Kategori) */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <h3 className="mb-4 text-sm font-bold text-slate-900 dark:text-white">
            Tren Arus Kas ({preset === 'this_year' ? 'Bulanan' : 'Harian'})
          </h3>
          {trendData.length === 0 ? (
            <div className="flex h-72 items-center justify-center text-xs text-slate-400">
              Tidak ada data transaksi pada rentang ini.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F43F5E" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#F43F5E" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisStroke }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: axisStroke }}
                    tickFormatter={(v) => formatCompactIDR(Number(v ?? 0), privacyMode)}
                    width={54}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => formatIDR(Number(value ?? 0), privacyMode)}
                  />
                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Pemasukan"
                    stroke="#10B981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#incomeGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expense"
                    name="Pengeluaran"
                    stroke="#F43F5E"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#expenseGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Proporsi Kategori
            </h3>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setDonutType('OUT')}
                className={`rounded-md px-2.5 py-1 ${
                  donutType === 'OUT'
                    ? 'bg-white text-rose-600 shadow-xs dark:bg-slate-700 dark:text-rose-300'
                    : 'text-slate-500'
                }`}
              >
                Keluar
              </button>
              <button
                type="button"
                onClick={() => setDonutType('IN')}
                className={`rounded-md px-2.5 py-1 ${
                  donutType === 'IN'
                    ? 'bg-white text-emerald-600 shadow-xs dark:bg-slate-700 dark:text-emerald-300'
                    : 'text-slate-500'
                }`}
              >
                Masuk
              </button>
            </div>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex h-72 items-center justify-center text-xs text-slate-400">
              Tidak ada data untuk tipe ini.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {categoryBreakdown.map((entry) => (
                        <Cell key={entry.categoryId} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value) => formatIDR(Number(value ?? 0), privacyMode)}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <ul className="max-h-36 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {categoryBreakdown.map((entry) => (
                  <li key={entry.categoryId} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: entry.color }}
                      />
                      <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                        {entry.name}
                      </span>
                    </span>
                    <span className="tabular-nums shrink-0 font-semibold text-slate-900 dark:text-white">
                      {formatIDR(entry.value, privacyMode)} ({entry.share}%)
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Tabel Data Interaktif (TanStack Table v8) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Tabel Rincian Transaksi
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Klik judul kolom untuk mengurutkan data
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Filter kata kunci tabel..."
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr
                  key={headerGroup.id}
                  className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400"
                >
                  {headerGroup.headers.map((header) => (
                    <th key={header.id} className="px-3 py-2.5">
                      {header.isPlaceholder ? null : header.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <ArrowUpDown className="h-3 w-3" />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="py-8 text-center text-xs text-slate-400"
                  >
                    Tidak ada baris yang cocok.
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-3 py-3">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginasi */}
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="tabular-nums">
            Halaman {table.getState().pagination.pageIndex + 1} dari{' '}
            {Math.max(1, table.getPageCount())} ({table.getFilteredRowModel().rows.length} baris)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}