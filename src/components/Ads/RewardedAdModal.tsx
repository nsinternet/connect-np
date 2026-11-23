import React, { useEffect, useState } from 'react';
import {
  X,
  Coins,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  Megaphone,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AdCampaign } from '../../types';
import { claimAdWatchReward, resolveAdImage } from '../../services/adService';

interface RewardedAdModalProps {
  ad: AdCampaign;
  alreadyEarnedToday?: boolean;
  dailyLimitReached?: boolean;
  onClose: () => void;
  onOpenWallet?: () => void;
}

const WATCH_DURATION_SECONDS = 8;

export const RewardedAdModal: React.FC<RewardedAdModalProps> = ({
  ad,
  alreadyEarnedToday = false,
  dailyLimitReached = false,
  onClose,
  onOpenWallet,
}) => {
  const { userProfile } = useAuth();
  const [secondsLeft, setSecondsLeft] = useState(WATCH_DURATION_SECONDS);
  const [claiming, setClaiming] = useState(false);
  const [receiptTxnId, setReceiptTxnId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const rewardNPR = Math.min(50, Math.max(5, Math.round(ad.rewardPerViewNPR || 10)));
  const isBlocked = alreadyEarnedToday || dailyLimitReached;

  useEffect(() => {
    if (isBlocked || receiptTxnId) return;
    if (secondsLeft <= 0) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [secondsLeft, isBlocked, receiptTxnId]);

  const progressPct = Math.round(
    ((WATCH_DURATION_SECONDS - secondsLeft) / WATCH_DURATION_SECONDS) * 100
  );

  const handleClaim = async () => {
    if (!userProfile || claiming || secondsLeft > 0 || isBlocked) return;
    setClaiming(true);
    setErrorMsg(null);
    try {
      const txn = await claimAdWatchReward({ user: userProfile, ad });
      setReceiptTxnId(txn.transactionId);
    } catch (err) {
      console.error('Failed to claim ad reward:', err);
      setErrorMsg('Could not credit reward right now. Please try again.');
    } finally {
      setClaiming(false);
    }
  };

  const imgSrc = resolveAdImage(ad);

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-6">
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#003893] dark:text-blue-400">
              Sponsored Spotlight · Watch &amp; Earn NPR
            </p>
            <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white truncate">
              {ad.advertiserName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ad"
            className="min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Ad Visual */}
        <div className="relative aspect-[16/9] bg-gradient-to-br from-[#003893] via-slate-900 to-[#DC143C]">
          {!imgFailed ? (
            <img
              src={imgSrc}
              alt={ad.headline}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-white p-6">
              <Megaphone className="w-9 h-9 mb-2 opacity-80" />
              <p className="font-bold">{ad.advertiserName}</p>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
          <div className="absolute bottom-4 left-5 right-5 text-white">
            <h2 className="text-lg sm:text-xl font-extrabold leading-snug tracking-tight">
              {ad.headline}
            </h2>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {ad.description}
          </p>

          {/* Countdown & Reward Box */}
          {receiptTxnId ? (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-extrabold text-sm">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span className="tabular-nums">+रू {rewardNPR} Added to Your Wallet!</span>
              </div>
              <p className="text-xs text-emerald-800/80 dark:text-emerald-200/80">
                Receipt ID: <span className="font-mono font-bold">{receiptTxnId}</span>. Your NPR balance has been updated and is eligible for eSewa, Khalti, or Bank payout once you reach रू 100.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onOpenWallet && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenWallet();
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <span>View Earnings Wallet</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  Done
                </button>
              </div>
            </div>
          ) : isBlocked ? (
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-[#171E30] border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-2">
              <p className="font-bold text-slate-900 dark:text-white">
                {alreadyEarnedToday
                  ? 'You already earned the reward for this ad today.'
                  : 'You reached today’s rewarded ad limit.'}
              </p>
              <p>
                Come back tomorrow or explore other active partner spotlights in the Monetization Studio to earn more NPR.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <Clock className="w-4 h-4 text-[#003893] dark:text-blue-400" />
                  {secondsLeft > 0 ? (
                    <span className="tabular-nums">
                      Reward unlocks in {secondsLeft}s
                    </span>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      Reward ready to claim
                    </span>
                  )}
                </span>
                <span className="font-mono font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  +रू {rewardNPR} NPR
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#003893] to-amber-500 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="button"
                disabled={secondsLeft > 0 || claiming}
                onClick={handleClaim}
                className={`w-full min-h-[46px] px-5 py-3 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
                  secondsLeft > 0
                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                    : 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-md cursor-pointer'
                }`}
              >
                {claiming ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Crediting रू {rewardNPR}...</span>
                  </>
                ) : secondsLeft > 0 ? (
                  <span className="tabular-nums">
                    Watching Spotlight ({secondsLeft}s)...
                  </span>
                ) : (
                  <>
                    <Coins className="w-4 h-4" />
                    <span className="tabular-nums">Claim रू {rewardNPR} to Wallet</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
