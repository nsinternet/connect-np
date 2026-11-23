import React, { useEffect, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  BookmarkCheck,
  List,
  NotebookPen,
  Download,
  ExternalLink,
  Minus,
  Plus,
  Check,
  BookOpen,
} from 'lucide-react';
import { LibraryBook, LibraryProgress } from '../../types';

interface BookReaderModalProps {
  book: LibraryBook;
  progress?: LibraryProgress;
  onClose: () => void;
  onUpdateProgress: (
    book: LibraryBook,
    chapterIndex: number,
    progressPercent: number
  ) => void;
  onToggleBookmark: (book: LibraryBook) => void;
  onSavePersonalNote: (book: LibraryBook, note: string) => Promise<void>;
}

type ReaderTheme = 'light' | 'sepia' | 'dark';

export const BookReaderModal: React.FC<BookReaderModalProps> = ({
  book,
  progress,
  onClose,
  onUpdateProgress,
  onToggleBookmark,
  onSavePersonalNote,
}) => {
  const totalChapters = Math.max(1, book.chapters.length);
  const initialChapter = Math.min(
    totalChapters - 1,
    Math.max(0, progress?.currentChapterIndex ?? 0)
  );

  const [chapterIndex, setChapterIndex] = useState(initialChapter);
  const [theme, setTheme] = useState<ReaderTheme>('sepia');
  const [fontSize, setFontSize] = useState(17);
  const [useSerif, setUseSerif] = useState(true);
  const [showToc, setShowToc] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [noteDraft, setNoteDraft] = useState(progress?.personalNote || '');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);

  const currentChapter = book.chapters[chapterIndex] || book.chapters[0];
  const progressPercent = Math.round(((chapterIndex + 1) / totalChapters) * 100);
  const isBookmarked = Boolean(progress?.isBookmarked);

  // Persist reading progress whenever chapter changes
  useEffect(() => {
    onUpdateProgress(book, chapterIndex, progressPercent);
  }, [book.id, chapterIndex]);

  // Keyboard shortcuts for smooth reading
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) {
        return;
      }
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && chapterIndex < totalChapters - 1) {
        setChapterIndex((prev) => prev + 1);
      } else if (e.key === 'ArrowLeft' && chapterIndex > 0) {
        setChapterIndex((prev) => prev - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chapterIndex, totalChapters, onClose]);

  const handleSaveNote = async () => {
    setSavingNote(true);
    setNoteSaved(false);
    try {
      await onSavePersonalNote(book, noteDraft);
      setNoteSaved(true);
      setTimeout(() => setNoteSaved(false), 2000);
    } finally {
      setSavingNote(false);
    }
  };

  const handleDownloadOffline = () => {
    const lines = [
      book.title,
      book.subtitle ? book.subtitle : '',
      `Author: ${book.authorName}`,
      `Language: ${book.language}`,
      '='.repeat(48),
      '',
      ...book.chapters.flatMap((ch, idx) => [
        `${idx + 1}. ${ch.title}`,
        '-'.repeat(32),
        ch.content,
        '',
        '',
      ]),
    ].filter((l) => l !== undefined);

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${book.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const themeClasses: Record<
    ReaderTheme,
    {
      shell: string;
      header: string;
      panel: string;
      bodyText: string;
      mutedText: string;
      divider: string;
    }
  > = {
    light: {
      shell: 'bg-[#FAFBFD] text-slate-900',
      header: 'bg-white/95 border-slate-200',
      panel: 'bg-white border-slate-200',
      bodyText: 'text-slate-800',
      mutedText: 'text-slate-500',
      divider: 'border-slate-200',
    },
    sepia: {
      shell: 'bg-[#F6EFE2] text-[#2A2118]',
      header: 'bg-[#EFE6D5]/95 border-[#DFD2BC]',
      panel: 'bg-[#FBF6EC] border-[#DFD2BC]',
      bodyText: 'text-[#31261C]',
      mutedText: 'text-[#73614E]',
      divider: 'border-[#DFD2BC]',
    },
    dark: {
      shell: 'bg-[#0B101C] text-slate-100',
      header: 'bg-[#101726]/95 border-slate-800',
      panel: 'bg-[#131B2E] border-slate-800',
      bodyText: 'text-slate-200',
      mutedText: 'text-slate-400',
      divider: 'border-slate-800',
    },
  };

  const t = themeClasses[theme];

  return (
    <div
      className={`fixed inset-0 z-[70] flex flex-col ${t.shell} transition-colors duration-200`}
      role="dialog"
      aria-modal="true"
      aria-label={`Reading ${book.title}`}
    >
      {/* Top Reader Toolbar */}
      <header
        className={`shrink-0 border-b ${t.header} backdrop-blur-md px-3 sm:px-6 h-14 flex items-center justify-between gap-3`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Close reader"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-sm font-bold truncate leading-tight">{book.title}</h2>
            <p className={`text-[11px] truncate ${t.mutedText}`}>
              {book.authorName} · Chapter {chapterIndex + 1} of {totalChapters}
            </p>
          </div>
        </div>

        {/* Reading Controls */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Paper Theme Switcher */}
          <div className="hidden sm:flex items-center rounded-lg border border-current/15 p-0.5 text-[11px] font-semibold">
            {(['light', 'sepia', 'dark'] as ReaderTheme[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTheme(mode)}
                className={`px-2 py-1 rounded-md capitalize transition-colors cursor-pointer ${
                  theme === mode
                    ? 'bg-[#003893] text-white'
                    : 'opacity-70 hover:opacity-100'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {/* Font Size */}
          <div className="hidden md:flex items-center rounded-lg border border-current/15">
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(14, s - 1))}
              className="p-1.5 hover:bg-black/5 transition-colors cursor-pointer"
              aria-label="Decrease font size"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-mono tabular-nums">{fontSize}</span>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(24, s + 1))}
              className="p-1.5 hover:bg-black/5 transition-colors cursor-pointer"
              aria-label="Increase font size"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Serif / Sans */}
          <button
            type="button"
            onClick={() => setUseSerif((v) => !v)}
            className="hidden sm:inline-flex min-h-[36px] px-2.5 items-center rounded-lg border border-current/15 text-xs font-semibold hover:bg-black/5 transition-colors cursor-pointer"
            title="Switch serif or sans-serif typeface"
          >
            {useSerif ? 'Serif' : 'Sans'}
          </button>

          {/* Table of Contents */}
          <button
            type="button"
            onClick={() => {
              setShowToc((v) => !v);
              setShowNotes(false);
            }}
            className={`min-h-[38px] px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              showToc ? 'bg-[#003893] text-white' : 'hover:bg-black/5'
            }`}
            title="Table of contents"
          >
            <List className="w-4 h-4" />
            <span className="hidden lg:inline">Chapters</span>
          </button>

          {/* Study Notes */}
          <button
            type="button"
            onClick={() => {
              setShowNotes((v) => !v);
              setShowToc(false);
            }}
            className={`min-h-[38px] px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              showNotes ? 'bg-[#003893] text-white' : 'hover:bg-black/5'
            }`}
            title="Personal study notes"
          >
            <NotebookPen className="w-4 h-4" />
            <span className="hidden lg:inline">Notes</span>
          </button>

          {/* Bookmark */}
          <button
            type="button"
            onClick={() => onToggleBookmark(book)}
            className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
              isBookmarked ? 'text-[#DC143C] bg-[#DC143C]/10' : 'hover:bg-black/5'
            }`}
            title={isBookmarked ? 'Remove from My Shelf' : 'Save to My Shelf'}
          >
            {isBookmarked ? (
              <BookmarkCheck className="w-4 h-4" />
            ) : (
              <Bookmark className="w-4 h-4" />
            )}
          </button>

          {/* Offline Download */}
          <button
            type="button"
            onClick={handleDownloadOffline}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-black/5 transition-colors cursor-pointer"
            title="Download offline copy (.txt)"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Thin Progress Track */}
      <div className="h-1 w-full bg-current/10 shrink-0">
        <div
          className="h-full bg-gradient-to-r from-[#003893] to-[#DC143C] transition-all duration-200"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Main Reader Body + Optional Side Drawer */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Table of Contents Drawer */}
        {showToc && (
          <aside
            className={`w-72 sm:w-80 shrink-0 border-r ${t.panel} overflow-y-auto p-4 space-y-2 z-20 absolute inset-y-0 left-0 md:static shadow-xl md:shadow-none`}
          >
            <div className="flex items-center justify-between pb-2 border-b border-current/10">
              <span className="text-xs font-bold tracking-wide">Table of Contents</span>
              <button
                type="button"
                onClick={() => setShowToc(false)}
                className="p-1 rounded-lg hover:bg-black/5 md:hidden cursor-pointer"
                aria-label="Close chapters"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1">
              {book.chapters.map((ch, idx) => (
                <button
                  key={`${book.id}-ch-${idx}`}
                  type="button"
                  onClick={() => {
                    setChapterIndex(idx);
                    setShowToc(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    idx === chapterIndex
                      ? 'bg-[#003893] text-white font-semibold'
                      : 'hover:bg-black/5'
                  }`}
                >
                  <span className="tabular-nums opacity-70 mr-1.5">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  {ch.title}
                </button>
              ))}
            </div>

            {book.resourceUrl && (
              <div className="pt-4 mt-4 border-t border-current/10">
                <a
                  href={book.resourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-current/20 text-xs font-semibold hover:bg-black/5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open External Resource
                </a>
              </div>
            )}
          </aside>
        )}

        {/* Reading Canvas */}
        <article className="flex-1 overflow-y-auto px-5 sm:px-10 py-8 sm:py-12">
          <div className="max-w-2xl mx-auto">
            {/* Mobile Appearance Controls */}
            <div className="sm:hidden flex items-center justify-between gap-2 pb-5 mb-6 border-b border-current/10">
              <div className="flex items-center gap-1">
                {(['light', 'sepia', 'dark'] as ReaderTheme[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTheme(mode)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                      theme === mode
                        ? 'bg-[#003893] text-white'
                        : 'border border-current/15 opacity-75'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFontSize((s) => Math.max(14, s - 1))}
                  className="px-2 py-1 rounded-lg border border-current/15 text-xs font-bold cursor-pointer"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => setFontSize((s) => Math.min(24, s + 1))}
                  className="px-2 py-1 rounded-lg border border-current/15 text-xs font-bold cursor-pointer"
                >
                  A+
                </button>
              </div>
            </div>

            <div className={`text-xs font-medium mb-2 ${t.mutedText}`}>
              Chapter {chapterIndex + 1} of {totalChapters} · {book.language} ·{' '}
              <span className="tabular-nums">{progressPercent}% complete</span>
            </div>

            <h1
              className={`text-2xl sm:text-3xl font-bold tracking-tight leading-snug mb-6 [text-wrap:balance] ${
                useSerif ? 'font-serif' : ''
              }`}
            >
              {currentChapter?.title}
            </h1>

            <div
              className={`${t.bodyText} ${
                useSerif ? 'font-serif' : 'font-sans'
              } leading-[1.82] space-y-5 whitespace-pre-line`}
              style={{ fontSize: `${fontSize}px` }}
            >
              {currentChapter?.content}
            </div>

            {book.resourceUrl && (
              <div className={`mt-10 pt-6 border-t ${t.divider} flex items-center justify-between gap-4`}>
                <div>
                  <p className="text-sm font-semibold">Attached Reference / PDF Link</p>
                  <p className={`text-xs ${t.mutedText}`}>
                    Opens the external document provided by the author in a new tab.
                  </p>
                </div>
                <a
                  href={book.resourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-[#003893] text-white text-xs font-semibold hover:bg-[#002c73] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Link
                </a>
              </div>
            )}

            {/* Chapter Pagination */}
            <nav
              className={`mt-12 pt-6 border-t ${t.divider} flex items-center justify-between gap-3`}
              aria-label="Chapter navigation"
            >
              <button
                type="button"
                disabled={chapterIndex === 0}
                onClick={() => setChapterIndex((i) => Math.max(0, i - 1))}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-current/20 text-xs sm:text-sm font-semibold flex items-center gap-1.5 disabled:opacity-35 hover:bg-black/5 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>

              <span className={`text-xs font-mono tabular-nums ${t.mutedText}`}>
                {chapterIndex + 1} / {totalChapters}
              </span>

              {chapterIndex < totalChapters - 1 ? (
                <button
                  type="button"
                  onClick={() => setChapterIndex((i) => Math.min(totalChapters - 1, i + 1))}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Next Chapter
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4" />
                  Finish Reading
                </button>
              )}
            </nav>
          </div>
        </article>

        {/* Personal Study Notes Drawer */}
        {showNotes && (
          <aside
            className={`w-80 sm:w-96 shrink-0 border-l ${t.panel} p-4 flex flex-col gap-3 z-20 absolute inset-y-0 right-0 md:static shadow-xl md:shadow-none`}
          >
            <div className="flex items-center justify-between pb-2 border-b border-current/10">
              <div>
                <h3 className="text-sm font-bold">Personal Study Notes</h3>
                <p className={`text-[11px] ${t.mutedText}`}>
                  Private to your account · synced across devices
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNotes(false)}
                className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
                aria-label="Close notes"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <textarea
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value.slice(0, 2000))}
              placeholder="Write key formulas, favorite quotes, or revision notes for this book..."
              className="flex-1 w-full rounded-xl border border-current/15 bg-transparent p-3 text-sm leading-relaxed focus:outline-none focus:border-[#003893] resize-none"
            />

            <div className="flex items-center justify-between gap-2">
              <span className={`text-[11px] font-mono tabular-nums ${t.mutedText}`}>
                {noteDraft.length} / 2000
              </span>
              <button
                type="button"
                disabled={savingNote}
                onClick={handleSaveNote}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                {noteSaved ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Saved
                  </>
                ) : savingNote ? (
                  'Saving...'
                ) : (
                  'Save Note'
                )}
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
