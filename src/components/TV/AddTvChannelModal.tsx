import React, { useState } from 'react';
import { X, Tv, Link2, AlertTriangle, Plus } from 'lucide-react';
import {
  TV_CATEGORIES,
  addCommunityTvChannel,
  detectTvStreamType,
} from '../../services/tvService';
import { TvCategory, TvChannel, TvStreamType } from '../../types';

interface AddTvChannelModalProps {
  isOpen: boolean;
  onClose: () => void;
  uploaderId: string;
  uploaderName: string;
  onAdded?: (channel: TvChannel) => void;
}

const REGION_PRESETS = [
  { country: 'Nepal', code: 'NP', lang: 'Nepali' },
  { country: 'India', code: 'IN', lang: 'Hindi' },
  { country: 'International', code: 'INT', lang: 'English' },
  { country: 'United Kingdom', code: 'GB', lang: 'English' },
  { country: 'United States', code: 'US', lang: 'English' },
];

export const AddTvChannelModal: React.FC<AddTvChannelModalProps> = ({
  isOpen,
  onClose,
  uploaderId,
  uploaderName,
  onAdded,
}) => {
  const [name, setName] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [streamType, setStreamType] = useState<TvStreamType>('hls');
  const [category, setCategory] = useState<TvCategory>('News');
  const [regionIdx, setRegionIdx] = useState(0);
  const [quality, setQuality] = useState('1080p HD');
  const [logoUrl, setLogoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleUrlChange = (value: string) => {
    setStreamUrl(value);
    if (value.trim().length > 8) {
      setStreamType(detectTvStreamType(value));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const region = REGION_PRESETS[regionIdx] || REGION_PRESETS[0];

    setSubmitting(true);
    try {
      const added = await addCommunityTvChannel({
        name,
        streamUrl,
        streamType,
        category,
        country: region.country,
        countryCode: region.code,
        language: region.lang,
        quality,
        logoUrl: logoUrl.trim() || undefined,
        description: description.trim() || undefined,
        uploaderId,
        uploaderName,
      });

      setName('');
      setStreamUrl('');
      setLogoUrl('');
      setDescription('');
      onAdded?.(added);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to add TV channel right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-tv-channel-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800/90">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#003893]/10 dark:bg-blue-500/15 text-[#003893] dark:text-blue-400 flex items-center justify-center shrink-0">
              <Tv className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3
                id="add-tv-channel-title"
                className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white truncate"
              >
                Add Live TV Channel
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Share a Nepali or global HLS (.m3u8) or YouTube Live TV stream
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 px-3.5 py-2.5 text-xs font-semibold text-[#DC143C] dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="tv-channel-name"
              className="text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              Channel Name *
            </label>
            <input
              id="tv-channel-name"
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Nepal Television HD, News24 Nepal, AP1 HD..."
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 focus:border-[#003893] text-sm font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tv-channel-url"
              className="text-xs font-bold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5"
            >
              <Link2 className="w-3.5 h-3.5 text-[#003893] dark:text-blue-400" />
              <span>Live Stream URL (.m3u8, YouTube Live, or MP4) *</span>
            </label>
            <input
              id="tv-channel-url"
              type="url"
              required
              maxLength={1000}
              value={streamUrl}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder="https://.../playlist.m3u8 or https://www.youtube.com/watch?v=..."
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 focus:border-[#003893] text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="tv-stream-type"
                className="text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Stream Type
              </label>
              <select
                id="tv-stream-type"
                value={streamType}
                onChange={(e) => setStreamType(e.target.value as TvStreamType)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
              >
                <option value="hls">HLS (.m3u8)</option>
                <option value="youtube">YouTube Live</option>
                <option value="video">Direct Video</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="tv-category"
                className="text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Category
              </label>
              <select
                id="tv-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TvCategory)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
              >
                {TV_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="tv-region"
                className="text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Country / Region
              </label>
              <select
                id="tv-region"
                value={regionIdx}
                onChange={(e) => setRegionIdx(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
              >
                {REGION_PRESETS.map((r, idx) => (
                  <option key={r.country} value={idx}>
                    {r.country}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="tv-quality"
                className="text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Broadcast Quality
              </label>
              <select
                id="tv-quality"
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
              >
                <option value="4K UHD">4K UHD</option>
                <option value="1080p HD">1080p HD</option>
                <option value="720p HD">720p HD</option>
                <option value="SD">SD</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="tv-logo"
                className="text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Channel Logo URL (Optional)
              </label>
              <input
                id="tv-logo"
                type="url"
                maxLength={1000}
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://.../logo.png"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tv-desc"
              className="text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              Short Description (Optional)
            </label>
            <input
              id="tv-desc"
              type="text"
              maxLength={240}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Live 24/7 Nepali news, debates & weather bulletins"
              className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#171E30] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/90">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#DC143C] hover:bg-[#b81031] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>{submitting ? 'Adding...' : 'Add & Watch Channel'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
