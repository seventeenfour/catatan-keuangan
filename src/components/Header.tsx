import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Eye,
  EyeOff,
  FolderCog,
  LayoutList,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Wallet,
} from 'lucide-react';
import type { ActiveTab } from '../types/finance';
import { formatIDR } from '../utils/formatters';

interface HeaderProps {
  totalBalance: number;
  monthIncome: number;
  monthExpense: number;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  privacyMode: boolean;
  onTogglePrivacy: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  isSyncing: boolean;
  onRefresh: () => void;
  onLogout: () => void;
}

export function Header({
  totalBalance,
  monthIncome,
  monthExpense,
  activeTab,
  onTabChange,
  privacyMode,
  onTogglePrivacy,
  darkMode,
  onToggleDark,
  isSyncing,
  onRefresh,
  onLogout,
}: HeaderProps) {
  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof LayoutList }> = [
    { id: 'summary', label: 'Ringkas', icon: LayoutList },
    { id: 'analytics', label: 'Analitik', icon: BarChart3 },
    { id: 'categories', label: 'Kategori & Data', icon: FolderCog },
  ];

  return (
    <header className="space-y-4">
      {/* Baris Utilitas Atas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-indigo-600 text-white shadow-sm">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              Catatan Keuangan
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sinkronisasi langsung Google Sheets
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePrivacy}
            title={privacyMode ? 'Tampilkan Nominal' : 'Aktifkan Mode Privasi'}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              privacyMode
                ? 'border-indigo-500/40 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            <span className="hidden sm:inline">{privacyMode ? 'Privasi Aktif' : 'Privasi'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDark}
            title={darkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isSyncing}
            title="Muat Ulang Data dari Google Sheets"
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onLogout}
            title="Keluar Sesi Google"
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </div>

      {/* Kartu Saldo Fintech Modern (Gradien Emerald -> Indigo) */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-600 to-indigo-700 p-5 text-white shadow-lg shadow-emerald-900/10 sm:p-6">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-indigo-400/20 blur-2xl" />

        <div className="relative flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-emerald-100/90">
              Total Saldo Global
            </p>
            <p className="tabular-nums mt-1.5 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {formatIDR(totalBalance, privacyMode)}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:min-w-[320px]">
            <div className="rounded-xl bg-white/15 px-3.5 py-2.5 backdrop-blur-sm">
              <div className="flex items-center gap-1.5 text-xs text-emerald-100">
                <ArrowDownLeft className="h-3.5 w-3.5" />
                <span>Masuk Bulan Ini</span>
              </div>
              <p className="tabular-nums mt-1 text-sm font-bold sm:text-base">
                {formatIDR(monthIncome, privacyMode)}
              </p>
            </div>
            <div className="rounded-xl bg-white/15 px-3.5 py-2.5 backdrop-blur-sm">
              <div className="flex items-center gap-1.5 text-xs text-indigo-100">
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>Keluar Bulan Ini</span>
              </div>
              <p className="tabular-nums mt-1 text-sm font-bold sm:text-base">
                {formatIDR(monthExpense, privacyMode)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Navigasi 3 Tab */}
      <nav className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                active
                  ? 'bg-gradient-to-r from-emerald-600 to-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </header>
  );
}