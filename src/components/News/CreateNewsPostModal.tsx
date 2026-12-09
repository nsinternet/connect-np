import React, { useRef, useState } from 'react';
import {
  X,
  Newspaper,
  Image as ImageIcon,
  Link2,
  MapPin,
  AlertTriangle,
  Upload,
  Trash2,
  Send,
} from 'lucide-react';
import {
  NEPAL_CITIES,
  NEPAL_NEWS_TOPICS,
  createNewsPost,
} from '../../services/newsService';
import { NewsPost } from '../../types';
import { isImageFile } from '../../services/storageService';

interface CreateNewsPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  authorId: string;
  authorName: string;
  authorPhotoURL?: string;
  defaultCity?: string;
  defaultLanguage?: 'np' | 'en';
  onPublished?: (post: NewsPost) => void;
}

const POST_CITIES = NEPAL_CITIES.filter((c) => c !== 'All Nepal');

async function compressNewsPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxWidth = 960;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetWidth = Math.max(1, Math.round(img.width * scale));
        const targetHeight = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image in browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        let quality = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 310000 && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (dataUrl.length > 340000) {
          reject(new Error('Image is still too large. Please pick a smaller photo.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const CreateNewsPostModal: React.FC<CreateNewsPostModalProps> = ({
  isOpen,
  onClose,
  authorId,
  authorName,
  authorPhotoURL,
  defaultCity,
  defaultLanguage = 'np',
  onPublished,
}) => {
  const initialCity =
    defaultCity && defaultCity !== 'All Nepal' ? defaultCity : 'Kathmandu';

  const [language, setLanguage] = useState<'np' | 'en'>(defaultLanguage);
  const [headline, setHeadline] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<string>('Top Stories');
  const [location, setLocation] = useState<string>(initialCity);
  const [customLocation, setCustomLocation] = useState('');
  const [sourceName, setSourceName] = useState<string>(authorName || 'Connect Nepal Reporter');
  const [sourceUrl, setSourceUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isBreaking, setIsBreaking] = useState(false);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const isNp = language === 'np';

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isImageFile(file)) {
      setError('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    setError(null);
    setUploadingPhoto(true);
    try {
      const compressed = await compressNewsPhoto(file);
      setImageUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not attach photo.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const resetForm = () => {
    setHeadline('');
    setContent('');
    setCategory('Top Stories');
    setLocation(initialCity);
    setCustomLocation('');
    setSourceName(authorName || 'Connect Nepal Reporter');
    setSourceUrl('');
    setImageUrl('');
    setIsBreaking(false);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedHeadline = headline.trim();
    const trimmedContent = content.trim();
    const resolvedLocation =
      location === '__custom__'
        ? customLocation.trim() || 'Nepal'
        : location;

    if (trimmedHeadline.length < 5) {
      setError(
        isNp
          ? 'कृपया कम्तीमा ५ अक्षरको समाचार शीर्षक लेख्नुहोस्।'
          : 'Please enter a headline (at least 5 characters).'
      );
      return;
    }
    if (trimmedContent.length < 15) {
      setError(
        isNp
          ? 'कृपया विस्तृत समाचार सामग्री लेख्नुहोस्।'
          : 'Please write the news story details (at least 15 characters).'
      );
      return;
    }

    const cleanSourceUrl = sourceUrl.trim();
    if (cleanSourceUrl && !/^https?:\/\//i.test(cleanSourceUrl)) {
      setError('Reference link must start with https:// or http://');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createNewsPost({
        headline: trimmedHeadline,
        content: trimmedContent,
        category,
        location: resolvedLocation,
        language,
        sourceName: sourceName.trim() || authorName,
        sourceUrl: cleanSourceUrl || undefined,
        imageUrl: imageUrl.trim() || undefined,
        isBreaking,
        authorId,
        authorName,
        authorPhotoURL,
      });
      resetForm();
      onPublished?.(created);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not publish news post. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-news-post-title"
    >
      <div className="w-full max-w-xl bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800/90">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#DC143C]/10 dark:bg-rose-500/15 text-[#DC143C] dark:text-rose-400 flex items-center justify-center shrink-0">
              <Newspaper className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3
                id="create-news-post-title"
                className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white truncate"
              >
                {isNp ? 'नेपाली समाचार पोस्ट गर्नुहोस्' : 'Post Nepali News'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {isNp
                  ? 'स्थानीय तथा राष्ट्रिय समाचार सिधै नेपाल न्युज पेजमा प्रकाशित गर्नुहोस्'
                  : 'Publish local or national Nepal news directly to the Nepal News desk'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close news composer"
            className="p-2 min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 px-3.5 py-2.5 text-xs font-semibold text-[#DC143C] dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Language & Breaking Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-[#182034] p-0.5 border border-slate-200/80 dark:border-slate-700/80"
              role="group"
              aria-label="News post language"
            >
              <button
                type="button"
                onClick={() => setLanguage('np')}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  language === 'np'
                    ? 'bg-white dark:bg-[#DC143C] text-[#DC143C] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                नेपाली समाचार
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  language === 'en'
                    ? 'bg-white dark:bg-[#003893] text-[#003893] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                English News
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer select-none min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#182034]">
              <input
                type="checkbox"
                checked={isBreaking}
                onChange={(e) => setIsBreaking(e.target.checked)}
                className="w-4 h-4 accent-[#DC143C] rounded cursor-pointer"
              />
              <span className={isBreaking ? 'text-[#DC143C] dark:text-rose-400' : ''}>
                {isNp ? 'ताजा खबर (Breaking)' : 'Mark as Breaking News'}
              </span>
            </label>
          </div>

          {/* Headline */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="news-post-headline"
                className="text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                {isNp ? 'समाचार शीर्षक *' : 'News Headline *'}
              </label>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {headline.length}/200
              </span>
            </div>
            <input
              id="news-post-headline"
              type="text"
              maxLength={200}
              required
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder={
                isNp
                  ? 'उदाहरण: काठमाडौँमा नयाँ प्रविधि सम्मेलन सुरु, हजारौँ युवाको सहभागिता...'
                  : 'e.g. Pokhara hosts international paragliding championship this week...'
              }
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 focus:border-[#003893] dark:focus:border-blue-500 text-sm font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
            />
          </div>

          {/* Full News Story */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="news-post-content"
                className="text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                {isNp ? 'विस्तृत समाचार *' : 'Full News Story *'}
              </label>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {content.length}/4000
              </span>
            </div>
            <textarea
              id="news-post-content"
              rows={5}
              maxLength={4000}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                isNp
                  ? 'यहाँ पूरा समाचार लेख्नुहोस् — के भयो, कहाँ भयो, र मुख्य विवरणहरू...'
                  : 'Write the full news report here — key facts, location details, and context...'
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 focus:border-[#003893] dark:focus:border-blue-500 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none resize-y leading-relaxed"
            />
          </div>

          {/* Category & Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="news-post-category"
                className="text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                {isNp ? 'श्रेणी (Category)' : 'Category'}
              </label>
              <select
                id="news-post-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 focus:border-[#003893] text-xs sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none"
              >
                {NEPAL_NEWS_TOPICS.map((topic) => (
                  <option key={topic} value={topic}>
                    {topic}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="news-post-location"
                className="text-xs font-bold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1"
              >
                <MapPin className="w-3.5 h-3.5 text-[#DC143C] dark:text-rose-400" />
                <span>{isNp ? 'जिल्ला / शहर' : 'City / District'}</span>
              </label>
              <select
                id="news-post-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 focus:border-[#003893] text-xs sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none"
              >
                <option value="Nepal">Nepal (National)</option>
                {POST_CITIES.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
                <option value="__custom__">Other District / Town...</option>
              </select>
            </div>
          </div>

          {location === '__custom__' && (
            <div className="space-y-1.5">
              <label
                htmlFor="news-post-custom-location"
                className="text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                {isNp ? 'ठाउँको नाम लेख्नुहोस्' : 'Enter Town / District Name'}
              </label>
              <input
                id="news-post-custom-location"
                type="text"
                maxLength={80}
                value={customLocation}
                onChange={(e) => setCustomLocation(e.target.value)}
                placeholder="e.g. Janakpur, Hetauda, Ilam, Jumla..."
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 focus:border-[#003893] text-sm text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
          )}

          {/* Photo Attachment */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#003893] dark:text-blue-400" />
                <span>{isNp ? 'समाचार फोटो (ऐच्छिक)' : 'News Photo (Optional)'}</span>
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-100 dark:bg-[#182034] hover:bg-slate-200/80 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingPhoto
                    ? 'Processing...'
                    : isNp
                    ? 'फोटो अपलोड'
                    : 'Upload Photo'}
                </span>
              </button>
            </div>

            {imageUrl ? (
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900">
                <img
                  src={imageUrl}
                  alt="News attachment preview"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-52 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  aria-label="Remove news photo"
                  className="absolute top-2.5 right-2.5 p-2 rounded-xl bg-slate-950/75 hover:bg-[#DC143C] text-white transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder={
                  isNp
                    ? 'वा फोटोको URL पेस्ट गर्नुहोस् (https://...)'
                    : 'Or paste an image URL (https://...)'
                }
                className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 focus:border-[#003893] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />
            )}
          </div>

          {/* Reporter Byline & Optional Source Link */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="news-post-source-name"
                className="text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                {isNp ? 'स्रोत / संवाददाता' : 'Source / Reporter Byline'}
              </label>
              <input
                id="news-post-source-name"
                type="text"
                maxLength={100}
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder={authorName}
                className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 focus:border-[#003893] text-xs text-slate-900 dark:text-white focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="news-post-source-url"
                className="text-xs font-bold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1"
              >
                <Link2 className="w-3.5 h-3.5 text-slate-400" />
                <span>{isNp ? 'सन्दर्भ लिङ्क (ऐच्छिक)' : 'Source Link (Optional)'}</span>
              </label>
              <input
                id="news-post-source-url"
                type="url"
                maxLength={1000}
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://..."
                className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 focus:border-[#003893] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/90">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {isNp ? 'रद्द गर्नुहोस्' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingPhoto}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#DC143C] hover:bg-[#b81031] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 shadow-sm"
            >
              <Send className="w-4 h-4" />
              <span>
                {submitting
                  ? isNp
                    ? 'प्रकाशित हुँदैछ...'
                    : 'Publishing...'
                  : isNp
                  ? 'समाचार प्रकाशित गर्नुहोस्'
                  : 'Publish News'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
