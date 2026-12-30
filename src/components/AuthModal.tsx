import React, { useState } from 'react';
import { AlertCircle, Loader2, CalendarDays, Coins, Video, Copy, Check, ExternalLink } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ConnectNepalLogo, NepalFlagIcon } from './BrandLogo';
import connectNepal2Hero from '../assets/images/connect_nepal_2_hero_1795145566319.jpg';
import { resolvedFirebaseConfig } from '../firebase/config';

export const AuthModal: React.FC = () => {
  const { signInWithGoogle, authError, clearAuthError } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [copiedAppLink, setCopiedAppLink] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);

  const authSettingsUrl = `https://console.firebase.google.com/project/${resolvedFirebaseConfig.projectId}/authentication/settings`;
  const activeError = error || authError?.message || null;
  const activeErrorCode = errorCode || authError?.code || null;
  const isStorageOrStateError =
    activeErrorCode === 'auth/missing-initial-state' ||
    activeErrorCode === 'auth/web-storage-unsupported' ||
    activeErrorCode === 'auth/operation-not-supported-in-this-environment';

  const handleCopyDomain = async () => {
    if (!unauthorizedDomain) return;
    try {
      await navigator.clipboard.writeText(unauthorizedDomain);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // Clipboard may be restricted in some browsers
    }
  };

  const handleCopyAppLink = async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedAppLink(true);
      setTimeout(() => setCopiedAppLink(false), 2000);
    } catch {
      // Clipboard may be restricted in some browsers
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setErrorCode(null);
    setUnauthorizedDomain(null);
    clearAuthError();
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      const code = err?.code as string | undefined;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      console.warn('Google sign-in notice:', err);
      setErrorCode(code || null);
      if (code === 'auth/unauthorized-domain') {
        const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedDomain(currentHost || 'this domain');
        setError(
          `The domain "${currentHost || 'this domain'}" is not yet authorized for Google Sign-In in Firebase.`
        );
      } else if (code === 'auth/missing-initial-state') {
        setError(
          'Browser storage was cleared or isolated during sign-in (common in mobile tabs, private mode, or in-app browsers). Please allow cookies, close old login tabs, and tap "Continue with Google" again.'
        );
      } else if (code === 'auth/popup-blocked') {
        setError('Sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
      } else if (code === 'auth/web-storage-unsupported' || code === 'auth/operation-not-supported-in-this-environment') {
        setError(
          'This browser does not allow required storage for Google Sign-In. Please enable cookies or open Connect Nepal in Chrome or Safari.'
        );
      } else if (code === 'auth/network-request-failed') {
        setError('Network error. Please check your internet connection and try again.');
      } else {
        setError(err?.message || 'Google sign-in failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#090D16] overflow-y-auto">
      {!bgFailed && (
        <img
          src={connectNepal2Hero}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="fixed inset-0 w-full h-full object-cover opacity-35"
        />
      )}
      <div className="fixed inset-0 bg-gradient-to-b from-[#090D16]/75 via-[#090D16]/85 to-[#090D16]" />

      <div className="w-full max-w-md bg-white/95 dark:bg-[#111624]/95 backdrop-blur-xl rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800/90 p-7 sm:p-9 relative my-8 transition-colors z-10">
        {/* Brand header with combined CONNECT NEPAL 2.0 + Nepal Flag logo */}
        <div className="text-center mb-7">
          <ConnectNepalLogo size="xl" className="mx-auto mb-4" />
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#003893] dark:text-blue-400 mb-1.5">
            Version 2.0 Launch
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            CONNECT{' '}
            <span className="bg-gradient-to-r from-[#003893] via-blue-700 to-[#DC143C] dark:from-blue-400 dark:to-rose-400 bg-clip-text text-transparent">
              NEPAL
            </span>{' '}
            <span className="font-mono text-xl sm:text-2xl text-[#DC143C] dark:text-rose-400">
              2.0
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-xs mx-auto leading-relaxed">
            Nepal&apos;s social super-app with Nepali Patro, Creator Monetization in NPR, and HD Calls.
          </p>
        </div>

        {/* 2.0 Highlights Row */}
        <div className="grid grid-cols-3 gap-2 mb-6 text-center">
          <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-[#171E30] border border-slate-200/70 dark:border-slate-800">
            <CalendarDays className="w-4 h-4 text-[#DC143C] dark:text-rose-400 mx-auto mb-1" />
            <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200">Nepali Patro</p>
          </div>
          <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-[#171E30] border border-slate-200/70 dark:border-slate-800">
            <Coins className="w-4 h-4 text-amber-500 mx-auto mb-1" />
            <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200">Earn NPR</p>
          </div>
          <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-[#171E30] border border-slate-200/70 dark:border-slate-800">
            <Video className="w-4 h-4 text-[#003893] dark:text-blue-400 mx-auto mb-1" />
            <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200">HD Calls</p>
          </div>
        </div>

        {/* Error feedback */}
        {activeError && (
          <div className="mb-5 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs space-y-2.5">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
              <span className="leading-relaxed">{activeError}</span>
            </div>
            {isStorageOrStateError && (
              <div className="pl-6 flex flex-wrap items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={handleCopyAppLink}
                  className="px-2.5 py-1.5 rounded-lg bg-white/90 dark:bg-slate-900/80 border border-rose-200 dark:border-rose-800 text-slate-900 dark:text-slate-100 font-semibold flex items-center gap-1 cursor-pointer hover:bg-white dark:hover:bg-slate-900 transition-colors"
                >
                  {copiedAppLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedAppLink ? 'Link Copied' : 'Copy Link for Chrome'}</span>
                </button>
              </div>
            )}
            {unauthorizedDomain && (
              <div className="pl-6 space-y-2 text-[11px] text-rose-800 dark:text-rose-200">
                <p className="leading-relaxed">
                  Add this domain in Firebase Console → <strong>Authentication → Settings → Authorized domains</strong>:
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-rose-200 dark:border-rose-800 font-mono text-[11px] text-slate-900 dark:text-slate-100 truncate">
                    {unauthorizedDomain}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyDomain}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                  >
                    {copiedDomain ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedDomain ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <a
                  href={authSettingsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold text-[#003893] dark:text-blue-400 hover:underline pt-0.5"
                >
                  <span>Open Firebase Authorized Domains</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        )}

        {/* Google One-Click Sign-In Button */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full min-h-[48px] py-3.5 px-5 bg-white dark:bg-[#182034] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#1F2942] active:scale-[0.99] text-slate-900 dark:text-white font-bold text-sm rounded-2xl shadow-md flex items-center justify-center gap-3 transition-all disabled:opacity-60 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin text-[#003893] dark:text-blue-400" />
              <span>Signing in with Google...</span>
            </>
          ) : (
            <>
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>Continue with Google</span>
            </>
          )}
        </button>

        {/* Developer Attribution Footer */}
        <div className="mt-7 pt-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <NepalFlagIcon className="w-4 h-4" />
          <span>Developed by Nepali Developer</span>
        </div>
      </div>
    </div>
  );
};
