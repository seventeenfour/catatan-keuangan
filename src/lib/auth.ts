export interface AuthSession {
  accessToken: string;
  expiresAt: number; // Unix timestamp dalam milidetik
  scope: string;
}

export type RefreshResult =
  | { status: 'authenticated'; session: AuthSession }
  | { status: 'unauthenticated'; reason: string }
  | { status: 'transient_error'; reason: string };

interface AuthApiResponse {
  access_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_SCOPES = 'https://www.googleapis.com/auth/drive.file';

const PKCE_VERIFIER_KEY = 'ck_oauth_pkce_verifier';
const OAUTH_STATE_KEY = 'ck_oauth_state';

let inFlightRefresh: Promise<RefreshResult> | null = null;
let inFlightCallback: Promise<AuthSession | null> | null = null;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function generateRandomBase64Url(byteLength: number): string {
  const bytes = new Uint8Array(new ArrayBuffer(byteLength));
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

async function computeS256Challenge(verifier: string): Promise<string> {
  const encoded = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return bytesToBase64Url(new Uint8Array(digest));
}

function getClientId(): string {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  if (!clientId) {
    throw new Error('VITE_GOOGLE_CLIENT_ID belum dikonfigurasi pada environment variables.');
  }
  return clientId;
}

/**
 * Memulai OAuth 2.0 Authorization Code Flow + PKCE (S256) dengan full-page redirect.
 */
export async function startGoogleLogin(): Promise<void> {
  const clientId = getClientId();
  const codeVerifier = generateRandomBase64Url(64);
  const codeChallenge = await computeS256Challenge(codeVerifier);
  const state = generateRandomBase64Url(32);

  sessionStorage.setItem(PKCE_VERIFIER_KEY, codeVerifier);
  sessionStorage.setItem(OAUTH_STATE_KEY, state);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: window.location.origin,
    response_type: 'code',
    scope: GOOGLE_SCOPES,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    state,
  });

  window.location.assign(`${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`);
}

/**
 * Memeriksa apakah URL saat ini membawa parameter callback OAuth (?code=...&state=...).
 * Aman dipanggil ulang pada React StrictMode karena memakai single-flight lock.
 */
export function handleOAuthCallback(): Promise<AuthSession | null> {
  if (inFlightCallback) {
    return inFlightCallback;
  }

  inFlightCallback = (async () => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('code');
    const returnedState = url.searchParams.get('state');
    const oauthError = url.searchParams.get('error');

    if (!code && !oauthError) {
      return null;
    }

    // Bersihkan query string segera agar authorization code tidak tertinggal di history/URL bar.
    window.history.replaceState({}, document.title, url.pathname + url.hash);

    const savedVerifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);
    const savedState = sessionStorage.getItem(OAUTH_STATE_KEY);
    sessionStorage.removeItem(PKCE_VERIFIER_KEY);
    sessionStorage.removeItem(OAUTH_STATE_KEY);

    if (oauthError) {
      throw new Error(`Otorisasi Google dibatalkan atau gagal: ${oauthError}`);
    }

    if (!code || !savedVerifier || !savedState || returnedState !== savedState) {
      throw new Error('Validasi state/PKCE gagal. Silakan ulangi proses login.');
    }

    const res = await fetch('/api/auth/exchange', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, code_verifier: savedVerifier }),
    });

    const data = (await res.json().catch(() => ({}))) as AuthApiResponse;
    if (!res.ok || !data.access_token || !data.expires_in) {
      throw new Error(data.error_description ?? data.error ?? 'Gagal menukarkan authorization code.');
    }

    return {
      accessToken: data.access_token,
      expiresAt: Date.now() + data.expires_in * 1000,
      scope: data.scope ?? GOOGLE_SCOPES,
    };
  })().finally(() => {
    inFlightCallback = null;
  });

  return inFlightCallback;
}

/**
 * Meminta access_token baru secara senyap menggunakan HttpOnly cookie di backend.
 * Menggunakan deduplikasi agar panggilan paralel hanya menghasilkan 1 request HTTP.
 */
export function refreshAccessToken(): Promise<RefreshResult> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async (): Promise<RefreshResult> => {
    let res: Response;
    try {
      res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'same-origin',
      });
    } catch {
      return { status: 'transient_error', reason: 'network_offline' };
    }

    const data = (await res.json().catch(() => ({}))) as AuthApiResponse;

    if (res.ok && data.access_token && data.expires_in) {
      return {
        status: 'authenticated',
        session: {
          accessToken: data.access_token,
          expiresAt: Date.now() + data.expires_in * 1000,
          scope: data.scope ?? GOOGLE_SCOPES,
        },
      };
    }

    if (res.status === 401) {
      return {
        status: 'unauthenticated',
        reason: data.error ?? 'unauthorized',
      };
    }

    return {
      status: 'transient_error',
      reason: data.error ?? `http_${res.status}`,
    };
  })().finally(() => {
    inFlightRefresh = null;
  });

  return inFlightRefresh;
}

/**
 * Mencabut refresh token di Google dan menghapus HttpOnly cookie di browser.
 */
export async function logoutSession(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    });
  } catch {
    // Tetap bersihkan state lokal meskipun perangkat sedang offline.
  }
}