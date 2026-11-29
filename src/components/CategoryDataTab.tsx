import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { Category, Transaction, TransactionType } from '../types/finance';
import { exportFullBackupToJson, exportTransactionsToCsv } from '../utils/exporters';
import {
  formatDateID,
  formatIDR,
  formatInputThousands,
  parseBudgetInput,
} from '../utils/formatters';
import { CATEGORY_COLORS, CATEGORY_ICON_NAMES, getCategoryIcon } from '../utils/icons';

interface CategoryDataTabProps {
  categories: Category[];
  allTransactions: Transaction[];
  spreadsheetId: string;
  privacyMode: boolean;
  isSyncing: boolean;
  onAddCategory: (cat: Category) => Promise<boolean>;
  onUpdateCategory: (cat: Category) => Promise<boolean>;
  onRestoreTransaction: (tx: Transaction) => Promise<boolean>;
}

export function CategoryDataTab({
  categories,
  allTransactions,
  spreadsheetId,
  privacyMode,
  isSyncing,
  onAddCategory,
  onUpdateCategory,
  onRestoreTransaction,
}: CategoryDataTabProps) {
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<TransactionType>('OUT');
  const [icon, setIcon] = useState('Utensils');
  const [color, setColor] = useState(CATEGORY_COLORS[0]);
  const [budgetDisplay, setBudgetDisplay] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const deletedTransactions = useMemo(() => {
    return allTransactions
      .filter((tx) => tx.is_deleted)
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at)
      );
  }, [allTransactions]);

  const resetForm = () => {
    setEditingCat(null);
    setName('');
    setType('OUT');
    setIcon('Utensils');
    setColor(CATEGORY_COLORS[0]);
    setBudgetDisplay('');
    setFormError(null);
  };

  const startEdit = (cat: Category) => {
    setEditingCat(cat);
    setName(cat.name);
    setType(cat.type);
    setIcon(cat.icon);
    setColor(cat.color);
    setBudgetDisplay(cat.monthly_budget > 0 ? formatInputThousands(String(cat.monthly_budget)) : '');
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmed = name.trim();
    if (!trimmed) {
      setFormError('Nama kategori wajib diisi.');
      return;
    }

    const monthlyBudget = type === 'OUT' ? parseBudgetInput(budgetDisplay) : 0;

    const payload: Category = {
      id: editingCat?.id ?? crypto.randomUUID(),
      name: trimmed,
      type,
      icon,
      color,
      monthly_budget: monthlyBudget,
      is_archived: editingCat?.is_archived ?? false,
    };

    const ok = editingCat
      ? await onUpdateCategory(payload)
      : await onAddCategory(payload);

    if (ok) resetForm();
  };

  const handleToggleArchive = async (cat: Category) => {
    await onUpdateCategory({ ...cat, is_archived: !cat.is_archived });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Tambah / Ubah Kategori */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">
            {editingCat ? `Ubah Kategori: ${editingCat.name}` : 'Tambah Kategori Baru'}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Nama Kategori
              </label>
              <input
                type="text"
                maxLength={40}
                placeholder="Contoh: Kos & Listrik, Investasi..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType('OUT')}
                className={`rounded-xl py-2 text-xs font-semibold transition ${
                  type === 'OUT'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Pengeluaran (OUT)
              </button>
              <button
                type="button"
                onClick={() => setType('IN')}
                className={`rounded-xl py-2 text-xs font-semibold transition ${
                  type === 'IN'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Pemasukan (IN)
              </button>
            </div>

            {type === 'OUT' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Batas Anggaran Bulanan (Opsional, 0 = tanpa batas)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={budgetDisplay}
                    onChange={(e) => setBudgetDisplay(formatInputThousands(e.target.value))}
                    className="tabular-nums w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm font-semibold outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>
            )}

            {/* Pemilih Warna */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Warna Penanda
              </label>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    className={`h-7 w-7 rounded-full transition ${
                      color === hex ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900' : ''
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Pilih warna ${hex}`}
                  />
                ))}
              </div>
            </div>

            {/* Pemilih Ikon */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Ikon Kategori
              </label>
              <div className="grid grid-cols-6 gap-1.5">
                {CATEGORY_ICON_NAMES.map((iconName) => {
                  const IconComp = getCategoryIcon(iconName);
                  const active = icon === iconName;
                  return (
                    <button
                      key={iconName}
                      type="button"
                      onClick={() => setIcon(iconName)}
                      className={`flex h-9 items-center justify-center rounded-xl border transition ${
                        active
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                      title={iconName}
                    >
                      <IconComp className="h-4 w-4" />
                    </button>
                  );
                })}
              </div>
            </div>

            {formError && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                {formError}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              {editingCat && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="w-1/3 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                disabled={isSyncing}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm disabled:opacity-50"
              >
                {isSyncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {editingCat ? 'Simpan Perubahan' : 'Tambah Kategori'}
              </button>
            </div>
          </form>
        </section>

        {/* Daftar Kategori Aktif & Arsip */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <h2 className="mb-1 text-base font-bold text-slate-900 dark:text-white">
            Daftar Kategori ({categories.length})
          </h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Kategori diarsipkan tetap menjaga histori grafik tanpa muncul di form input baru.
          </p>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {categories.map((cat) => {
              const IconComp = getCategoryIcon(cat.icon);
              return (
                <li
                  key={cat.id}
                  className={`flex items-center justify-between gap-3 py-3 ${
                    cat.is_archived ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: cat.color }}
                    >
                      <IconComp className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {cat.name}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            cat.type === 'IN'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {cat.type}
                        </span>
                        {cat.is_archived && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                            Arsip
                          </span>
                        )}
                      </div>
                      {cat.type === 'OUT' && (
                        <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                          Anggaran:{' '}
                          {cat.monthly_budget > 0
                            ? `${formatIDR(cat.monthly_budget, privacyMode)} / bln`
                            : 'Tanpa batas'}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(cat)}
                      title="Ubah Kategori"
                      className="rounded-lg p-2 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/60"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleArchive(cat)}
                      disabled={isSyncing}
                      title={cat.is_archived ? 'Aktifkan Ulang' : 'Arsipkan'}
                      className="rounded-lg p-2 text-slate-400 hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/60"
                    >
                      {cat.is_archived ? (
                        <ArchiveRestore className="h-4 w-4" />
                      ) : (
                        <Archive className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {/* Tong Sampah Soft Delete (4B) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trash2 className="h-5 w-5 text-rose-500" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Tong Sampah Transaksi ({deletedTransactions.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Transaksi di sini tidak masuk saldo maupun grafik dan dapat dipulihkan kapan saja.
              </p>
            </div>
          </div>
        </div>

        {deletedTransactions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500 dark:border-slate-800">
            Tong sampah kosong.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {deletedTransactions.map((tx) => {
              const cat = categoryMap.get(tx.category_id);
              return (
                <li
                  key={tx.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {cat?.name ?? 'Tanpa Kategori'}{' '}
                      <span className="tabular-nums font-bold text-slate-500">
                        ({tx.type === 'IN' ? '+' : '-'}
                        {formatIDR(tx.amount, privacyMode)})
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDateID(tx.date)} {tx.note ? `• ${tx.note}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={() => onRestoreTransaction(tx)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Pulihkan
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Ekspor Manual & Tautan Cloud */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-1 text-base font-bold text-slate-900 dark:text-white">
          Cadangan Manual &amp; Akses Langsung Google Cloud
        </h2>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          Ekspor CSV telah dilengkapi UTF-8 BOM (kompatibel Excel Windows) dan sanitasi OWASP
          Formula Injection.
        </p>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => exportTransactionsToCsv(allTransactions, categories, false)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
          >
            <Download className="h-4 w-4" />
            Unduh CSV (Aktif)
          </button>

          <button
            type="button"
            onClick={() => exportTransactionsToCsv(allTransactions, categories, true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Unduh CSV (+ Sampah)
          </button>

          <button
            type="button"
            onClick={() => exportFullBackupToJson(allTransactions, categories, spreadsheetId)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
          >
            <FileJson className="h-4 w-4" />
            Unduh Backup JSON Penuh
          </button>

          <a
            href={`https://docs.google.com/spreadsheets/d/${spreadsheetId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ExternalLink className="h-4 w-4" />
            Buka Google Sheets
          </a>

          <a
            href="https://drive.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ExternalLink className="h-4 w-4" />
            Buka Google Drive
          </a>
        </div>
      </section>
    </div>
  );
}