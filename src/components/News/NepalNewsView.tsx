import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Newspaper,
  Search,
  RefreshCw,
  SlidersHorizontal,
  ExternalLink,
  MapPin,
  Clock,
  Globe,
  Check,
  Copy,
  AlertCircle,
  X,
  BookmarkCheck,
  PenSquare,
  Heart,
  Trash2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  AdCampaign,
  NepalNewsResponse,
  NewsArticle,
  NewsPost,
} from '../../types';
import {
  DEFAULT_NEWS_TOPICS,
  NEPAL_CITIES,
  NEPAL_NEWS_TOPICS,
  deleteNewsPost,
  fetchNepalNews,
  saveUserNewsPreferences,
  subscribeToNewsPosts,
  toggleNewsPostLike,
} from '../../services/newsService';
import {
  adToBs,
  NEPALI_MONTHS,
  NEPALI_WEEKDAYS,
  toNepaliDigits,
} from '../../data/nepaliCalendar';
import { SponsoredBannerAd } from '../Ads/SponsoredBannerAd';
import { GoogleAdSenseUnit } from '../Ads/GoogleAdSenseUnit';
import { CreateNewsPostModal } from './CreateNewsPostModal';

interface NepalNewsViewProps {
  bannerAd?: AdCampaign;
  alreadyEarnedToday?: boolean;
  onWatchRewardedAd?: (ad: AdCampaign) => void;
  embedded?: boolean;
}

type NewsFeedSource = 'all' | 'posts' | 'live';

