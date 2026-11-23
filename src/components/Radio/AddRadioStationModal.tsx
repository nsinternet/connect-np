import React, { useState } from 'react';
import { X, Radio } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { addCommunityRadioStation } from '../../services/radioService';
import { NepalProvince, RadioStation } from '../../types';

interface AddRadioStationModalProps {
  onClose: () => void;
  onAdded: (station: RadioStation) => void;
}

const PROVINCE_OPTIONS: NepalProvince[] = [
  'Bagmati',
  'Gandaki',
  'Koshi',
  'Madhesh',
  'Lumbini',
  'Karnali',
  'Sudurpashchim',
  'National',
  'International',
];

export const AddRadioStationModal: React.FC<AddRadioStationModalProps> = ({
  onClose,
  onAdded,
}) => {
  const { userProfile } = useAuth();
  const [name, setName] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [frequency, setFrequency] = useState('');
  const [province, setProvince] = useState<NepalProvince>('Bagmati');
  const [city, setCity] = useState('');
  const [genre, setGenre] = useState('Nepali FM');
  const [language, setLanguage] = useState('Nepali');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;

    if (!name.trim()) {
      setError('Please enter the radio station name.');
      return;
    }
    if (!/^https?:\/\//i.test(streamUrl.trim())) {
      setError('Please enter a valid audio stream URL starting with https:// or http://');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await addCommunityRadioStation({
        uploader: userProfile,
        name,
        streamUrl,
        frequency,
        province,
        city,
        genre,
        language,
      });
      onAdded(created);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not add station right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Add custom FM radio station"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#DC143C]" />
              Add FM or Online Radio Station
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Share a local Nepal FM or global live audio stream with everyone.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Station Name *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Radio Lumbini 96.8 FM"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Live Audio Stream URL (MP3 / AAC / Icecast / Shoutcast) *
            </label>
            <input
              type="url"
              required
              maxLength={1000}
              value={streamUrl}
              onChange={(e) => setStreamUrl(e.target.value)}
              placeholder="https://stream.example.com/radio.mp3"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                FM Frequency (optional)
              </label>
              <input
                type="text"
                maxLength={30}
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                placeholder="e.g., 96.8 MHz"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Province / Region
              </label>
              <select
                value={province}
                onChange={(e) => setProvince(e.target.value as NepalProvince)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
              >
                {PROVINCE_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                City (optional)
              </label>
              <input
                type="text"
                maxLength={80}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g., Butwal, Pokhara, Kathmandu"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Genre
              </label>
              <input
                type="text"
                maxLength={60}
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                placeholder="News, Folk, Pop, Talk..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Language
            </label>
            <input
              type="text"
              maxLength={40}
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder="Nepali, English, Hindi, Maithili, Newari..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
            />
          </div>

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
              {submitting ? 'Adding...' : 'Add Station'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
