import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { Category, Transaction } from '../types/finance';
import { formatDateID, formatIDR } from '../utils/formatters';
import { getCategoryIcon } from '../utils/icons';
import { QuickInputForm } from './QuickInputForm';

interface SummaryTabProps {
  transactions: Transaction[];
  categories: Category[];
  privacyMode: boolean;
  isSyncing: boolean;
  onAddTransaction: (tx: Transaction) => Promise<boolean>;
  onEditTransaction: (tx: Transaction) => void;
  onRequestDelete: (tx: Transaction) => void;
}

export function SummaryTab({
  transactions,
  categories,
  privacyMode,
  isSyncing,
  onAddTransaction,
  onEditTransaction,
  onRequestDelete,
}: SummaryTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const sortedTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...transactions]
      .filter((tx) => {
        if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
        if (!q) return true;
        const catName = categoryMap.get(tx.category_id)?.name.toLowerCase() ?? '';
        return (
          tx.note.toLowerCase().includes(q) ||
          catName.includes(q) ||
          tx.date.includes(q) ||
          String(tx.amount).includes(q)
        );
      })
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at)
      );
  }, [transactions, typeFilter, searchQuery, categoryMap]);

  const handleMobileSubmit = async (tx: Transaction): Promise<boolean> => {
    const ok = await onAddTransaction(tx);
    if (ok) setDrawerOpen(false);
    return ok;
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Sidebar Desktop: Input Cepat */}
      <aside className="hidden lg:col-span-4 lg:block">
        <div className="sticky top-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">
            Catat Transaksi Baru
          </h2>
          <QuickInputForm
            categories={categories}
            isSubmitting={isSyncing}
            onSubmit={onAddTransaction}
          />
        </div>
      </aside>

      {/* Kolom Utama: Daftar Kronologis */}
      <section className="space-y-4 lg:col-span-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Riwayat Transaksi
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Menampilkan {sortedTransactions.length} dari {transactions.length} transaksi aktif
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-52 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari catatan / kategori..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold dark:bg-slate-800">
                {(['ALL', 'OUT', 'IN'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTypeFilter(mode)}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      typeFilter === mode
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {mode === 'ALL' ? 'Semua' : mode === 'OUT' ? 'Keluar' : 'Masuk'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {sortedTransactions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center dark:border-slate-800">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                Belum ada transaksi yang sesuai filter.
              </p>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                Mulai catat pemasukan atau pengeluaran pertama Anda.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {sortedTransactions.map((tx) => {
                const cat = categoryMap.get(tx.category_id);
                const Icon = getCategoryIcon(cat?.icon ?? 'Tag');
                const catColor = cat?.color ?? '#64748B';

                return (
                  <li
                    key={tx.id}
                    className="group flex items-center justify-between gap-3 py-3.5 transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40 sm:px-2 sm:rounded-xl"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                        style={{ backgroundColor: catColor }}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {cat?.name ?? 'Tanpa Kategori'}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="tabular-nums">{formatDateID(tx.date)}</span>
                          {tx.note && (
                            <>
                              <span>•</span>
                              <span className="truncate max-w-[180px] sm:max-w-xs">{tx.note}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                      <span
                        className={`tabular-nums text-sm font-bold sm:text-base ${
                          tx.type === 'IN'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {tx.type === 'IN' ? '+' : '-'}
                        {formatIDR(tx.amount, privacyMode)}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditTransaction(tx)}
                          title="Ubah Transaksi"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDelete(tx)}
                          title="Pindahkan ke Tong Sampah"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Tombol Melayang (FAB) Mobile */}
      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        aria-label="Catat Transaksi Baru"
        className="fixed bottom-6 right-6 z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-indigo-600 text-white shadow-xl shadow-indigo-900/25 transition active:scale-95 lg:hidden"
      >
        <Plus className="h-6 w-6" />
      </button>

      {/* Bottom Drawer Input Mobile */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs lg:hidden">
          <div className="w-full max-w-lg rounded-t-3xl border-t border-slate-200 bg-white p-5 pb-8 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Catat Transaksi Baru
              </h3>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <QuickInputForm
              categories={categories}
              isSubmitting={isSyncing}
              onSubmit={handleMobileSubmit}
              onCancel={() => setDrawerOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}