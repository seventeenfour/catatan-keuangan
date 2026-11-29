import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowDownLeft, ArrowUpRight, Check, Loader2 } from 'lucide-react';
import type { Category, Transaction, TransactionType } from '../types/finance';
import {
  formatInputThousands,
  getTodayLocalISO,
  parseAmountInput,
} from '../utils/formatters';

interface QuickInputFormProps {
  categories: Category[];
  initialTransaction?: Transaction | null;
  isSubmitting: boolean;
  onSubmit: (tx: Transaction) => Promise<boolean>;
  onCancel?: () => void;
  submitLabel?: string;
}

export function QuickInputForm({
  categories,
  initialTransaction = null,
  isSubmitting,
  onSubmit,
  onCancel,
  submitLabel,
}: QuickInputFormProps) {
  const isEditing = Boolean(initialTransaction);

  const [type, setType] = useState<TransactionType>(initialTransaction?.type ?? 'OUT');
  const [amountDisplay, setAmountDisplay] = useState<string>(
    initialTransaction ? formatInputThousands(String(initialTransaction.amount)) : ''
  );
  const [date, setDate] = useState<string>(initialTransaction?.date ?? getTodayLocalISO());
  const [note, setNote] = useState<string>(initialTransaction?.note ?? '');
  const [categoryId, setCategoryId] = useState<string>(initialTransaction?.category_id ?? '');
  const [formError, setFormError] = useState<string | null>(null);

  const availableCategories = useMemo(() => {
    return categories.filter(
      (cat) =>
        cat.type === type &&
        (!cat.is_archived || (isEditing && cat.id === initialTransaction?.category_id))
    );
  }, [categories, type, isEditing, initialTransaction]);

  useEffect(() => {
    const stillValid = availableCategories.some((c) => c.id === categoryId);
    if (!stillValid) {
      setCategoryId(availableCategories[0]?.id ?? '');
    }
  }, [availableCategories, categoryId]);

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedAmount = parseAmountInput(amountDisplay);
    if (!parsedAmount) {
      setFormError('Masukkan nominal rupiah berupa bilangan bulat lebih dari 0.');
      return;
    }

    if (!categoryId) {
      setFormError('Belum ada kategori aktif untuk tipe ini. Tambahkan di tab Kategori & Data.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setFormError('Format tanggal tidak valid.');
      return;
    }

    const payload: Transaction = {
      id: initialTransaction?.id ?? crypto.randomUUID(),
      date,
      type,
      amount: parsedAmount,
      category_id: categoryId,
      note: note.trim(),
      created_at: initialTransaction?.created_at ?? new Date().toISOString(),
      is_deleted: initialTransaction?.is_deleted ?? false,
    };

    const ok = await onSubmit(payload);
    if (ok && !isEditing) {
      setAmountDisplay('');
      setNote('');
      setDate(getTodayLocalISO());
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Pemilih Tipe IN / OUT */}
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
        <button
          type="button"
          onClick={() => handleTypeSwitch('OUT')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition sm:text-sm ${
            type === 'OUT'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <ArrowUpRight className="h-4 w-4" />
          Pengeluaran
        </button>
        <button
          type="button"
          onClick={() => handleTypeSwitch('IN')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition sm:text-sm ${
            type === 'IN'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <ArrowDownLeft className="h-4 w-4" />
          Pemasukan
        </button>
      </div>

      {/* Nominal IDR */}
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
          Nominal (IDR)
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
            Rp
          </span>
          <input
            type="text"
            inputMode="numeric"
            placeholder="0"
            value={amountDisplay}
            onChange={(e) => setAmountDisplay(formatInputThousands(e.target.value))}
            className="tabular-nums w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-lg font-bold text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:focus:bg-slate-900"
            required
          />
        </div>
      </div>

      {/* Kategori */}
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
          Kategori
        </label>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:focus:bg-slate-900"
          required
        >
          {availableCategories.length === 0 ? (
            <option value="">Tidak ada kategori aktif</option>
          ) : (
            availableCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
                {cat.is_archived ? ' (Diarsipkan)' : ''}
              </option>
            ))
          )}
        </select>
      </div>

      {/* Tanggal */}
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
          Tanggal Transaksi
        </label>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="tabular-nums w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:focus:bg-slate-900"
          required
        />
      </div>

      {/* Catatan Opsional */}
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
          Catatan (Opsional)
        </label>
        <input
          type="text"
          maxLength={140}
          placeholder="Contoh: Makan siang nasi padang, bensin..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:focus:bg-slate-900"
        />
      </div>

      {formError && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300">
          {formError}
        </p>
      )}

      {/* Tombol Aksi */}
      <div className="flex items-center gap-2 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="w-1/3 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Batal
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting || availableCategories.length === 0}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" />
          )}
          {submitLabel ?? (isEditing ? 'Simpan Perubahan' : 'Simpan Transaksi')}
        </button>
      </div>
    </form>
  );
}