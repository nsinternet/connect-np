import React, { useState } from 'react';
import {
  X,
  Download,
  Smartphone,
  Share2,
  CheckCircle2,
  Sparkles,
  Copy,
  Check,
  MoreVertical,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ConnectNepalLogo } from './BrandLogo';

interface InstallPromptModalProps {
  onClose: () => void;
}

export const InstallPromptModal: React.FC<InstallPromptModalProps> = ({ onClose }) => {
  const { isInstallable, isInstalled, isAndroid, isIOS, promptInstall } = usePWAInstall();
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [installing, setInstalling] = useState(false);

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleInstallClick = async () => {
    setInstalling(true);
    try {
      const installed = await promptInstall();
      if (installed) {
        onClose();
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-950/80 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-md bg-white dark:bg-gray-900 rounded-3xl p-6 sm:p-7 shadow-2xl border border-gray-100 dark:border-gray-800 relative transition-colors my-6">
        <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2.5">
            <ConnectNepalLogo size="sm" />
            <div>
              <h3 className="font-black text-base text-gray-900 dark:text-white">
                Android &amp; Mobile App
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Install CONNECT NEPAL on your phone
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install dialog"
            className="w-9 h-9 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-5 text-center space-y-4">
          <div className="w-20 h-20 rounded-3xl overflow-hidden mx-auto shadow-xl ring-4 ring-indigo-500/20 bg-gray-950 flex items-center justify-center">
            <ConnectNepalLogo size="xl" className="!w-20 !h-20" />
          </div>

          <div>
            <h4 className="font-black text-lg text-gray-900 dark:text-white">
              CONNECT NEPAL for Android
            </h4>
            <p className="text-xs text-gray-500 dark:text-gray-400 max-w-xs mx-auto mt-1 leading-relaxed">
              Install directly onto your Android home screen as a full-screen standalone app with HD calls, real-time chat, and offline support.
            </p>
          </div>

          {/* Key Advantages */}
          <div className="grid grid-cols-3 gap-2 text-left pt-1">
            <div className="p-3 bg-gray-50 dark:bg-gray-800/70 rounded-2xl border border-gray-100 dark:border-gray-700/80">
              <Sparkles className="w-4 h-4 text-indigo-500 mb-1" />
              <p className="text-[11px] font-bold text-gray-900 dark:text-white">No APK Needed</p>
              <p className="text-[10px] text-gray-500 dark:text-gray-400">Safe Chrome install</p>
            </div>
            <div className="p-3 bg-gray-50 dark:bg-gray-800/70 rounded-2xl border border-gray-100 dark:border-gray-700/80">
              <Smartphone className="w-4 h-4 text-emerald-500 mb-1" />
              <p className="text-[11px] font-bold text-gray-900 dark:text-white">Full Screen</p>
              <p className="text-[10px] text-gray-500 dark:text-gray-400">Android App Icon</p>
            </div>
            <div className="p-3 bg-gray-50 dark:bg-gray-800/70 rounded-2xl border border-gray-100 dark:border-gray-700/80">
              <CheckCircle2 className="w-4 h-4 text-purple-500 mb-1" />
              <p className="text-[11px] font-bold text-gray-900 dark:text-white">Auto Updates</p>
              <p className="text-[10px] text-gray-500 dark:text-gray-400">Tiny storage size</p>
            </div>
          </div>

          {/* Installation actions based on device/browser */}
          {isInstalled ? (
            <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl text-xs text-emerald-700 dark:text-emerald-300 font-bold flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>CONNECT NEPAL is already installed on this device!</span>
            </div>
          ) : isInstallable ? (
            <button
              type="button"
              disabled={installing}
              onClick={handleInstallClick}
              className="w-full min-h-[48px] py-3.5 px-4 bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 text-white font-bold text-sm rounded-2xl shadow-lg shadow-emerald-500/25 hover:opacity-95 active:scale-[0.99] flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{installing ? 'Installing...' : 'Install CONNECT NEPAL App Now'}</span>
            </button>
          ) : isIOS ? (
            <div className="p-4 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-2xl text-left space-y-2">
              <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                How to install on iPhone / iPad (Safari):
              </p>
              <ol className="text-xs text-gray-600 dark:text-gray-300 space-y-1.5 list-decimal list-inside">
                <li>
                  Tap the <Share2 className="w-3.5 h-3.5 inline mx-1 text-indigo-500" />{' '}
                  <strong>Share</strong> button in Safari.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> in the top-right corner.
                </li>
              </ol>
            </div>
          ) : (
            <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl text-left space-y-2.5 text-xs text-gray-700 dark:text-gray-300">
              <p className="font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {isAndroid
                    ? 'Install on Android Chrome (3 quick steps):'
                    : 'How to install on your Android phone:'}
                </span>
              </p>
              <ol className="space-y-1.5 list-decimal list-inside leading-relaxed">
                {!isAndroid && (
                  <li>
                    Open this app link in <strong>Google Chrome</strong> on your Android phone.
                  </li>
                )}
                <li>
                  Tap the Chrome menu{' '}
                  <MoreVertical className="w-3.5 h-3.5 inline text-gray-600 dark:text-gray-300" />{' '}
                  in the top-right corner.
                </li>
                <li>
                  Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>) and confirm <strong>Install</strong>.
                </li>
              </ol>

              {appUrl && (
                <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-800/60 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-gray-600 dark:text-gray-400 truncate">
                    {appUrl}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="shrink-0 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
