import React, { useEffect, useState } from 'react';
import { PlayCircle, CheckCircle2, Megaphone } from 'lucide-react';
import { AdCampaign } from '../../types';
import { recordAdImpression, resolveAdImage } from '../../services/adService';

interface SponsoredBannerAdProps {
  ad: AdCampaign;
  alreadyEarnedToday?: boolean;
  onWatchRewardedAd?: (ad: AdCampaign) => void;
}

export const SponsoredBannerAd: React.FC<SponsoredBannerAdProps> = ({
  ad,
  alreadyEarnedToday = false,
  onWatchRewardedAd,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    recordAdImpression(ad);
  }, [ad.id]);

  const imgSrc = resolveAdImage(ad);

  return (
    <div className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-sm">
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="w-20 h-14 sm:w-24 sm:h-16 rounded-xl overflow-hidden bg-gradient-to-br from-[#003893] to-[#DC143C] shrink-0 flex items-center justify-center">
          {!imgFailed ? (
            <img
              src={imgSrc}
              alt={ad.headline}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <Megaphone className="w-5 h-5 text-white/90" />
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-[#003893] dark:text-blue-400">Sponsored</span>
            <span aria-hidden="true">&middot;</span>
            <span className="truncate">{ad.advertiserName}</span>
          </div>
          <h4 className="font-bold text-sm text-slate-900 dark:text-white leading-snug line-clamp-1 mt-0.5">
            {ad.headline}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
            {ad.description}
          </p>
        </div>
      </div>

      {onWatchRewardedAd && ad.rewardPerViewNPR > 0 && (
        <div className="shrink-0">
          {alreadyEarnedToday ? (
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 px-2 py-1 whitespace-nowrap">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Earned +रू {ad.rewardPerViewNPR}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onWatchRewardedAd(ad)}
              className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <PlayCircle className="w-4 h-4 shrink-0" />
              <span className="tabular-nums">Watch &amp; Earn +रू {ad.rewardPerViewNPR}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
