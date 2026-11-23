import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Search,
  Bookmark,
  BookmarkCheck,
  Heart,
  BookPlus,
  Trash2,
  X,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  COVER_STYLE_PALETTES,
  CURATED_LIBRARY_BOOKS,
  LIBRARY_CATEGORIES,
} from '../../data/elibraryCatalog';
import {
  deleteLibraryBook,
  recordBookRead,
  subscribeToLibraryBooks,
  subscribeToMyLibraryProgress,
  toggleBookLike,
  upsertLibraryProgress,
} from '../../services/libraryService';
import { AdCampaign, LibraryBook, LibraryBookCategory, LibraryProgress } from '../../types';
import { BookReaderModal } from './BookReaderModal';
import { PublishBookModal } from './PublishBookModal';
import { SponsoredAdCard } from '../Ads/SponsoredAdCard';
import { GoogleAdSenseUnit } from '../Ads/GoogleAdSenseUnit';
import elibraryHeroBanner from '../../assets/images/elibrary_hero_banner_1795157223351.jpg';

interface ELibraryViewProps {
  embedded?: boolean;
  bannerAd?: AdCampaign;
  alreadyEarnedToday?: boolean;
  onWatchRewardedAd?: (ad: AdCampaign) => void;
}

const CATEGORY_LABELS: Record<LibraryBookCategory, string> = LIBRARY_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<LibraryBookCategory, string>
);

