export function getTodayLocalISO(dateObj: Date = new Date()): string {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCurrentMonthKey(dateObj: Date = new Date()): string {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function parseLocalISODate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1);
}

export function shiftLocalISODate(isoDate: string, deltaDays: number): string {
  const date = parseLocalISODate(isoDate);
  date.setDate(date.getDate() + deltaDays);
  return getTodayLocalISO(date);
}

export function formatIDR(amount: number, privacyMode = false): string {
  if (privacyMode) return 'Rp •••••••';
  const sign = amount < 0 ? '-' : '';
  const absVal = Math.abs(Math.trunc(amount));
  return `${sign}Rp ${absVal.toLocaleString('id-ID')}`;
}

export function formatCompactIDR(amount: number, privacyMode = false): string {
  if (privacyMode) return '•••';
  const sign = amount < 0 ? '-' : '';
  const absVal = Math.abs(amount);
  if (absVal >= 1_000_000_000) return `${sign}${(absVal / 1_000_000_000).toFixed(1)}M`;
  if (absVal >= 1_000_000) return `${sign}${(absVal / 1_000_000).toFixed(1)}jt`;
  if (absVal >= 1_000) return `${sign}${Math.round(absVal / 1_000)}rb`;
  return `${sign}${Math.trunc(absVal)}`;
}

export function formatDateID(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const date = parseLocalISODate(isoDate);
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatInputThousands(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
}

export function parseAmountInput(raw: string): number | null {
  const digitsOnly = raw.replace(/\D/g, '');
  if (!digitsOnly) return null;
  const parsed = Number(digitsOnly);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

export function parseBudgetInput(raw: string): number {
  const digitsOnly = raw.replace(/\D/g, '');
  if (!digitsOnly) return 0;
  const parsed = Number(digitsOnly);
  if (!Number.isSafeInteger(parsed) || parsed < 0) return 0;
  return parsed;
}