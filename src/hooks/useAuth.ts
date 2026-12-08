import { useCallback, useEffect, useRef, useState } from 'react';
import {
  handleOAuthCallback,
  logoutSession,
  refreshAccessToken,
  startGoogleLogin,
  type AuthSession,
} from '../lib/auth';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

const REFRESH_BUFFER_MS = 5 * 60 * 1000; // 5 menit sebelum kedaluwarsa
const MIN_REFRESH_DELAY_MS = 10 * 1000;  // Batas bawah jeda timer (10 detik)

export interface UseAuthReturn {
  status: AuthStatus;
  accessToken: string | null;
  expiresAt: number | null;
  error: string | null;
  isAuthenticated: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  getValidAccessToken: () => Promise<string | null>;
}

export function useAuth(): UseAuthReturn {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sessionRef = useRef<AuthSession | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const clearScheduledRefresh = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const performSilentRefresh = useCallback(async (): Promise<AuthSession | null> => {
    const result = await refreshAccessToken();

    if (result.status === 'authenticated') {
      setSession(result.session);
      setStatus('authenticated');
      setError(null);
      return result.session;
    }

    if (result.status === 'unauthenticated') {
      setSession(null);
      setStatus('unauthenticated');
      return null;
    }

    // Error transien (offline / 502): jangan paksa logout jika sesi sebelumnya masih ada.
    setError('Koneksi terganggu saat memperbarui sesi. Akan dicoba ulang otomatis.');
    if (!sessionRef.current) {
      setStatus('unauthenticated');
    }
    return null;
  }, []);

  // 1. Boot sequence: proses callback OAuth terlebih dahulu, jika tidak ada lakukan silent refresh.
  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      try {
        const callbackSession = await handleOAuthCallback();
        if (!active) return;

        if (callbackSession) {
          setSession(callbackSession);
          setStatus('authenticated');
          setError(null);
          return;
        }
      } catch (err) {
        if (!active) return;
        setSession(null);
        setStatus('unauthenticated');
        setError(err instanceof Error ? err.message : 'Gagal memproses login Google.');
        return;
      }

      if (!active) return;
      await performSilentRefresh();
    };

    void bootstrap();

    return () => {
      active = false;
      clearScheduledRefresh();
    };
  }, [clearScheduledRefresh, performSilentRefresh]);

  // 2. Auto-refresh proaktif 5 menit sebelum access_token kedaluwarsa.
  useEffect(() => {
    clearScheduledRefresh();
    if (!session) return;

    const delay = Math.max(
      session.expiresAt - Date.now() - REFRESH_BUFFER_MS,
      MIN_REFRESH_DELAY_MS
    );

    timerRef.current = window.setTimeout(() => {
      void performSilentRefresh();
    }, delay);

    return clearScheduledRefresh;
  }, [session, clearScheduledRefresh, performSilentRefresh]);

  // 3. Refresh saat pengguna kembali membuka tab/PWA atau saat koneksi internet pulih.
  useEffect(() => {
    const checkAndRefresh = () => {
      const current = sessionRef.current;
      if (!current) return;
      if (Date.now() >= current.expiresAt - REFRESH_BUFFER_MS) {
        void performSilentRefresh();
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkAndRefresh();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', checkAndRefresh);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', checkAndRefresh);
    };
  }, [performSilentRefresh]);

  // 4. Helper untuk lapisan API Sheets/Drive: menjamin token tidak kedaluwarsa sebelum fetch.
  const getValidAccessToken = useCallback(async (): Promise<string | null> => {
    const current = sessionRef.current;
    if (current && Date.now() < current.expiresAt - 60_000) {
      return current.accessToken;
    }
    const refreshed = await performSilentRefresh();
    return refreshed?.accessToken ?? null;
  }, [performSilentRefresh]);

  const login = useCallback(async () => {
    setError(null);
    await startGoogleLogin();
  }, []);

  const logout = useCallback(async () => {
    clearScheduledRefresh();
    await logoutSession();
    setSession(null);
    setStatus('unauthenticated');
    setError(null);
  }, [clearScheduledRefresh]);

  return {
    status,
    accessToken: session?.accessToken ?? null,
    expiresAt: session?.expiresAt ?? null,
    error,
    isAuthenticated: status === 'authenticated' && Boolean(session?.accessToken),
    login,
    logout,
    getValidAccessToken,
  };
}