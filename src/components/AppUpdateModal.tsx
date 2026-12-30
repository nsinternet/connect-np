import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Download,
  RefreshCw,
  X,
  CheckCircle2,
  ArrowRight,
  Smartphone,
} from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { ConnectNepalLogo } from './BrandLogo';
import {
  APP_VERSION,
  AppVersionManifest,
  isNativeAndroidApp,
  isUpdateManifestNewer,
} from '../constants/appVersion';

const DISMISS_STORAGE_PREFIX = 'connect_nepal_update_dismissed_';
const CHECK_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

function getDismissedKey(tag: string): string {
  return `${DISMISS_STORAGE_PREFIX}${tag}`;
}

function isDismissedInSession(tag: string): boolean {
  try {
    return window.sessionStorage.getItem(getDismissedKey(tag)) === '1';
  } catch {
    return false;
  }
}

function markDismissedInSession(tag: string): void {
  try {
    window.sessionStorage.setItem(getDismissedKey(tag), '1');
  } catch {
    // Ignore storage restriction errors
  }
}

export const AppUpdateModal: React.FC = () => {
  const [remoteUpdate, setRemoteUpdate] = useState<AppVersionManifest | null>(null);
  const [dismissedTag, setDismissedTag] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        swRegRef.current = registration;
      }
    },
    onRegisterError(err) {
      console.warn('Service worker registration notice:', err);
    },
  });

  useEffect(() => {
    let active = true;

    const checkRemoteVersion = async () => {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('json')) return;
        const data = (await res.json()) as AppVersionManifest;
        if (!active) return;
        if (isUpdateManifestNewer(data)) {
          setRemoteUpdate(data);
        } else {
          setRemoteUpdate(null);
        }
      } catch {
        // Offline or network error — silently ignore
      }
    };

    const runChecks = () => {
      checkRemoteVersion();
      swRegRef.current?.update().catch(() => {});
    };

    runChecks();

    const intervalId = window.setInterval(runChecks, CHECK_INTERVAL_MS);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        runChecks();
      }
    };
    const handleManualCheck = () => {
      setDismissedTag(null);
      runChecks();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('connectnepal:check-update', handleManualCheck);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('connectnepal:check-update', handleManualCheck);
    };
  }, []);

  const isNativeAndroid = isNativeAndroidApp();
  const hasUpdate = needRefresh || Boolean(remoteUpdate);
  const updateTag = remoteUpdate?.version
    ? `v${remoteUpdate.version}-${remoteUpdate.versionCode ?? ''}`
    : needRefresh
    ? 'sw-refresh'
    : '';
  const isForceUpdate = Boolean(remoteUpdate?.forceUpdate);

  const isHidden =
    !hasUpdate ||
    (!isForceUpdate &&
      updateTag.length > 0 &&
      (dismissedTag === updateTag || isDismissedInSession(updateTag)));

  if (isHidden) {
    return null;
  }

  const targetVersion = remoteUpdate?.version || APP_VERSION;
  const releaseNotes =
    remoteUpdate?.releaseNotes && remoteUpdate.releaseNotes.length > 0
      ? remoteUpdate.releaseNotes
      : [
          'Bug fixes and performance improvements',
          'Latest Connect Nepal 2.0 features and security updates',
        ];
  const showApkDownload = Boolean(remoteUpdate?.apkUrl) && isNativeAndroid;

  const handleDismiss = () => {
    if (isForceUpdate) return;
    if (updateTag) {
      markDismissedInSession(updateTag);
      setDismissedTag(updateTag);
    }
    if (needRefresh) {
      setNeedRefresh(false);
    }
  };

  const handleUpdateNow = async () => {
    setUpdating(true);
    try {
      if (showApkDownload && remoteUpdate?.apkUrl) {
        const anchor = document.createElement('a');
        anchor.href = remoteUpdate.apkUrl;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setUpdating(false);
        return;
      }

      if (needRefresh) {
        await updateServiceWorker(true);
        return;
      }

      // Clear stale browser caches so the latest web bundle loads cleanly
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      window.location.reload();
    } catch {
      window.location.reload();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#090D16]/75 backdrop-blur-md animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-update-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#111624] rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
        {/* Brand Accent Banner */}
        <div className="relative bg-gradient-to-br from-[#003893] via-indigo-700 to-[#DC143C] px-6 pt-6 pb-5 text-white">
          {!isForceUpdate && (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Close update popup"
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4 text-white" />
            </button>
          )}

          <div className="flex items-center gap-3.5">
            <div className="w-13 h-13 rounded-2xl bg-white/95 p-1 shadow-lg shrink-0 flex items-center justify-center">
              <ConnectNepalLogo size="md" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-100 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>{isForceUpdate ? 'Required Update' : 'New Update Available'}</span>
              </p>
              <h2 id="app-update-title" className="text-lg font-extrabold tracking-tight mt-0.5 truncate">
                {remoteUpdate?.title || 'Update CONNECT NEPAL'}
              </h2>
            </div>
          </div>

          {/* Version comparison strip */}
          <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/20 backdrop-blur-sm text-xs font-mono font-semibold">
            <span className="text-white/80">v{APP_VERSION}</span>
            <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
            <span className="text-white font-bold">
              {remoteUpdate?.version ? `v${targetVersion}` : 'Latest Version'}
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5 flex items-center gap-1.5">
              {showApkDownload ? (
                <Smartphone className="w-3.5 h-3.5 text-[#003893] dark:text-blue-400" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-[#003893] dark:text-blue-400" />
              )}
              <span>What&apos;s New</span>
            </h3>
            <ul className="space-y-2 rounded-2xl bg-slate-50 dark:bg-[#171E30] border border-slate-200/70 dark:border-slate-800 p-4">
              {releaseNotes.map((note, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>

          {isForceUpdate && (
            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium text-center">
              Please update to continue using CONNECT NEPAL smoothly.
            </p>
          )}

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            {!isForceUpdate && (
              <button
                type="button"
                onClick={handleDismiss}
                disabled={updating}
                className="sm:flex-1 min-h-[46px] px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#182034] hover:bg-slate-50 dark:hover:bg-[#1F2942] text-slate-700 dark:text-slate-200 font-bold text-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                Later
              </button>
            )}
            <button
              type="button"
              onClick={handleUpdateNow}
              disabled={updating}
              className="sm:flex-[1.5] min-h-[46px] px-5 py-3 rounded-2xl bg-gradient-to-r from-[#003893] via-indigo-700 to-[#DC143C] hover:opacity-95 active:scale-[0.99] text-white font-bold text-sm shadow-lg shadow-indigo-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-70"
            >
              {updating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : showApkDownload ? (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download APK Update</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>Update Now</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
