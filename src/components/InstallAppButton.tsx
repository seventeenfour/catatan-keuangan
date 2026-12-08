import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mqStandalone = window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return mqStandalone || iosStandalone;
}

function isIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isWebKit = /WebKit/.test(ua);
  const isOtherIosBrowser = /CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isWebKit && !isOtherIosBrowser;
}

// Store level modul agar event beforeinstallprompt tetap tertangkap saat App.tsx masih di fase loading
let capturedPrompt: BeforeInstallPromptEvent | null = null;
let appInstalled = isRunningStandalone();
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    capturedPrompt = event as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    appInstalled = true;
    capturedPrompt = null;
    notifyListeners();
  });
}

export function InstallAppButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => capturedPrompt
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => appInstalled);
  const [showIosGuide, setShowIosGuide] = useState(false);

  const iosSafari = isIosSafari();

  useEffect(() => {
    const syncState = () => {
      setDeferredPrompt(capturedPrompt);
      setIsInstalled(appInstalled);
    };

    syncState();
    listeners.add(syncState);
    return () => {
      listeners.delete(syncState);
    };
  }, []);

  if (isInstalled) {
    return null;
  }

  if (!deferredPrompt && !iosSafari) {
    return null;
  }

  const handleInstallClick = async () => {
    if (iosSafari) {
      setShowIosGuide(true);
      return;
    }

    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      appInstalled = true;
      setIsInstalled(true);
    }
    capturedPrompt = null;
    setDeferredPrompt(null);
    notifyListeners();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Instal Aplikasi</span>
      </button>

      {showIosGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Instal di iPhone / iPad
              </h3>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <span className="font-bold text-emerald-600">1.</span>
                <span>
                  Ketuk tombol <strong>Bagikan (Share)</strong>{' '}
                  <Share className="inline h-3.5 w-3.5 align-text-bottom" /> pada bilah bawah Safari.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold text-emerald-600">2.</span>
                <span>
                  Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold text-emerald-600">3.</span>
                <span>
                  Ketuk <strong>Tambah (Add)</strong> di pojok kanan atas.
                </span>
              </li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}