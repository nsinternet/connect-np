import React, { useEffect, useState } from 'react';
import { Megaphone, PlayCircle, ArrowUpRight, CheckCircle2, Coins } from 'lucide-react';
import { AdCampaign } from '../../types';
import { recordAdClick, recordAdImpression, resolveAdImage } from '../../services/adService';

interface SponsoredAdCardProps {
  ad: AdCampaign;
  alreadyEarnedToday?: boolean;
  onWatchRewardedAd?: (ad: AdCampaign) => void;
  onOpenAdsStudio?: () => void;
}

export const SponsoredAdCard: React.FC<SponsoredAdCardProps> = ({
  ad,
  alreadyEarnedToday = false,
  onWatchRewardedAd,
  onOpenAdsStudio,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [clickedNotice, setClickedNotice] = useState(false);

  useEffect(() => {
    recordAdImpression(ad);
  }, [ad.id]);

  const handlePrimaryClick = () => {
    recordAdClick(ad);
    if (ad.rewardPerViewNPR > 0 && onWatchRewardedAd && !alreadyEarnedToday) {
      onWatchRewardedAd(ad);
      return;
    }
    setClickedNotice(true);
    window.setTimeout(() => setClickedNotice(false), 2600);
  };

  const imgSrc = resolveAdImage(ad);

  return (
    <article className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-3xl overflow-hidden shadow-sm">
      {/* Clean Unboxed Sponsored Header */}
      <div className="px-4 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-[#182034] border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center text-[#003893] dark:text-blue-400 shrink-0">
            <Megaphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate">
              {ad.advertiserName}
            </h4>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-[#003893] dark:text-blue-400">Sponsored</span>
              <span aria-hidden="true">&middot;</span>
              <span>CONNECT NEPAL Ads</span>
            </div>
          </div>
        </div>

        {onOpenAdsStudio && (
          <button
            type="button"
            onClick={onOpenAdsStudio}
            className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-[#003893] dark:hover:text-blue-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Advertise
          </button>
        )}
      </div>

      {/* Commercial Visual Banner */}
      <div className="relative aspect-[16/9] bg-gradient-to-br from-[#003893] via-slate-900 to-[#DC143C] overflow-hidden">
        {!imgFailed ? (
          <img
            src={imgSrc}
            alt={ad.headline}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white">
            <Megaphone className="w-8 h-8 mb-2 opacity-80" />
            <p className="font-bold text-sm">{ad.advertiserName}</p>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent pointer-events-none" />
        <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-3 text-white">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-extrabold leading-snug tracking-tight">
              {ad.headline}
            </h3>
          </div>
        </div>
      </div>

      {/* Body & Action Bar */}
      <div className="p-4 space-y-3.5">
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {ad.description}
        </p>

        {clickedNotice && (
          <div className="px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/80 text-xs font-medium text-[#003893] dark:text-blue-300">
            Partner spotlight recorded ({ad.advertiserName}).
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          {ad.rewardPerViewNPR > 0 && onWatchRewardedAd ? (
            alreadyEarnedToday ? (
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Earned +रू {ad.rewardPerViewNPR} today</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onWatchRewardedAd(ad)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                <PlayCircle className="w-4 h-4 shrink-0" />
                <span className="tabular-nums">Watch &amp; Earn +रू {ad.rewardPerViewNPR}</span>
              </button>
            )
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Coins className="w-3.5 h-3.5 text-amber-500" />
              <span>Supports CONNECT NEPAL Creators</span>
            </span>
          )}

          <button
            type="button"
            onClick={handlePrimaryClick}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>{ad.ctaLabel}</span>
            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </article>
  );
};
