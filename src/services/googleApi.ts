import type { Category, Transaction } from '../types/finance';

const SPREADSHEET_TITLE = 'Catatan_Keuangan_Pribadi';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';

let accessToken: string | null = null;
let tokenExpiresAt = 0;
let inFlightSpreadsheetPromise: Promise<string> | null = null;
let mutationQueue: Promise<unknown> = Promise.resolve();

export class SessionExpiredError extends Error {
  constructor() {
    super('Sesi Google telah berakhir (batas 1 jam). Klik "Perbarui Sesi Google" untuk melanjutkan.');
    this.name = 'SessionExpiredError';
  }
}

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisErrorResponse {
  type: 'popup_failed_to_open' | 'popup_closed' | 'unknown';
  message?: string;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: GisTokenResponse) => void;
            error_callback?: (error: GisErrorResponse) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForGoogleGis(timeoutMs = 5000): Promise<void> {
  const start = Date.now();
  while (!window.google?.accounts?.oauth2) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(
        'Skrip Google Identity Services gagal dimuat. Periksa koneksi internet atau matikan pemblokir skrip.'
      );
    }
    await sleep(100);
  }
}

export async function requestGoogleLogin(silentPrompt = false): Promise<string> {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error('VITE_GOOGLE_CLIENT_ID belum dikonfigurasi pada file .env.local.');
  }

  await waitForGoogleGis();

  return new Promise((resolve, reject) => {
    let settled = false;

    const tokenClient = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (response) => {
        if (settled) return;
        settled = true;
        if (response.error || !response.access_token) {
          reject(
            new Error(
              response.error_description || response.error || 'Gagal memperoleh access token Google.'
            )
          );
          return;
        }
        accessToken = response.access_token;
        const lifetimeSec = Number(response.expires_in) || 3599;
        // Buffer aman 60 detik sebelum token benar-benar kedaluwarsa di sisi server Google
        tokenExpiresAt = Date.now() + Math.max(60, lifetimeSec - 60) * 1000;
        resolve(response.access_token);
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;
        if (err.type === 'popup_closed') {
          reject(new Error('Jendela login Google ditutup sebelum proses selesai.'));
        } else if (err.type === 'popup_failed_to_open') {
          reject(new Error('Popup login diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.'));
        } else {
          reject(new Error(err.message || 'Terjadi kesalahan autentikasi Google OAuth.'));
        }
      },
    });

    tokenClient.requestAccessToken({ prompt: silentPrompt ? '' : 'consent' });
  });
}

export function logoutGoogle(): void {
  accessToken = null;
  tokenExpiresAt = 0;
  inFlightSpreadsheetPromise = null;
}

export function hasActiveSession(): boolean {
  return Boolean(accessToken) && Date.now() < tokenExpiresAt;
}

function enqueueMutation<T>(task: () => Promise<T>): Promise<T> {
  const next = mutationQueue.then(task, task);
  mutationQueue = next.catch(() => undefined);
  return next;
}