function formatRelativeNewsTime(isoString?: string): string {
  if (!isoString) return 'Just now';
  const parsed = Date.parse(isoString);
  if (Number.isNaN(parsed)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - parsed) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(parsed).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export const NepalNewsView: React.FC<NepalNewsViewProps> = ({
  bannerAd,
  alreadyEarnedToday = false,
  onWatchRewardedAd,
  embedded = false,
}) => {
  const { currentUser, userProfile } = useAuth();

  const savedTopics = useMemo(
    () =>
      userProfile?.newsTopics && userProfile.newsTopics.length > 0
        ? userProfile.newsTopics
        : DEFAULT_NEWS_TOPICS,
    [userProfile?.newsTopics]
  );

  const savedCity = useMemo(
    () => userProfile?.newsCity || 'All Nepal',
    [userProfile?.newsCity]
  );

  const [selectedTopics, setSelectedTopics] = useState<string[]>(savedTopics);
  const [selectedCity, setSelectedCity] = useState<string>(savedCity);
  const [activeLens, setActiveLens] = useState<string>('For You');
  const [feedSource, setFeedSource] = useState<NewsFeedSource>('all');
  const [language, setLanguage] = useState<'en' | 'np'>('np');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [showPersonalize, setShowPersonalize] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSavedToast, setPrefsSavedToast] = useState(false);
  const [postPublishedToast, setPostPublishedToast] = useState(false);

  const [newsPosts, setNewsPosts] = useState<NewsPost[]>([]);
  const [expandedPostIds, setExpandedPostIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const [newsData, setNewsData] = useState<NepalNewsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const isAdmin =
    userProfile?.role === 'admin' ||
    currentUser?.email === 'dipakchaudhary.com.np@gmail.com';

  // Sync local state when Firestore profile preferences arrive
  useEffect(() => {
    setSelectedTopics(savedTopics);
  }, [savedTopics]);

  useEffect(() => {
    setSelectedCity(savedCity);
  }, [savedCity]);

  // Real-time subscription to Firestore Nepali News Posts
  useEffect(() => {
    if (!currentUser) return;
    const unsubscribe = subscribeToNewsPosts((posts) => {
      setNewsPosts(posts);
    });
    return () => unsubscribe();
  }, [currentUser]);

  const todayHeader = useMemo(() => {
    const now = new Date();
    const bs = adToBs(now);
    const monthMeta = NEPALI_MONTHS[bs.month - 1];
    const weekdayMeta = NEPALI_WEEKDAYS[bs.weekday];
    return {
      bsLine: `${monthMeta?.nameNp || ''} ${toNepaliDigits(bs.day)}, ${toNepaliDigits(bs.year)} · ${weekdayMeta?.fullNp || ''}`,
      adLine: now.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    };
  }, []);

  const loadNews = useCallback(
    async (opts?: {
      forceRefresh?: boolean;
      overrideTopics?: string[];
      overrideCity?: string;
      overrideQuery?: string;
      overrideLanguage?: 'en' | 'np';
    }) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const isRefresh = Boolean(opts?.forceRefresh);
      if (isRefresh && newsData) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const topicsToFetch =
        opts?.overrideTopics ??
        (activeLens === 'For You' ? selectedTopics : [activeLens]);
      const cityToFetch = opts?.overrideCity ?? selectedCity;
      const queryToFetch =
        opts?.overrideQuery !== undefined ? opts.overrideQuery : activeQuery;
      const langToFetch = opts?.overrideLanguage ?? language;

      try {
        const result = await fetchNepalNews({
          topics: topicsToFetch,
          city: cityToFetch,
          query: queryToFetch,
          language: langToFetch,
          forceRefresh: isRefresh,
          signal: controller.signal,
        });
        setNewsData(result);
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to fetch live Nepal news right now.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeLens, selectedTopics, selectedCity, activeQuery, language, newsData]
  );

  // Trigger live media fetch when lens, city, query, or language changes
  useEffect(() => {
    loadNews();
    return () => {
      abortControllerRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLens, selectedCity, activeQuery, language, savedTopics.join('|')]);

  const filteredNewsPosts = useMemo(() => {
    const q = activeQuery.trim().toLowerCase();
    return newsPosts.filter((post) => {
      if (q) {
        const haystack = `${post.headline} ${post.content} ${post.category} ${post.location} ${post.sourceName} ${post.authorName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      } else if (activeLens !== 'For You') {
        if (post.category !== activeLens) return false;
      }

      if (selectedCity !== 'All Nepal') {
        const postLoc = post.location.toLowerCase();
        const targetLoc = selectedCity.toLowerCase();
        if (postLoc !== 'nepal' && !postLoc.includes(targetLoc)) {
          return false;
        }
      }

      return true;
    });
  }, [newsPosts, activeQuery, activeLens, selectedCity]);

  const handleToggleTopic = (topic: string) => {
    setSelectedTopics((prev) => {
      if (prev.includes(topic)) {
        if (prev.length <= 1) return prev;
        return prev.filter((t) => t !== topic);
      }
      return [...prev, topic];
    });
  };

  const handleSavePreferences = async () => {
    if (!currentUser) return;
    setSavingPrefs(true);
    try {
      await saveUserNewsPreferences(currentUser.uid, {
        newsTopics: selectedTopics,
        newsCity: selectedCity,
      });
      setPrefsSavedToast(true);
      setTimeout(() => setPrefsSavedToast(false), 2600);
      setShowPersonalize(false);
      setActiveLens('For You');
      setActiveQuery('');
      setSearchInput('');
      await loadNews({
        forceRefresh: true,
        overrideTopics: selectedTopics,
        overrideCity: selectedCity,
        overrideQuery: '',
      });
    } catch {
      setError('Could not save your news preferences. Please try again.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveQuery(searchInput.trim());
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setActiveQuery('');
  };

  const handleCopyHeadline = async (article: NewsArticle) => {
    const shareText = article.sourceUrl
      ? `${article.headline} — ${article.sourceName}\n${article.sourceUrl}`
      : `${article.headline} — ${article.sourceName}`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedId(article.id);
      setTimeout(
        () => setCopiedId((prev) => (prev === article.id ? null : prev)),
        2000
      );
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCopyNewsPost = async (post: NewsPost) => {
    const snippet =
      post.content.length > 220
        ? `${post.content.slice(0, 217).trim()}...`
        : post.content;
    const shareText = post.sourceUrl
      ? `${post.headline}\n\n${snippet}\n— ${post.sourceName} (${post.location})\n${post.sourceUrl}`
      : `${post.headline}\n\n${snippet}\n— ${post.sourceName} (${post.location})`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedId(post.id);
      setTimeout(
        () => setCopiedId((prev) => (prev === post.id ? null : prev)),
        2000
      );
    } catch {
      // Clipboard unavailable
    }
  };

  const handleLikePost = async (post: NewsPost) => {
    if (!currentUser) return;
    try {
      await toggleNewsPostLike(post, currentUser.uid);
    } catch {
      // Error surfaced via handleFirestoreError
    }
  };

  const handleDeletePost = async (postId: string) => {
    setDeletingId(postId);
    try {
      await deleteNewsPost(postId);
      setConfirmDeleteId(null);
    } catch {
      // Error surfaced via handleFirestoreError
    } finally {
      setDeletingId(null);
    }
  };

  const handleImageError = (id: string) => {
    setBrokenImages((prev) => ({ ...prev, [id]: true }));
  };

  const leadArticle = newsData?.articles?.[0] || null;
  const secondaryArticles = newsData?.articles?.slice(1) || [];
  const liveCount = newsData?.articles?.length || 0;
  const lastUpdatedLabel = newsData?.fetchedAt
    ? new Date(newsData.fetchedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const showPostsSection = feedSource === 'all' || feedSource === 'posts';
  const showLiveSection = feedSource === 'all' || feedSource === 'live';

  return (
    <div
      className={
        embedded
          ? 'space-y-5'
          : 'max-w-3xl mx-auto py-4 sm:py-6 px-3 sm:px-5 space-y-5'
      }
    >
      {/* Editorial Masthead */}
      <section className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#DC143C] dark:text-rose-400 flex-wrap">
              <Newspaper className="w-3.5 h-3.5 shrink-0" />
              <span>Nepal News Desk</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                &middot;
              </span>
              <span className="text-[#003893] dark:text-blue-400">
                Live Media &amp; Nepali Posts
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {language === 'np'
                ? 'ताजा नेपाली समाचार र स्थानीय खबर'
                : 'Trending Local News from Nepal'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {todayHeader.bsLine} &middot; {todayHeader.adLine}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {/* Primary CTA: Post Nepali News */}
            {currentUser && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#DC143C] hover:bg-[#b81031] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm whitespace-nowrap"
              >
                <PenSquare className="w-3.5 h-3.5 shrink-0" />
                <span>{language === 'np' ? 'समाचार पोस्ट' : 'Post News'}</span>
              </button>
            )}

            {/* Language Toggle */}
            <div
              className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-[#182034] p-0.5 border border-slate-200/80 dark:border-slate-700/80"
              role="group"
              aria-label="News language"
            >
              <button
                type="button"
                onClick={() => setLanguage('np')}
                className={`px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  language === 'np'
                    ? 'bg-white dark:bg-[#003893] text-[#003893] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                नेपाली
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  language === 'en'
                    ? 'bg-white dark:bg-[#003893] text-[#003893] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowPersonalize((v) => !v)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                showPersonalize
                  ? 'bg-[#003893] text-white border-[#003893]'
                  : 'bg-slate-50 dark:bg-[#182034] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#003893]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>Personalize</span>
            </button>

            <button
              type="button"
              onClick={() => loadNews({ forceRefresh: true })}
              disabled={loading || refreshing}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#182034] hover:bg-slate-200/80 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700/80 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              title="Fetch latest live Nepal news"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${loading || refreshing ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Search Input */}
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={
                language === 'np'
                  ? 'नेपाल समाचार खोज्नुहोस् (जस्तै: NEPSE, पोखरा, क्रिकेट, काठमाडौँ)...'
                  : 'Search live Nepal news (e.g. NEPSE, Pokhara tourism, Nepal cricket, Kathmandu)...'
              }
              className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-xl bg-slate-100/90 dark:bg-[#171E30] border border-transparent focus:border-[#003893] dark:focus:border-blue-500 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 dark:placeholder-slate-400 focus:outline-none transition-colors"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear news search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={loading || refreshing}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            Search
          </button>
        </form>

        {/* Source Switcher (All / Nepali News Posts / Live Media) */}
        <div
          className="flex items-center gap-1.5 flex-wrap"
          role="tablist"
          aria-label="News source filter"
        >
          {(
            [
              {
                id: 'all',
                label: language === 'np' ? 'सबै समाचार' : 'All News',
                count: filteredNewsPosts.length + liveCount,
              },
              {
                id: 'posts',
                label: language === 'np' ? 'नेपाली समाचार पोस्ट' : 'Nepali News Posts',
                count: filteredNewsPosts.length,
              },
              {
                id: 'live',
                label: language === 'np' ? 'लाइभ मिडिया' : 'Live Media',
                count: liveCount,
              },
            ] as const
          ).map((tab) => {
            const active = feedSource === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFeedSource(tab.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                  active
                    ? 'bg-[#003893] text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-[#182034] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-bold tabular-nums ${
                    active ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Feed Lens Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {['For You', ...NEPAL_NEWS_TOPICS].map((lens) => {
            const isSelected = !activeQuery && activeLens === lens;
            return (
              <button
                key={lens}
                type="button"
                onClick={() => {
                  setActiveQuery('');
                  setSearchInput('');
                  setActiveLens(lens);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-[#DC143C] text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-[#182034] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {lens}
              </button>
            );
          })}
        </div>

        {/* Active Context Line */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
              <MapPin className="w-3.5 h-3.5 text-[#DC143C] dark:text-rose-400 shrink-0" />
              {selectedCity}
            </span>
            <span aria-hidden="true">&middot;</span>
            {activeQuery ? (
              <span className="truncate">
                Results for{' '}
                <strong className="text-slate-900 dark:text-white">
                  “{activeQuery}”
                </strong>
              </span>
            ) : activeLens === 'For You' ? (
              <span className="truncate">
                Tailored to {selectedTopics.slice(0, 3).join(', ')}
                {selectedTopics.length > 3
                  ? ` +${selectedTopics.length - 3} more`
                  : ''}
              </span>
            ) : (
              <span>Category: {activeLens}</span>
            )}
          </div>

          {lastUpdatedLabel && (
            <div className="inline-flex items-center gap-1 tabular-nums shrink-0">
              <Clock className="w-3 h-3" />
              <span>Updated {lastUpdatedLabel}</span>
            </div>
          )}
        </div>

        {prefsSavedToast && (
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-xl px-3.5 py-2">
            <BookmarkCheck className="w-4 h-4 shrink-0" />
            <span>Your personalized Nepal news preferences have been saved.</span>
          </div>
        )}

        {postPublishedToast && (
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-xl px-3.5 py-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>
              {language === 'np'
                ? 'तपाईंको नेपाली समाचार सफलतापूर्वक प्रकाशित भयो!'
                : 'Your Nepali news post is now live on the Nepal News desk!'}
            </span>
          </div>
        )}
      </section>

      {/* Personalization Panel */}
      {showPersonalize && (
        <section className="bg-white dark:bg-[#111624] border border-[#003893]/30 dark:border-blue-500/30 rounded-3xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Personalize Your Nepal News Feed
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pick your home city and beats. Saved to your profile for every visit.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPersonalize(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Close personalization panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* City Selector */}
          <div className="space-y-2">
            <label
              htmlFor="nepal-news-city"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              Local City / Region Focus
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {NEPAL_CITIES.map((city) => {
                const active = selectedCity === city;
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => setSelectedCity(city)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border text-left transition-colors cursor-pointer truncate ${
                      active
                        ? 'bg-[#003893] text-white border-[#003893]'
                        : 'bg-slate-50 dark:bg-[#182034] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#003893]'
                    }`}
                  >
                    {city}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Topics Selector */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Your Interest Beats ({selectedTopics.length} selected)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {NEPAL_NEWS_TOPICS.map((topic) => {
                const active = selectedTopics.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => handleToggleTopic(topic)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-rose-50 dark:bg-rose-950/40 text-[#DC143C] dark:text-rose-300 border-[#DC143C]/60'
                        : 'bg-slate-50 dark:bg-[#182034] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <span className="truncate">{topic}</span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setSelectedTopics(savedTopics);
                setSelectedCity(savedCity);
                setShowPersonalize(false);
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSavePreferences}
              disabled={savingPrefs}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              {savingPrefs ? 'Saving...' : 'Save & Refresh Feed'}
            </button>
          </div>
        </section>
      )}

      {/* Community Nepali News Posts Section (Always visible regardless of Live RSS status) */}
      {showPostsSection && (
        <section className="space-y-3.5">
          {filteredNewsPosts.length > 0 ? (
            <>
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.12em] text-slate-700 dark:text-slate-300">
                  <span className="text-[#DC143C] dark:text-rose-400">
                    {language === 'np' ? 'नेपाली समाचार पोस्ट' : 'Nepali News Posts'}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    &middot;
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {filteredNewsPosts.length} published
                  </span>
                </div>

                {currentUser && (
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="text-xs font-bold text-[#DC143C] dark:text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <PenSquare className="w-3.5 h-3.5" />
                    <span>{language === 'np' ? 'नयाँ समाचार लेख्नुहोस्' : 'Post News'}</span>
                  </button>
                )}
              </div>

              <div className="space-y-4">
                {filteredNewsPosts.map((post) => {
                  const isLiked = currentUser
                    ? (post.likedBy || []).includes(currentUser.uid)
                    : false;
                  const canDelete =
                    Boolean(currentUser) &&
                    (post.authorId === currentUser?.uid || isAdmin);
                  const isLong = post.content.length > 260;
                  const isExpanded = Boolean(expandedPostIds[post.id]);
                  const showImage =
                    Boolean(post.imageUrl) && !brokenImages[post.id];

                  return (
                    <article
                      key={post.id}
                      className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-3xl overflow-hidden shadow-sm hover:border-[#DC143C]/40 dark:hover:border-rose-500/40 transition-colors"
                    >
                      {showImage && (
                        <div className="w-full max-h-72 overflow-hidden bg-slate-100 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800">
                          <img
                            src={post.imageUrl}
                            alt={post.headline}
                            referrerPolicy="no-referrer"
                            onError={() => handleImageError(post.id)}
                            className="w-full max-h-72 object-cover"
                          />
                        </div>
                      )}

                      <div className="p-5 sm:p-6 space-y-3">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                          {post.isBreaking && (
                            <>
                              <span className="uppercase tracking-wider text-[#DC143C] dark:text-rose-400">
                                {post.language === 'np' ? 'ताजा खबर · Breaking' : 'Breaking News'}
                              </span>
                              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                                &middot;
                              </span>
                            </>
                          )}
                          <span className="text-[#003893] dark:text-blue-400">
                            {post.category}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            &middot;
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {post.location}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            &middot;
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatRelativeNewsTime(post.createdAt)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            &middot;
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {post.language === 'np' ? 'नेपाली' : 'EN'}
                          </span>
                        </div>

                        <h3 className="text-base sm:text-xl font-extrabold text-slate-900 dark:text-white leading-snug tracking-tight">
                          {post.headline}
                        </h3>

                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                          {isLong && !isExpanded
                            ? `${post.content.slice(0, 260).trim()}...`
                            : post.content}
                        </p>

                        {isLong && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPostIds((prev) => ({
                                ...prev,
                                [post.id]: !prev[post.id],
                              }))
                            }
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#003893] dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            {isExpanded ? (
                              <>
                                <span>{post.language === 'np' ? 'कम देखाउनुहोस्' : 'Show Less'}</span>
                                <ChevronUp className="w-3.5 h-3.5" />
                              </>
                            ) : (
                              <>
                                <span>{post.language === 'np' ? 'पूरा समाचार पढ्नुहोस्' : 'Read Full Story'}</span>
                                <ChevronDown className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {post.authorPhotoURL ? (
                              <img
                                src={post.authorPhotoURL}
                                alt={post.authorName}
                                referrerPolicy="no-referrer"
                                className="w-7 h-7 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-[#003893]/10 dark:bg-blue-500/20 text-[#003893] dark:text-blue-300 font-extrabold text-xs flex items-center justify-center shrink-0">
                                {(post.authorName || 'N').charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 text-xs">
                              <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                {post.sourceName}
                              </p>
                              {post.sourceName !== post.authorName && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  By {post.authorName}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleLikePost(post)}
                              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                isLiked
                                  ? 'bg-rose-50 dark:bg-rose-950/50 text-[#DC143C] dark:text-rose-400'
                                  : 'bg-slate-100 dark:bg-[#182034] hover:bg-slate-200/80 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              <Heart
                                className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`}
                              />
                              <span className="tabular-nums">{post.likesCount || 0}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleCopyNewsPost(post)}
                              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#182034] hover:bg-slate-200/80 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              {copiedId === post.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Share</span>
                                </>
                              )}
                            </button>

                            {post.sourceUrl && (
                              <a
                                href={post.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                              >
                                <span>Source</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}

                            {canDelete && (
                              confirmDeleteId === post.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePost(post.id)}
                                    disabled={deletingId === post.id}
                                    className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#DC143C] hover:bg-[#b81031] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {deletingId === post.id ? 'Deleting...' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="min-h-[36px] px-2 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(post.id)}
                                  aria-label="Delete news post"
                                  title="Delete news post"
                                  className="min-h-[36px] min-w-[36px] p-2 rounded-xl text-slate-400 hover:text-[#DC143C] hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          ) : feedSource === 'posts' ? (
            <div className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-3xl p-8 text-center space-y-3 shadow-sm">
              <div className="w-12 h-12 rounded-2xl bg-[#DC143C]/10 dark:bg-rose-500/15 text-[#DC143C] dark:text-rose-400 flex items-center justify-center mx-auto">
                <PenSquare className="w-6 h-6" />
              </div>
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                {language === 'np'
                  ? 'अहिलेसम्म कुनै नेपाली समाचार पोस्ट छैन'
                  : 'No Nepali News Posts Yet'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                {language === 'np'
                  ? 'तपाईंको शहर, जिल्ला वा नेपालको ताजा खबर फोटोसहित पोस्ट गर्नुहोस् र सबैसँग साझा गर्नुहोस्।'
                  : 'Be the first to share verified local or national Nepali news with photos right here.'}
              </p>
              {currentUser && (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#DC143C] hover:bg-[#b81031] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer shadow-sm"
                >
                  <PenSquare className="w-4 h-4" />
                  <span>
                    {language === 'np'
                      ? 'पहिलो नेपाली समाचार पोस्ट गर्नुहोस्'
                      : 'Post Nepali News'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            currentUser && (
              <div className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                    {language === 'np'
                      ? 'तपाईंको क्षेत्रको ताजा समाचार छ?'
                      : 'Have breaking local news from Nepal?'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {language === 'np'
                      ? 'नेपाली वा अंग्रेजीमा फोटोसहित समाचार सिधै नेपाल न्युज पेजमा पोस्ट गर्नुहोस्।'
                      : 'Publish Nepali or English news posts with photos directly on this Nepal News desk.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-[#DC143C] hover:bg-[#b81031] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <PenSquare className="w-3.5 h-3.5" />
                  <span>{language === 'np' ? 'नेपाली समाचार पोस्ट' : 'Post Nepali News'}</span>
                </button>
              </div>
            )
          )}
        </section>
      )}

      {/* Live Media Feed Section */}
      {showLiveSection && (
        <section className="space-y-4">
          {feedSource === 'all' && filteredNewsPosts.length > 0 && (
            <div className="flex items-center gap-2 px-1 pt-1 text-xs font-extrabold uppercase tracking-[0.12em] text-slate-700 dark:text-slate-300">
              <span className="text-[#003893] dark:text-blue-400">
                {language === 'np' ? 'लाइभ नेपाली मिडिया' : 'Live Nepal Media Desk'}
              </span>
              {liveCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    &middot;
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {liveCount} headlines
                  </span>
                </>
              )}
            </div>
          )}

          {/* Error State (Never masked with mock stories) */}
          {error && !loading && (
            <div className="bg-white dark:bg-[#111624] border border-rose-200 dark:border-rose-900/60 rounded-3xl p-6 text-center space-y-3 shadow-sm">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-[#DC143C] dark:text-rose-400 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Could Not Load Live Nepal News
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
                {error}
              </p>
              <button
                type="button"
                onClick={() => loadNews({ forceRefresh: true })}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Try Again</span>
              </button>
            </div>
          )}

          {/* Loading Skeleton */}
          {loading && (
            <div
              className="space-y-4"
              aria-busy="true"
              aria-label="Loading latest Nepal news"
            >
              <div className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 space-y-3 animate-pulse">
                <div className="h-3 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-6 w-4/5 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-4 w-full bg-slate-100 dark:bg-slate-800/70 rounded" />
                <div className="h-4 w-5/6 bg-slate-100 dark:bg-slate-800/70 rounded" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((item) => (
                  <div
                    key={item}
                    className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-2.5 animate-pulse"
                  >
                    <div className="h-3 w-28 bg-slate-200 dark:bg-slate-800 rounded" />
                    <div className="h-5 w-11/12 bg-slate-200 dark:bg-slate-800 rounded" />
                    <div className="h-3.5 w-full bg-slate-100 dark:bg-slate-800/70 rounded" />
                    <div className="h-3.5 w-3/4 bg-slate-100 dark:bg-slate-800/70 rounded" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Lead Story + Remaining Stories */}
          {!loading && !error && newsData && (
            <>
              {leadArticle ? (
                <article className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-3xl overflow-hidden shadow-sm">
                  {leadArticle.imageUrl && !brokenImages[leadArticle.id] && (
                    <div className="w-full max-h-64 overflow-hidden bg-slate-100 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800">
                      <img
                        src={leadArticle.imageUrl}
                        alt={leadArticle.headline}
                        referrerPolicy="no-referrer"
                        onError={() => handleImageError(leadArticle.id)}
                        className="w-full max-h-64 object-cover"
                      />
                    </div>
                  )}

                  <div className="p-5 sm:p-6 space-y-3.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span className="uppercase tracking-wider text-[#DC143C] dark:text-rose-400">
                        {language === 'np' ? 'मुख्य समाचार' : 'Lead Briefing'}
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-slate-300 dark:text-slate-700"
                      >
                        &middot;
                      </span>
                      <span className="text-[#003893] dark:text-blue-400">
                        {leadArticle.category}
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-slate-300 dark:text-slate-700"
                      >
                        &middot;
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {leadArticle.location}
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-slate-300 dark:text-slate-700"
                      >
                        &middot;
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {leadArticle.publishedTime}
                      </span>
                    </div>

                    <h3 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug tracking-tight">
                      {leadArticle.sourceUrl ? (
                        <a
                          href={leadArticle.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-[#003893] dark:hover:text-blue-400 transition-colors"
                        >
                          {leadArticle.headline}
                        </a>
                      ) : (
                        leadArticle.headline
                      )}
                    </h3>

                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {leadArticle.summary}
                    </p>

                    {leadArticle.highlights && (
                      <div className="border-l-2 border-[#003893] dark:border-blue-400 pl-3.5 py-0.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                        {leadArticle.highlights}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Source:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {leadArticle.sourceName}
                        </strong>
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyHeadline(leadArticle)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#182034] hover:bg-slate-200/80 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          {copiedId === leadArticle.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Share</span>
                            </>
                          )}
                        </button>

                        {leadArticle.sourceUrl && (
                          <a
                            href={leadArticle.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <span>Read Full Story</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              ) : (
                <div className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800 rounded-3xl p-8 text-center space-y-2">
                  <Newspaper className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="font-bold text-sm text-slate-900 dark:text-white">
                    No matching live media stories found right now
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Try clearing your search filter or selecting broader Nepal topics.
                  </p>
                </div>
              )}

              {/* Google AdSense Responsive Unit (renders when VITE_ADSENSE_* is configured) */}
              <GoogleAdSenseUnit placement="news" />

              {/* Subtle Sponsored Banner Slot */}
              {bannerAd && (
                <SponsoredBannerAd
                  ad={bannerAd}
                  alreadyEarnedToday={alreadyEarnedToday}
                  onWatchRewardedAd={onWatchRewardedAd}
                />
              )}

              {/* Secondary Editorial Stories Grid */}
              {secondaryArticles.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {secondaryArticles.map((article) => {
                    const showThumb =
                      Boolean(article.imageUrl) && !brokenImages[article.id];
                    return (
                      <article
                        key={article.id}
                        className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl overflow-hidden flex flex-col justify-between shadow-sm hover:border-[#003893]/40 dark:hover:border-blue-500/40 transition-colors"
                      >
                        <div>
                          {showThumb && (
                            <div className="w-full h-36 overflow-hidden bg-slate-100 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800">
                              <img
                                src={article.imageUrl}
                                alt={article.headline}
                                referrerPolicy="no-referrer"
                                onError={() => handleImageError(article.id)}
                                className="w-full h-36 object-cover"
                              />
                            </div>
                          )}

                          <div className="p-4 sm:p-5 space-y-2">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              <span className="text-[#003893] dark:text-blue-400 font-bold">
                                {article.category}
                              </span>
                              <span aria-hidden="true">&middot;</span>
                              <span>{article.location}</span>
                              <span aria-hidden="true">&middot;</span>
                              <span className="tabular-nums">
                                {article.publishedTime}
                              </span>
                            </div>

                            <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                              {article.sourceUrl ? (
                                <a
                                  href={article.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="hover:text-[#003893] dark:hover:text-blue-400 transition-colors"
                                >
                                  {article.headline}
                                </a>
                              ) : (
                                article.headline
                              )}
                            </h4>

                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {article.summary}
                            </p>

                            {article.highlights && (
                              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 border-l-2 border-slate-300 dark:border-slate-700 pl-2.5">
                                {article.highlights}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                          <span className="font-semibold text-slate-600 dark:text-slate-400 truncate">
                            {article.sourceName}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopyHeadline(article)}
                              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="Copy story link"
                              aria-label="Copy story link"
                            >
                              {copiedId === article.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {article.sourceUrl && (
                              <a
                                href={article.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-bold text-[#003893] dark:text-blue-400 hover:underline whitespace-nowrap"
                              >
                                <span>Read</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Verified Live News Sources */}
              {newsData.sources && newsData.sources.length > 0 && (
                <section className="bg-slate-50 dark:bg-[#0E1320] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <Globe className="w-4 h-4 text-[#003893] dark:text-blue-400 shrink-0" />
                      <span>Live Nepal News Sources</span>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      {newsData.sources.length} sources
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {newsData.sources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#111624] border border-slate-200/70 dark:border-slate-800 hover:border-[#003893] dark:hover:border-blue-500 text-xs transition-colors group"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 dark:text-slate-200 group-hover:text-[#003893] dark:group-hover:text-blue-400 truncate">
                            {src.title}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {src.domain}
                          </p>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#003893] dark:group-hover:text-blue-400 shrink-0" />
                      </a>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </section>
      )}

      {/* Create Nepali News Post Modal */}
      {currentUser && (
        <CreateNewsPostModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          authorId={currentUser.uid}
          authorName={
            userProfile?.fullName ||
            currentUser.displayName ||
            'Connect Nepal Reporter'
          }
          authorPhotoURL={
            userProfile?.photoURL || currentUser.photoURL || undefined
          }
          defaultCity={selectedCity}
          defaultLanguage={language}
          onPublished={() => {
            if (feedSource === 'live') {
              setFeedSource('all');
            }
            setPostPublishedToast(true);
            setTimeout(() => setPostPublishedToast(false), 3200);
          }}
        />
      )}
    </div>
  );
};

