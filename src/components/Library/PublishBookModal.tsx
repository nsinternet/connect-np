import React, { useRef, useState } from 'react';
import { X, Plus, Trash2, Upload, BookPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  COVER_STYLE_PALETTES,
  LIBRARY_CATEGORIES,
} from '../../data/elibraryCatalog';
import { publishLibraryBook } from '../../services/libraryService';
import {
  LibraryBookCategory,
  LibraryBookChapter,
  LibraryCoverStyle,
} from '../../types';

interface PublishBookModalProps {
  onClose: () => void;
  onPublished: (bookId: string) => void;
}

export const PublishBookModal: React.FC<PublishBookModalProps> = ({
  onClose,
  onPublished,
}) => {
  const { userProfile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [authorName, setAuthorName] = useState(userProfile?.fullName || '');
  const [category, setCategory] = useState<LibraryBookCategory>('exam_prep');
  const [language, setLanguage] = useState<'English' | 'Nepali' | 'Bilingual'>('Bilingual');
  const [coverStyle, setCoverStyle] = useState<LibraryCoverStyle>('indigo');
  const [description, setDescription] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [chapters, setChapters] = useState<LibraryBookChapter[]>([
    { title: 'Chapter 1: Introduction', content: '' },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleImportTextFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (!text.trim()) return;

      // Auto-populate title from filename if empty
      if (!title.trim()) {
        setTitle(file.name.replace(/\.(txt|md)$/i, '').replace(/[_-]+/g, ' ').slice(0, 140));
      }

      // Split Markdown headings (# or ##) into chapters if present
      const sections = text.split(/\n(?=#{1,2}\s+)/).filter((s) => s.trim().length > 0);
      if (sections.length > 1) {
        const parsed: LibraryBookChapter[] = sections.slice(0, 20).map((sec, idx) => {
          const lines = sec.trim().split('\n');
          const heading = lines[0].replace(/^#{1,3}\s*/, '').trim();
          const body = lines.slice(1).join('\n').trim();
          return {
            title: heading || `Chapter ${idx + 1}`,
            content: body || sec.trim(),
          };
        });
        setChapters(parsed);
      } else {
        setChapters((prev) => {
          const next = [...prev];
          next[0] = {
            title: next[0]?.title || 'Chapter 1',
            content: text.trim().slice(0, 20000),
          };
          return next;
        });
      }
      setError(null);
    } catch {
      setError('Could not read the selected file. Please use a .txt or .md file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddChapter = () => {
    if (chapters.length >= 20) return;
    setChapters((prev) => [
      ...prev,
      { title: `Chapter ${prev.length + 1}`, content: '' },
    ]);
  };

  const handleRemoveChapter = (index: number) => {
    if (chapters.length <= 1) return;
    setChapters((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleChapterChange = (
    index: number,
    field: 'title' | 'content',
    value: string
  ) => {
    setChapters((prev) =>
      prev.map((ch, idx) => (idx === index ? { ...ch, [field]: value } : ch))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;

    if (!title.trim()) {
      setError('Please enter a book or study guide title.');
      return;
    }
    if (!description.trim()) {
      setError('Please add a brief summary so readers know what this book covers.');
      return;
    }
    const validChapters = chapters.filter((ch) => ch.content.trim().length > 0);
    if (validChapters.length === 0) {
      setError('Please write or import content for at least one chapter.');
      return;
    }
    if (resourceUrl.trim() && !/^https?:\/\//i.test(resourceUrl.trim())) {
      setError('External resource link must start with https:// or http://');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const bookId = await publishLibraryBook({
        uploader: userProfile,
        title,
        subtitle,
        authorName: authorName || userProfile.fullName,
        category,
        language,
        description,
        coverStyle,
        resourceUrl: resourceUrl.trim() || undefined,
        chapters: validChapters,
      });
      onPublished(bookId);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not publish right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Publish to E-Library"
    >
      <div className="w-full max-w-2xl max-h-[92vh] bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookPlus className="w-5 h-5 text-[#003893] dark:text-blue-400" />
              Publish to E-Library
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Share study notes, guides, poems, or e-books with the CONNECT NEPAL community.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Quick File Import */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            <div className="text-xs">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                Have notes ready on your device?
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Import a .txt or .md file — Markdown headings auto-split into chapters.
              </p>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                onChange={handleImportTextFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Import .txt / .md
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Book or Study Guide Title *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Grade 12 Organic Chemistry Revision Notes"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Subtitle (optional)
              </label>
              <input
                type="text"
                maxLength={220}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Short one-line overview"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Author Name *
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as LibraryBookCategory)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
              >
                {LIBRARY_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label} ({cat.nepaliLabel})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Language
              </label>
              <select
                value={language}
                onChange={(e) =>
                  setLanguage(e.target.value as 'English' | 'Nepali' | 'Bilingual')
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
              >
                <option value="Bilingual">Bilingual (Nepali + English)</option>
                <option value="Nepali">Nepali (नेपाली)</option>
                <option value="English">English</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Cover Edition Palette
              </label>
              <div className="flex items-center gap-2 pt-1">
                {(Object.keys(COVER_STYLE_PALETTES) as LibraryCoverStyle[]).map((styleKey) => (
                  <button
                    key={styleKey}
                    type="button"
                    onClick={() => setCoverStyle(styleKey)}
                    title={COVER_STYLE_PALETTES[styleKey].label}
                    className={`w-8 h-8 rounded-lg bg-gradient-to-br ${COVER_STYLE_PALETTES[styleKey].bg} cursor-pointer transition-transform ${
                      coverStyle === styleKey
                        ? 'ring-2 ring-offset-2 ring-[#003893] dark:ring-offset-slate-900 scale-105'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Description *
            </label>
            <textarea
              required
              rows={2}
              maxLength={1200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe what readers will learn or enjoy..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              External PDF / Reference URL (optional)
            </label>
            <input
              type="url"
              maxLength={1000}
              value={resourceUrl}
              onChange={(e) => setResourceUrl(e.target.value)}
              placeholder="https://example.com/study-guide.pdf"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
            />
          </div>

          {/* Chapters Editor */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Chapters ({chapters.length})
              </span>
              <button
                type="button"
                onClick={handleAddChapter}
                disabled={chapters.length >= 20}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Chapter
              </button>
            </div>

            {chapters.map((ch, idx) => (
              <div
                key={`edit-ch-${idx}`}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={ch.title}
                    maxLength={140}
                    onChange={(e) => handleChapterChange(idx, 'title', e.target.value)}
                    placeholder={`Chapter ${idx + 1} title`}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
                  />
                  {chapters.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveChapter(idx)}
                      className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg cursor-pointer"
                      aria-label="Remove chapter"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <textarea
                  rows={5}
                  value={ch.content}
                  onChange={(e) => handleChapterChange(idx, 'content', e.target.value)}
                  placeholder="Write or paste chapter text here..."
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#003893]"
                />
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Publishing...' : 'Publish Book'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