async function apiFetch<T>(url: string, options: RequestInit = {}, retryCount = 0): Promise<T> {
  if (!accessToken || Date.now() >= tokenExpiresAt) {
    accessToken = null;
    tokenExpiresAt = 0;
    throw new SessionExpiredError();
  }

  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    accessToken = null;
    tokenExpiresAt = 0;
    throw new SessionExpiredError();
  }

  // HTTP 429 menjamin permintaan ditolak sebelum dieksekusi; aman untuk exponential backoff
  if (res.status === 429 && retryCount < 2) {
    await sleep((retryCount + 1) * 1200 + Math.random() * 300);
    return apiFetch<T>(url, options, retryCount + 1);
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google API Error (${res.status}): ${errText}`);
  }

  return res.json() as Promise<T>;
}

function toSafeString(val: unknown, fallback = ''): string {
  if (val === null || val === undefined) return fallback;
  return String(val);
}

function toSafeInt(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.trunc(val);
  }
  const cleaned = String(val ?? '').replace(/[^\d-]/g, '');
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

function toSafeBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  return String(val ?? '').trim().toUpperCase() === 'TRUE';
}

export function findOrCreateSpreadsheet(): Promise<string> {
  if (inFlightSpreadsheetPromise) {
    return inFlightSpreadsheetPromise;
  }

  inFlightSpreadsheetPromise = (async () => {
    const query = encodeURIComponent(
      `name='${SPREADSHEET_TITLE}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`
    );
    const searchRes = await apiFetch<{ files?: Array<{ id: string; name: string }> }>(
      `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=createdTime%20asc&fields=files(id,name)`
    );

    if (searchRes.files && searchRes.files.length > 0) {
      return searchRes.files[0].id;
    }

    const createRes = await apiFetch<{ spreadsheetId: string }>(
      'https://sheets.googleapis.com/v4/spreadsheets',
      {
        method: 'POST',
        body: JSON.stringify({
          properties: { title: SPREADSHEET_TITLE, timeZone: 'Asia/Jakarta' },
          sheets: [
            { properties: { title: 'transactions' } },
            { properties: { title: 'categories' } },
          ],
        }),
      }
    );

    const spreadsheetId = createRes.spreadsheetId;

    const txHeaders = [
      ['id', 'date', 'type', 'amount', 'category_id', 'note', 'created_at', 'is_deleted'],
    ];

    const defaultCategories: (string | number | boolean)[][] = [
      ['id', 'name', 'type', 'icon', 'color', 'monthly_budget', 'is_archived'],
      [crypto.randomUUID(), 'Gaji / Pemasukan', 'IN', 'Wallet', '#10B981', 0, false],
      [crypto.randomUUID(), 'Proyek / Freelance', 'IN', 'Briefcase', '#6366F1', 0, false],
      [crypto.randomUUID(), 'Makan & Minum', 'OUT', 'Utensils', '#F97316', 1000000, false],
      [crypto.randomUUID(), 'Transportasi', 'OUT', 'Bike', '#3B82F6', 300000, false],
      [crypto.randomUUID(), 'Kopi & Jajan', 'OUT', 'Coffee', '#A855F7', 250000, false],
      [crypto.randomUUID(), 'Tagihan & Rutin', 'OUT', 'Receipt', '#EF4444', 500000, false],
    ];

    await apiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({
          valueInputOption: 'RAW',
          data: [
            { range: 'transactions!A1:H1', values: txHeaders },
            { range: 'categories!A1:G7', values: defaultCategories },
          ],
        }),
      }
    );

    return spreadsheetId;
  })();

  inFlightSpreadsheetPromise.finally(() => {
    inFlightSpreadsheetPromise = null;
  });

  return inFlightSpreadsheetPromise;
}

export async function fetchFinanceData(spreadsheetId: string): Promise<{
  categories: Category[];
  transactions: Transaction[];
}> {
  const res = await apiFetch<{ valueRanges?: Array<{ values?: unknown[][] }> }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet` +
      `?ranges=categories!A2:G&ranges=transactions!A2:H` +
      `&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`
  );

  const rawCategories = res.valueRanges?.[0]?.values ?? [];
  const rawTransactions = res.valueRanges?.[1]?.values ?? [];

  const categories: Category[] = rawCategories
    .filter((row) => Boolean(row[0]))
    .map((row) => ({
      id: toSafeString(row[0]),
      name: toSafeString(row[1]),
      type: toSafeString(row[2]) === 'IN' ? 'IN' : 'OUT',
      icon: toSafeString(row[3], 'Tag'),
      color: toSafeString(row[4], '#64748B'),
      monthly_budget: Math.max(0, toSafeInt(row[5])),
      is_archived: toSafeBool(row[6]),
    }));

  const transactions: Transaction[] = rawTransactions
    .filter((row) => Boolean(row[0]))
    .map((row) => ({
      id: toSafeString(row[0]),
      date: toSafeString(row[1]),
      type: toSafeString(row[2]) === 'IN' ? 'IN' : 'OUT',
      amount: Math.max(0, toSafeInt(row[3])),
      category_id: toSafeString(row[4]),
      note: toSafeString(row[5]),
      created_at: toSafeString(row[6]),
      is_deleted: toSafeBool(row[7]),
    }));

  return { categories, transactions };
}

async function findRowNumberById(
  spreadsheetId: string,
  sheetName: 'transactions' | 'categories',
  targetId: string
): Promise<number> {
  const res = await apiFetch<{ values?: unknown[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${sheetName}!A2:A` +
      `?valueRenderOption=UNFORMATTED_VALUE`
  );
  const rows = res.values ?? [];
  const index = rows.findIndex((row) => toSafeString(row[0]) === targetId);
  if (index === -1) {
    throw new Error(`Data dengan ID ${targetId} tidak ditemukan pada sheet ${sheetName}.`);
  }
  return index + 2;
}