export const ELibraryView: React.FC<ELibraryViewProps> = ({
  embedded = false,
  bannerAd,
  alreadyEarnedToday = false,
  onWatchRewardedAd,
}) => {
  const { currentUser, isAdmin } = useAuth();
  const [communityBooks, setCommunityBooks] = useState<LibraryBook[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, LibraryProgress>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'shelf' | LibraryBookCategory>('all');
  const [activeBook, setActiveBook] = useState<LibraryBook | null>(null);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [brokenCoverIds, setBrokenCoverIds] = useState<Record<string, boolean>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    const unsubBooks = subscribeToLibraryBooks(setCommunityBooks);
    const unsubProgress = subscribeToMyLibraryProgress(currentUser.uid, setProgressMap);
    return () => {
      unsubBooks();
      unsubProgress();
    };
  }, [currentUser?.uid]);

  const allBooks = useMemo(() => {
    return [...communityBooks, ...CURATED_LIBRARY_BOOKS];
  }, [communityBooks]);

  const continueReadingBooks = useMemo(() => {
    return allBooks
      .filter((b) => {
        const p = progressMap[b.id];
        return Boolean(p && (p.progressPercent > 0 || p.isBookmarked));
      })
      .sort((a, b) => {
        const aTime = new Date(progressMap[a.id]?.lastReadAt || 0).getTime();
        const bTime = new Date(progressMap[b.id]?.lastReadAt || 0).getTime();
        return bTime - aTime;
      })
      .slice(0, 4);
  }, [allBooks, progressMap]);

  const shelfCount = useMemo(() => {
    return Object.values(progressMap).filter((p) => p.isBookmarked).length;
  }, [progressMap]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allBooks.filter((book) => {
      if (selectedFilter === 'shelf') {
        if (!progressMap[book.id]?.isBookmarked) return false;
      } else if (selectedFilter !== 'all' && book.category !== selectedFilter) {
        return false;
      }

      if (!q) return true;
      return (
        book.title.toLowerCase().includes(q) ||
        (book.subtitle || '').toLowerCase().includes(q) ||
        book.authorName.toLowerCase().includes(q) ||
        book.description.toLowerCase().includes(q) ||
        book.language.toLowerCase().includes(q) ||
        (CATEGORY_LABELS[book.category] || '').toLowerCase().includes(q)
      );
    });
  }, [allBooks, selectedFilter, searchQuery, progressMap]);

  const handleOpenBook = (book: LibraryBook) => {
    setActiveBook(book);
    recordBookRead(book).catch(() => {});
  };

  const handleUpdateProgress = (
    book: LibraryBook,
    chapterIndex: number,
    progressPercent: number
  ) => {
    if (!currentUser) return;
    upsertLibraryProgress({
      userId: currentUser.uid,
      bookId: book.id,
      bookTitle: book.title,
      currentChapterIndex: chapterIndex,
      progressPercent,
    }).catch(() => {});
  };

  const handleToggleBookmark = (book: LibraryBook) => {
    if (!currentUser) return;
    const currentlySaved = Boolean(progressMap[book.id]?.isBookmarked);
    upsertLibraryProgress({
      userId: currentUser.uid,
      bookId: book.id,
      bookTitle: book.title,
      isBookmarked: !currentlySaved,
    }).catch(() => {});
  };

  const handleSavePersonalNote = async (book: LibraryBook, note: string) => {
    if (!currentUser) return;
    await upsertLibraryProgress({
      userId: currentUser.uid,
      bookId: book.id,
      bookTitle: book.title,
      personalNote: note,
    });
  };

  const handleToggleLike = (book: LibraryBook) => {
    if (!currentUser || book.isCurated) return;
    toggleBookLike(book, currentUser.uid).catch(() => {});
  };

  const handleDeleteCommunityBook = async (book: LibraryBook) => {
    if (!currentUser || book.isCurated) return;
    setDeletingId(book.id);
    try {
      await deleteLibraryBook(book.id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className={embedded ? 'space-y-6' : 'max-w-6xl mx-auto py-5 px-3 sm:px-6 space-y-7'}>
      {/* Editorial Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-[#0F172A] text-white">
        {!heroImgFailed && (
          <img
            src={elibraryHeroBanner}
            alt="Sunlit Himalayan digital reading hall with wooden windows and open books"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#091022]/95 via-[#091022]/75 to-[#091022]/45" />

        <div className="relative z-10 p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-xs font-semibold text-amber-300 tracking-wide">
              CONNECT NEPAL Digital Reading Room · ई-पुस्तकालय
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight [text-wrap:balance]">
              Nepali Literature, Exam Guides &amp; Community Knowledge
            </h1>
            <p className="text-sm text-slate-200/90 leading-relaxed max-w-xl">
              Read curated SEE, +2, Lok Sewa, heritage, and coding handbooks offline-ready in our
              distraction-free reader, save study notes, or publish your own guides for readers across Nepal.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 tabular-nums">
              <span>{allBooks.length} Editions available</span>
              <span aria-hidden="true">·</span>
              <span>{communityBooks.length} Community published</span>
              <span aria-hidden="true">·</span>
              <span>{shelfCount} Saved on your shelf</span>
            </div>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setShowPublishModal(true)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-sm font-bold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookPlus className="w-4 h-4 text-[#003893]" />
              Publish Book or Notes
            </button>
          </div>
        </div>
      </section>

      {/* Continue Reading / Personal Shelf Strip */}
      {continueReadingBooks.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Continue Reading
            </h2>
            <button
              type="button"
              onClick={() => setSelectedFilter(selectedFilter === 'shelf' ? 'all' : 'shelf')}
              className="text-xs font-semibold text-[#003893] dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              {selectedFilter === 'shelf' ? 'Show full catalog' : `View My Shelf (${shelfCount})`}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {continueReadingBooks.map((book) => {
              const prog = progressMap[book.id];
              const pct = prog?.progressPercent ?? 0;
              return (
                <button
                  key={`continue-${book.id}`}
                  type="button"
                  onClick={() => handleOpenBook(book)}
                  className="text-left p-4 rounded-xl bg-white dark:bg-[#111726] border border-slate-200/80 dark:border-slate-800 hover:border-[#003893] dark:hover:border-blue-500/70 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
                >
                  <div className="space-y-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {CATEGORY_LABELS[book.category]} · {book.language}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                      {book.title}
                    </h3>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>
                        Ch. {(prog?.currentChapterIndex ?? 0) + 1}/{book.chapters.length}
                      </span>
                      <span className="font-semibold text-[#003893] dark:text-blue-400">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-[#003893] dark:bg-blue-400 rounded-full"
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Search & Segmented Category Filter Bar */}
      <section className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles, authors, Lok Sewa, SEE, Nepali..."
              className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-xl bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#003893]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            Showing {filteredBooks.length} of {allBooks.length} books
          </p>
        </div>

        {/* Interactive Category Segmented Filter */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
          role="tablist"
          aria-label="Library categories"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedFilter === 'all'}
            onClick={() => setSelectedFilter('all')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedFilter === 'all'
                ? 'bg-[#003893] text-white'
                : 'bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80'
            }`}
          >
            All Books
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={selectedFilter === 'shelf'}
            onClick={() => setSelectedFilter('shelf')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedFilter === 'shelf'
                ? 'bg-[#DC143C] text-white'
                : 'bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80'
            }`}
          >
            My Shelf ({shelfCount})
          </button>

          {LIBRARY_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedFilter === cat.id}
              onClick={() => setSelectedFilter(cat.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedFilter === cat.id
                  ? 'bg-[#003893] text-white'
                  : 'bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </section>

      {/* Catalog Grid */}
      {filteredBooks.length === 0 ? (
        <div className="py-14 px-6 text-center rounded-2xl bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-800 space-y-3">
          <BookOpen className="w-9 h-9 mx-auto text-slate-400" />
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {selectedFilter === 'shelf'
                ? 'Your personal shelf is empty'
                : 'No matching books found'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {selectedFilter === 'shelf'
                ? 'Tap the bookmark icon on any book or study guide to keep it saved on your shelf.'
                : 'Try another search keyword, clear your category filter, or publish your own study guide.'}
            </p>
          </div>
          <div className="pt-1 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSelectedFilter('all');
                setSearchQuery('');
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Browse All Books
            </button>
            <button
              type="button"
              onClick={() => setShowPublishModal(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#003893] text-white text-xs font-semibold hover:bg-[#002c73] cursor-pointer"
            >
              Publish Notes
            </button>
          </div>
        </div>
      ) : (
        <section
          className={`grid gap-5 ${
            embedded
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
          }`}
        >
          {filteredBooks.map((book) => {
            const palette = COVER_STYLE_PALETTES[book.coverStyle] || COVER_STYLE_PALETTES.indigo;
            const prog = progressMap[book.id];
            const isBookmarked = Boolean(prog?.isBookmarked);
            const hasCoverImage = Boolean(book.coverImageUrl && !brokenCoverIds[book.id]);
            const canDelete = Boolean(
              !book.isCurated &&
                currentUser &&
                (book.uploaderId === currentUser.uid || isAdmin)
            );
            const hasLiked = Boolean(
              currentUser && Array.isArray(book.likedBy) && book.likedBy.includes(currentUser.uid)
            );

            return (
              <article
                key={book.id}
                className="group rounded-2xl bg-white dark:bg-[#111726] border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col transition-colors hover:border-slate-300 dark:hover:border-slate-700"
              >
                {/* Book Cover Stage (3:4 editorial ratio capped cleanly for balanced rows) */}
                <button
                  type="button"
                  onClick={() => handleOpenBook(book)}
                  className="relative w-full aspect-[4/3] overflow-hidden text-left cursor-pointer bg-slate-900"
                >
                  {hasCoverImage ? (
                    <>
                      <img
                        src={book.coverImageUrl}
                        alt={`Cover artwork for ${book.title}`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenCoverIds((prev) => ({ ...prev, [book.id]: true }))
                        }
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                      <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                        <p className="text-[11px] font-medium text-white/80">
                          {CATEGORY_LABELS[book.category]} · {book.language}
                        </p>
                        <h3 className="text-base font-bold leading-snug line-clamp-2 mt-0.5">
                          {book.title}
                        </h3>
                      </div>
                    </>
                  ) : (
                    <div
                      className={`w-full h-full bg-gradient-to-br ${palette.bg} p-5 flex flex-col justify-between relative`}
                    >
                      {/* Subtle architectural book spine hairline */}
                      <div className="absolute inset-y-0 left-3.5 w-px bg-white/15" />
                      <div className="pl-3 flex items-center justify-between text-[11px] text-white/75">
                        <span>{CATEGORY_LABELS[book.category]}</span>
                        <span>{book.language}</span>
                      </div>
                      <div className="pl-3 space-y-1.5">
                        <h3 className="text-lg font-serif font-bold text-white leading-snug line-clamp-3">
                          {book.title}
                        </h3>
                        <p className={`text-xs font-medium ${palette.accent} truncate`}>
                          {book.authorName}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Reading Progress Hairline */}
                  {prog && prog.progressPercent > 0 && (
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${prog.progressPercent}%` }}
                      />
                    </div>
                  )}
                </button>

                {/* Book Editorial Details — Zero-Pill Clean Typography */}
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{book.authorName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{book.chapters.length} chapters</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {book.readTimeMinutes} min
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                      {book.title}
                    </h3>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                      {book.description}
                    </p>
                  </div>

                  {/* Card Action Bar */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenBook(book)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>{prog && prog.progressPercent > 0 ? 'Continue' : 'Read Now'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    <div className="flex items-center gap-1">
                      {!book.isCurated && (
                        <button
                          type="button"
                          onClick={() => handleToggleLike(book)}
                          className={`min-h-[38px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer tabular-nums ${
                            hasLiked
                              ? 'text-[#DC143C] bg-rose-50 dark:bg-rose-950/30'
                              : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                          title="Recommend book"
                        >
                          <Heart className={`w-4 h-4 ${hasLiked ? 'fill-current' : ''}`} />
                          <span>{book.likesCount || 0}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(book)}
                        className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                          isBookmarked
                            ? 'text-[#DC143C] bg-rose-50 dark:bg-rose-950/30'
                            : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                        title={isBookmarked ? 'Remove from My Shelf' : 'Save to My Shelf'}
                        aria-label={isBookmarked ? 'Remove from shelf' : 'Bookmark book'}
                      >
                        {isBookmarked ? (
                          <BookmarkCheck className="w-4 h-4" />
                        ) : (
                          <Bookmark className="w-4 h-4" />
                        )}
                      </button>

                      {canDelete && (
                        <button
                          type="button"
                          disabled={deletingId === book.id}
                          onClick={() => handleDeleteCommunityBook(book)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer disabled:opacity-40"
                          title="Delete your published book"
                          aria-label="Delete book"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Subtle Ad Placement consistent with Patro & News */}
      {bannerAd && onWatchRewardedAd && (
        <SponsoredAdCard
          ad={bannerAd}
          alreadyEarnedToday={alreadyEarnedToday}
          onWatchRewardedAd={onWatchRewardedAd}
        />
      )}
      <GoogleAdSenseUnit placement="banner" />

      {/* Distraction-Free In-App Reader */}
      {activeBook && (
        <BookReaderModal
          book={activeBook}
          progress={progressMap[activeBook.id]}
          onClose={() => setActiveBook(null)}
          onUpdateProgress={handleUpdateProgress}
          onToggleBookmark={handleToggleBookmark}
          onSavePersonalNote={handleSavePersonalNote}
        />
      )}

      {/* Publish Community Book / Notes Modal */}
      {showPublishModal && (
        <PublishBookModal
          onClose={() => setShowPublishModal(false)}
          onPublished={() => {
            setSelectedFilter('all');
          }}
        />
      )}
    </div>
  );
};
