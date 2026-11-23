import React, { useEffect, useMemo, useState } from 'react';
import {
  PlusCircle,
  Image as ImageIcon,
  Sparkles,
  TrendingUp,
  CalendarDays,
  Coins,
  Compass,
  ArrowUpRight,
  Newspaper,
  MapPin,
  BookOpen,
  Radio,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { subscribeToPosts } from '../../services/postService';
import { AdCampaign, Post, Story } from '../../types';
import { StoriesBar } from '../Stories/StoriesBar';
import { PostCard } from './PostCard';
import { SponsoredAdCard } from '../Ads/SponsoredAdCard';
import { GoogleAdSenseUnit } from '../Ads/GoogleAdSenseUnit';
import { NepalNewsView } from '../News/NepalNewsView';
import { ELibraryView } from '../Library/ELibraryView';
import { RadioView } from '../Radio/RadioView';
import {
  adToBs,
  getLunarPanchanga,
  NEPALI_MONTHS,
  NEPALI_WEEKDAYS,
  toNepaliDigits,
} from '../../data/nepaliCalendar';
import connectNepal2Hero from '../../assets/images/connect_nepal_2_hero_1795145566319.jpg';

interface FeedViewProps {
  onOpenCreatePost: () => void;
  onOpenCreateStory: () => void;
  onSelectStory: (stories: Story[], index: number) => void;
  onOpenReportModal?: (targetId: string, type: 'post') => void;
  onOpenUserProfile?: (userId: string) => void;
  onNavigateTab?: (tab: string) => void;
  onTipCreator?: (creatorId: string, creatorName: string, postId?: string) => void;
  activeAds?: AdCampaign[];
  claimedAdIdsToday?: Set<string>;
  onWatchRewardedAd?: (ad: AdCampaign) => void;
}

export const FeedView: React.FC<FeedViewProps> = ({
  onOpenCreatePost,
  onOpenCreateStory,
  onSelectStory,
  onOpenReportModal,
  onOpenUserProfile,
  onNavigateTab,
  onTipCreator,
  activeAds = [],
  claimedAdIdsToday,
  onWatchRewardedAd,
}) => {
  const { userProfile } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [mainViewTab, setMainViewTab] = useState<'community' | 'news' | 'library' | 'radio'>('community');
  const [feedTab, setFeedTab] = useState<'for_you' | 'following'>('for_you');
  const [heroImgError, setHeroImgError] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToPosts((data) => {
      setPosts(data);
    });
    return () => unsubscribe();
  }, []);

  const todaySummary = useMemo(() => {
    const now = new Date();
    const bs = adToBs(now);
    const monthMeta = NEPALI_MONTHS[bs.month - 1];
    const weekdayMeta = NEPALI_WEEKDAYS[bs.weekday];
    const panchanga = getLunarPanchanga(now);
    return {
      bs,
      monthEn: monthMeta?.nameEn || '',
      monthNp: monthMeta?.nameNp || '',
      weekdayNp: weekdayMeta?.fullNp || '',
      weekdayEn: weekdayMeta?.shortEn || '',
      panchanga,
      adFormatted: now.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    };
  }, []);

  // Surface active boosted posts gracefully while preserving chronological feed order
  const orderedPosts = useMemo(() => {
    const now = Date.now();
    const activeBoosted: Post[] = [];
    const regular: Post[] = [];
    posts.forEach((p) => {
      const boosted = Boolean(
        p.isBoosted && (!p.boostedUntil || new Date(p.boostedUntil).getTime() > now)
      );
      if (boosted) activeBoosted.push(p);
      else regular.push(p);
    });
    return [...activeBoosted, ...regular];
  }, [posts]);

  const newsBannerAd =
    activeAds.find((a) => a.placement === 'banner') || activeAds[0];

  return (
    <div className="max-w-2xl mx-auto py-4 px-2 sm:px-4 space-y-5">
      {/* Main View Mode Tabs: Feed | News | E-Library | Radio */}
      <div
        role="tablist"
        aria-label="Main view tabs"
        className="grid grid-cols-4 gap-1 p-1.5 rounded-2xl bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 shadow-sm"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mainViewTab === 'community'}
          onClick={() => setMainViewTab('community')}
          className={`min-h-[42px] px-2 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
            mainViewTab === 'community'
              ? 'bg-gradient-to-r from-[#003893] to-[#1e4fa8] text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>Feed</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mainViewTab === 'news'}
          onClick={() => setMainViewTab('news')}
          className={`min-h-[42px] px-2 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
            mainViewTab === 'news'
              ? 'bg-gradient-to-r from-[#DC143C] to-[#b51031] text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <Newspaper className="w-3.5 h-3.5 shrink-0" />
          <span>News</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mainViewTab === 'library'}
          onClick={() => setMainViewTab('library')}
          className={`min-h-[42px] px-2 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
            mainViewTab === 'library'
              ? 'bg-gradient-to-r from-[#003893] to-[#DC143C] text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>E-Library</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mainViewTab === 'radio'}
          onClick={() => setMainViewTab('radio')}
          className={`min-h-[42px] px-2 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
            mainViewTab === 'radio'
              ? 'bg-gradient-to-r from-[#DC143C] to-[#003893] text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <Radio className="w-3.5 h-3.5 shrink-0" />
          <span>Radio</span>
        </button>
      </div>

      {mainViewTab === 'news' ? (
        <NepalNewsView
          embedded
          bannerAd={newsBannerAd}
          alreadyEarnedToday={Boolean(
            newsBannerAd && claimedAdIdsToday?.has(newsBannerAd.id)
          )}
          onWatchRewardedAd={onWatchRewardedAd}
        />
      ) : mainViewTab === 'library' ? (
        <ELibraryView
          embedded
          bannerAd={newsBannerAd}
          alreadyEarnedToday={Boolean(
            newsBannerAd && claimedAdIdsToday?.has(newsBannerAd.id)
          )}
          onWatchRewardedAd={onWatchRewardedAd}
        />
      ) : mainViewTab === 'radio' ? (
        <RadioView
          embedded
          bannerAd={newsBannerAd}
          alreadyEarnedToday={Boolean(
            newsBannerAd && claimedAdIdsToday?.has(newsBannerAd.id)
          )}
          onWatchRewardedAd={onWatchRewardedAd}
        />
      ) : (
        <>
          {/* CONNECT NEPAL 2.0 Launch Showcase Hero */}
          <section className="relative rounded-3xl overflow-hidden border border-slate-200/80 dark:border-slate-800 shadow-lg bg-gradient-to-br from-[#003893] via-[#131d47] to-[#8f1131] text-white">
            {!heroImgError && (
              <img
                src={connectNepal2Hero}
                alt="Himalayan peaks overlooking Kathmandu Valley at twilight"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgError(true)}
                className="absolute inset-0 w-full h-full object-cover opacity-55"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#090D16]/95 via-[#090D16]/65 to-[#090D16]/25" />

            <div className="relative z-10 p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1.5 max-w-md">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                    Version 2.0 Launch · Made for Nepal
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight text-white">
                    CONNECT NEPAL <span className="text-rose-400">2.0</span>
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed">
                    Follow live Nepal news, explore the complete Nepali Patro, earn NPR directly from fans, and connect in HD.
                  </p>
                </div>

                {/* Live Today in Nepal Patro Widget */}
                <button
                  type="button"
                  onClick={() => onNavigateTab?.('calendar')}
                  className="shrink-0 text-left bg-white/12 hover:bg-white/18 backdrop-blur-md border border-white/20 rounded-2xl px-4 py-3 transition-all cursor-pointer group min-w-[175px]"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                    <span>आजको मिति · Patro</span>
                    <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </div>
                  <p className="text-base sm:text-lg font-extrabold text-white mt-1 leading-snug">
                    {todaySummary.monthNp} {toNepaliDigits(todaySummary.bs.day)},{' '}
                    {toNepaliDigits(todaySummary.bs.year)}
                  </p>
                  <p className="text-[11px] text-slate-200/90 font-medium mt-0.5">
                    {todaySummary.weekdayNp} · {todaySummary.panchanga.tithiNp}
                  </p>
                  <p className="text-[10px] text-slate-300/80 mt-0.5 tabular-nums">
                    {todaySummary.adFormatted}
                  </p>
                </button>
              </div>

              {/* Quick-Launch Feature Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigateTab?.('location')}
                  className="min-h-[44px] px-3 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/15 flex items-center justify-center sm:justify-start gap-2 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <MapPin className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span className="truncate">Live Map</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab?.('calendar')}
                  className="min-h-[44px] px-3 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/15 flex items-center justify-center sm:justify-start gap-2 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <CalendarDays className="w-4 h-4 text-amber-200 shrink-0" />
                  <span className="truncate">Nepali Patro</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab?.('monetization')}
                  className="min-h-[44px] px-3 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/15 flex items-center justify-center sm:justify-start gap-2 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Coins className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="truncate">Earn NPR</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab?.('explore')}
                  className="min-h-[44px] px-3 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/15 flex items-center justify-center sm:justify-start gap-2 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Compass className="w-4 h-4 text-sky-300 shrink-0" />
                  <span className="truncate">Explore</span>
                </button>
              </div>
            </div>
          </section>

      {/* 24-Hour Stories Bar */}
      <div className="rounded-3xl overflow-hidden border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <StoriesBar
          onOpenCreator={onOpenCreateStory}
          onSelectStory={onSelectStory}
        />
      </div>

      {/* Quick Create Post Card */}
      <div className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-3xl p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <img
            src={
              userProfile?.photoURL ||
              `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                userProfile?.username || 'user'
              )}`
            }
            alt=""
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <button
            type="button"
            onClick={onOpenCreatePost}
            className="flex-1 text-left px-4 py-2.5 bg-slate-100/90 dark:bg-[#182034] hover:bg-slate-200/70 dark:hover:bg-[#1E2840] text-slate-500 dark:text-slate-400 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer"
          >
            Share a moment with Nepal, {userProfile?.fullName?.split(' ')[0] || 'friend'}...
          </button>
        </div>

        <div className="flex items-center justify-between pt-3 mt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs font-semibold">
          <button
            type="button"
            onClick={onOpenCreatePost}
            className="flex items-center gap-2 text-[#DC143C] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 px-3 py-2 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <ImageIcon className="w-4 h-4" />
            <span>Photo / Video</span>
          </button>
          <button
            type="button"
            onClick={onOpenCreateStory}
            className="flex items-center gap-2 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 px-3 py-2 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>24h Story</span>
          </button>
          <button
            type="button"
            onClick={onOpenCreatePost}
            className="flex items-center gap-2 text-[#003893] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 px-3 py-2 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Create Post</span>
          </button>
        </div>
      </div>

      {/* Feed Filter Header */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFeedTab('for_you')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
              feedTab === 'for_you'
                ? 'bg-[#003893] text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            For You
          </button>
          <button
            type="button"
            onClick={() => setFeedTab('following')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
              feedTab === 'following'
                ? 'bg-[#003893] text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Following
          </button>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
          <TrendingUp className="w-3.5 h-3.5 text-[#DC143C] dark:text-rose-400" />
          <span>Community Stream</span>
        </div>
      </div>

      {/* Google AdSense In-Feed Unit (renders automatically when VITE_ADSENSE_* is configured) */}
      <GoogleAdSenseUnit placement="feed" />

      {/* Posts stream with native Sponsored Ads interleaved */}
      <div className="space-y-4">
        {orderedPosts.map((post, idx) => {
          const feedAds = activeAds.filter(
            (a) => a.placement === 'feed' || a.placement === 'rewarded'
          );
          const shouldShowAdAfter =
            feedAds.length > 0 && (idx === 0 || (idx + 1) % 3 === 0);
          const adForSlot = shouldShowAdAfter
            ? feedAds[Math.floor(idx / 3) % feedAds.length]
            : null;

          return (
            <React.Fragment key={post.id}>
              <PostCard
                post={post}
                onOpenUserProfile={onOpenUserProfile}
                onOpenReportModal={onOpenReportModal}
                onTipCreator={onTipCreator}
              />
              {adForSlot && (
                <SponsoredAdCard
                  ad={adForSlot}
                  alreadyEarnedToday={Boolean(claimedAdIdsToday?.has(adForSlot.id))}
                  onWatchRewardedAd={onWatchRewardedAd}
                  onOpenAdsStudio={() => onNavigateTab?.('monetization')}
                />
              )}
            </React.Fragment>
          );
        })}

        {orderedPosts.length === 0 && (
          <>
            {activeAds.length > 0 && (
              <SponsoredAdCard
                ad={activeAds[0]}
                alreadyEarnedToday={Boolean(claimedAdIdsToday?.has(activeAds[0].id))}
                onWatchRewardedAd={onWatchRewardedAd}
                onOpenAdsStudio={() => onNavigateTab?.('monetization')}
              />
            )}
            <div className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800 rounded-3xl p-10 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#003893] dark:text-blue-400 flex items-center justify-center mx-auto">
                <Sparkles className="w-7 h-7" />
              </div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Welcome to CONNECT NEPAL 2.0
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                No posts yet. Share your stories, photos, or videos to start inspiring your community across Nepal.
              </p>
              <button
                type="button"
                onClick={onOpenCreatePost}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-bold shadow-md shadow-[#003893]/20 transition-colors cursor-pointer"
              >
                Create First Post
              </button>
            </div>
          </>
        )}
      </div>
        </>
      )}
    </div>
  );
};