export function addTransaction(spreadsheetId: string, tx: Transaction): Promise<void> {
  if (!Number.isSafeInteger(tx.amount) || tx.amount <= 0) {
    return Promise.reject(new Error('Nominal transaksi wajib berupa bilangan bulat positif.'));
  }

  return enqueueMutation(async () => {
    await apiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/transactions!A:H:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      {
        method: 'POST',
        body: JSON.stringify({
          values: [
            [
              tx.id,
              tx.date,
              tx.type,
              tx.amount,
              tx.category_id,
              tx.note,
              tx.created_at,
              tx.is_deleted,
            ],
          ],
        }),
      }
    );
  });
}

export function updateTransaction(spreadsheetId: string, tx: Transaction): Promise<void> {
  if (!Number.isSafeInteger(tx.amount) || tx.amount <= 0) {
    return Promise.reject(new Error('Nominal transaksi wajib berupa bilangan bulat positif.'));
  }

  return enqueueMutation(async () => {
    const rowNumber = await findRowNumberById(spreadsheetId, 'transactions', tx.id);
    await apiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/transactions!A${rowNumber}:H${rowNumber}?valueInputOption=RAW`,
      {
        method: 'PUT',
        body: JSON.stringify({
          values: [
            [
              tx.id,
              tx.date,
              tx.type,
              tx.amount,
              tx.category_id,
              tx.note,
              tx.created_at,
              tx.is_deleted,
            ],
          ],
        }),
      }
    );
  });
}

export function setTransactionDeleted(
  spreadsheetId: string,
  tx: Transaction,
  isDeleted: boolean
): Promise<void> {
  return updateTransaction(spreadsheetId, { ...tx, is_deleted: isDeleted });
}

export function addCategory(spreadsheetId: string, cat: Category): Promise<void> {
  if (!Number.isSafeInteger(cat.monthly_budget) || cat.monthly_budget < 0) {
    return Promise.reject(new Error('Anggaran bulanan wajib berupa bilangan bulat >= 0.'));
  }

  return enqueueMutation(async () => {
    await apiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/categories!A:G:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      {
        method: 'POST',
        body: JSON.stringify({
          values: [
            [
              cat.id,
              cat.name,
              cat.type,
              cat.icon,
              cat.color,
              cat.monthly_budget,
              cat.is_archived,
            ],
          ],
        }),
      }
    );
  });
}

export function updateCategory(spreadsheetId: string, cat: Category): Promise<void> {
  if (!Number.isSafeInteger(cat.monthly_budget) || cat.monthly_budget < 0) {
    return Promise.reject(new Error('Anggaran bulanan wajib berupa bilangan bulat >= 0.'));
  }

  return enqueueMutation(async () => {
    const rowNumber = await findRowNumberById(spreadsheetId, 'categories', cat.id);
    await apiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/categories!A${rowNumber}:G${rowNumber}?valueInputOption=RAW`,
      {
        method: 'PUT',
        body: JSON.stringify({
          values: [
            [
              cat.id,
              cat.name,
              cat.type,
              cat.icon,
              cat.color,
              cat.monthly_budget,
              cat.is_archived,
            ],
          ],
        }),
      }
    );
  });
}