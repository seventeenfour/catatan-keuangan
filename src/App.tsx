import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogIn,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { AnalyticsTab } from './components/AnalyticsTab';
import { CategoryDataTab } from './components/CategoryDataTab';
import { Header } from './components/Header';
import { InstallAppButton } from './components/InstallAppButton';
import { QuickInputForm } from './components/QuickInputForm';
import { SummaryTab } from './components/SummaryTab';
import { useAuth } from './hooks/useAuth';
import {
  SessionExpiredError,
  addCategory,
  addTransaction,
  clearGoogleSession,
  fetchFinanceData,
  findOrCreateSpreadsheet,
  setGoogleSession,
  setTransactionDeleted,
  updateCategory,
  updateTransaction,
} from './services/googleApi';
import type { ActiveTab, Category, Transaction } from './types/finance';
import { formatIDR, getCurrentMonthKey } from './utils/formatters';

export default function App() {
  const {
    status: authStatus,
    accessToken,
    expiresAt,
    error: authError,
    isAuthenticated,
    login,
    logout,
  } = useAuth();

  const [spreadsheetId, setSpreadsheetId] = useState<string>('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>('summary');

  const [privacyMode, setPrivacyMode] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('theme') === 'dark';
  });

  const [isSyncing, setIsSyncing] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deleteTargetTx, setDeleteTargetTx] = useState<Transaction | null>(null);

  const hasLoadedInitialRef = useRef(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  // Sinkronkan access_token dari useAuth ke modul googleApi.ts setiap kali token diperbarui
  useEffect(() => {
    setGoogleSession(accessToken, expiresAt ?? 0);
  }, [accessToken, expiresAt]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  const runApiAction = useCallback(async <T,>(action: () => Promise<T>): Promise<T | null> => {
    setIsSyncing(true);
    setErrorMsg(null);
    try {
      const result = await action();
      setSessionExpired(false);
      return result;
    } catch (err) {
      if (err instanceof SessionExpiredError) {
        setSessionExpired(true);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan tidak dikenal.');
      }
      return null;
    } finally {
      setIsSyncing(false);
    }
  }, []);

  // Muat spreadsheet dan data keuangan otomatis satu kali saat sesi autentikasi aktif
  useEffect(() => {
    if (!isAuthenticated || !accessToken || hasLoadedInitialRef.current) {
      return;
    }

    hasLoadedInitialRef.current = true;
    setGoogleSession(accessToken, expiresAt ?? 0);

    let cancelled = false;

    const loadInitialData = async () => {
      setIsSyncing(true);
      setErrorMsg(null);
      try {
        const sheetId = await findOrCreateSpreadsheet();
        const data = await fetchFinanceData(sheetId);
        if (cancelled) return;
        setSpreadsheetId(sheetId);
        setCategories(data.categories);
        setTransactions(data.transactions);
        setSessionExpired(false);
        showToast('Terhubung ke Google Sheets.');
      } catch (err) {
        if (cancelled) return;
        hasLoadedInitialRef.current = false;
        if (err instanceof SessionExpiredError) {
          setSessionExpired(true);
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat data Google Sheets.');
        }
      } finally {
        if (!cancelled) {
          setIsSyncing(false);
        }
      }
    };

    void loadInitialData();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, accessToken, expiresAt, showToast]);

  const syncFromSheets = useCallback(
    async (sheetId: string) => {
      if (!sheetId) return;
      const data = await runApiAction(() => fetchFinanceData(sheetId));
      if (data) {
        setCategories(data.categories);
        setTransactions(data.transactions);
      }
    },
    [runApiAction]
  );

  const handleLogin = async () => {
    setIsSyncing(true);
    setErrorMsg(null);
    try {
      await login();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memulai login Google.');
      setIsSyncing(false);
    }
  };

  const handleRenewSession = async () => {
    setIsSyncing(true);
    setErrorMsg(null);
    try {
      await login();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui sesi Google.');
      setIsSyncing(false);
    }
  };

  const handleLogout = async () => {
    clearGoogleSession();
    await logout();
    hasLoadedInitialRef.current = false;
    setSpreadsheetId('');
    setCategories([]);
    setTransactions([]);
    setSessionExpired(false);
    setErrorMsg(null);
  };

  // Mutasi Transaksi
  const handleAddTransaction = async (tx: Transaction): Promise<boolean> => {
    const res = await runApiAction(() => addTransaction(spreadsheetId, tx));
    if (res !== null) {
      setTransactions((prev) => [...prev, tx]);
      showToast('Transaksi tersimpan.');
      return true;
    }
    return false;
  };

  const handleUpdateTransaction = async (tx: Transaction): Promise<boolean> => {
    const res = await runApiAction(() => updateTransaction(spreadsheetId, tx));
    if (res !== null) {
      setTransactions((prev) => prev.map((item) => (item.id === tx.id ? tx : item)));
      setEditingTx(null);
      showToast('Perubahan transaksi disimpan.');
      return true;
    }
    return false;
  };

  const handleConfirmSoftDelete = async () => {
    if (!deleteTargetTx) return;
    const target = deleteTargetTx;
    const res = await runApiAction(() => setTransactionDeleted(spreadsheetId, target, true));
    if (res !== null) {
      setTransactions((prev) =>
        prev.map((item) => (item.id === target.id ? { ...item, is_deleted: true } : item))
      );
      setDeleteTargetTx(null);
      showToast('Transaksi dipindahkan ke Tong Sampah.');
    }
  };

  const handleRestoreTransaction = async (tx: Transaction): Promise<boolean> => {
    const res = await runApiAction(() => setTransactionDeleted(spreadsheetId, tx, false));
    if (res !== null) {
      setTransactions((prev) =>
        prev.map((item) => (item.id === tx.id ? { ...item, is_deleted: false } : item))
      );
      showToast('Transaksi berhasil dipulihkan.');
      return true;
    }
    return false;
  };

  // Mutasi Kategori
  const handleAddCategory = async (cat: Category): Promise<boolean> => {
    const res = await runApiAction(() => addCategory(spreadsheetId, cat));
    if (res !== null) {
      setCategories((prev) => [...prev, cat]);
      showToast(`Kategori "${cat.name}" ditambahkan.`);
      return true;
    }
    return false;
  };

  const handleUpdateCategory = async (cat: Category): Promise<boolean> => {
    const res = await runApiAction(() => updateCategory(spreadsheetId, cat));
    if (res !== null) {
      setCategories((prev) => prev.map((item) => (item.id === cat.id ? cat : item)));
      showToast(`Kategori "${cat.name}" diperbarui.`);
      return true;
    }
    return false;
  };

  const activeTransactions = useMemo(
    () => transactions.filter((tx) => !tx.is_deleted),
    [transactions]
  );

  const { totalBalance, monthIncome, monthExpense } = useMemo(() => {
    const currentMonth = getCurrentMonthKey();
    let balance = 0;
    let mIn = 0;
    let mOut = 0;

    for (const tx of activeTransactions) {
      if (tx.type === 'IN') {
        balance += tx.amount;
        if (tx.date.startsWith(currentMonth)) mIn += tx.amount;
      } else {
        balance -= tx.amount;
        if (tx.date.startsWith(currentMonth)) mOut += tx.amount;
      }
    }
    return { totalBalance: balance, monthIncome: mIn, monthExpense: mOut };
  }, [activeTransactions]);

  const activeError = errorMsg ?? authError;

  // Layar Pemulihan Sesi (Silent Boot / Callback OAuth)
  if (authStatus === 'loading') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 px-4 dark:bg-slate-950">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-600 dark:text-emerald-400" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Memulihkan sesi Google...
        </p>
      </div>
    );
  }

  // Layar Login Awal
  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-indigo-600 text-white shadow-lg shadow-emerald-600/20">
            <Wallet className="h-7 w-7" />
          </div>

          <h1 className="text-center text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Catatan Keuangan Pribadi
          </h1>
          <p className="mt-2 text-center text-sm text-slate-500 dark:text-slate-400">
            Arsitektur <em>Serverless</em> langsung ke Google Sheets Anda. Kendali data keuangan
            100% di Google Drive pribadi.
          </p>

          <div className="mt-6 space-y-2.5 rounded-2xl bg-slate-50 p-4 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                Menggunakan izin minimal <code>drive.file</code> (hanya mengakses berkas yang dibuat
                aplikasi ini) dengan sesi persisten terenkripsi AES-256-GCM.
              </span>
            </div>
          </div>

          {activeError && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{activeError}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleLogin()}
            disabled={isSyncing}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-indigo-600 px-5 py-3.5 text-sm font-bold text-white shadow-md transition hover:opacity-95 disabled:opacity-60"
          >
            {isSyncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
            {isSyncing ? 'Mengalihkan ke Google...' : 'Masuk dengan Google'}
          </button>

          <div className="mt-4 flex justify-center">
            <InstallAppButton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-24 dark:bg-slate-950">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-5 sm:px-6 lg:py-8">
        <div className="flex justify-end">
          <InstallAppButton />
        </div>

        <Header
          totalBalance={totalBalance}
          monthIncome={monthIncome}
          monthExpense={monthExpense}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          privacyMode={privacyMode}
          onTogglePrivacy={() => setPrivacyMode((p) => !p)}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
          isSyncing={isSyncing}
          onRefresh={() => {
            void syncFromSheets(spreadsheetId);
          }}
          onLogout={() => {
            void handleLogout();
          }}
        />

        {/* Banner Pemulihan Sesi Jika Refresh Token Dicabut/Kedaluwarsa */}
        {sessionExpired && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                Sesi Google Anda berakhir atau dicabut. Data di layar tetap aman.
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleRenewSession()}
              disabled={isSyncing}
              className="rounded-xl bg-amber-600 px-3.5 py-1.5 font-semibold text-white transition hover:bg-amber-700 disabled:opacity-50"
            >
              Masuk Ulang Google
            </button>
          </div>
        )}

        {/* Banner Error API */}
        {activeError && (
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{activeError}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="rounded-lg p-1 hover:bg-rose-100 dark:hover:bg-rose-900/60"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Konten 3 Tab */}
        <main>
          {activeTab === 'summary' && (
            <SummaryTab
              transactions={activeTransactions}
              categories={categories}
              privacyMode={privacyMode}
              isSyncing={isSyncing}
              onAddTransaction={handleAddTransaction}
              onEditTransaction={setEditingTx}
              onRequestDelete={setDeleteTargetTx}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsTab
              transactions={activeTransactions}
              categories={categories}
              privacyMode={privacyMode}
              darkMode={darkMode}
              onEditTransaction={setEditingTx}
              onRequestDelete={setDeleteTargetTx}
            />
          )}

          {activeTab === 'categories' && (
            <CategoryDataTab
              categories={categories}
              allTransactions={transactions}
              spreadsheetId={spreadsheetId}
              privacyMode={privacyMode}
              isSyncing={isSyncing}
              onAddCategory={handleAddCategory}
              onUpdateCategory={handleUpdateCategory}
              onRestoreTransaction={handleRestoreTransaction}
            />
          )}
        </main>
      </div>

      {/* Modal Ubah Transaksi */}
      {editingTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Ubah Transaksi</h3>
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <QuickInputForm
              categories={categories}
              initialTransaction={editingTx}
              isSubmitting={isSyncing}
              onSubmit={handleUpdateTransaction}
              onCancel={() => setEditingTx(null)}
            />
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Soft Delete */}
      {deleteTargetTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <Trash2 className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Pindahkan ke Tong Sampah?
            </h3>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Transaksi senilai{' '}
              <strong className="tabular-nums text-slate-800 dark:text-slate-200">
                {formatIDR(deleteTargetTx.amount, privacyMode)}
              </strong>{' '}
              akan disembunyikan dari saldo dan grafik. Anda masih bisa memulihkannya di tab{' '}
              <strong>Kategori &amp; Data</strong>.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetTx(null)}
                disabled={isSyncing}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmSoftDelete}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {isSyncing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Pindahkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notifikasi Toast */}
      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg dark:bg-white dark:text-slate-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}