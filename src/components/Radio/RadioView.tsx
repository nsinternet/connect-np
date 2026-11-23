import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Radio,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Heart,
  Search,
  Globe,
  Clock,
  RefreshCw,
  Plus,
  Trash2,
  Loader2,
  X,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRadio } from '../../context/RadioContext';
import {
  CURATED_NEPAL_FALLBACK_STATIONS,
  NEPAL_PROVINCE_FILTERS,
  WORLD_GENRE_FILTERS,
} from '../../data/nepalRadioFallback';
import {
  deleteCommunityRadioStation,
  fetchRadioDirectory,
  subscribeToCommunityRadioStations,
} from '../../services/radioService';
import { AdCampaign, NepalProvince, RadioStation } from '../../types';
import { AddRadioStationModal } from './AddRadioStationModal';
import { SponsoredAdCard } from '../Ads/SponsoredAdCard';
import { GoogleAdSenseUnit } from '../Ads/GoogleAdSenseUnit';
import radioStudioHero from '../../assets/images/radio_studio_hero_1795161539863.jpg';

interface RadioViewProps {
  embedded?: boolean;
  bannerAd?: AdCampaign;
  alreadyEarnedToday?: boolean;
  onWatchRewardedAd?: (ad: AdCampaign) => void;
}

type RadioScopeTab = 'nepal' | 'world' | 'india' | 'favorites' | 'recent';

function formatSleepCountdown(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const RadioView: React.FC<RadioViewProps> = ({
  embedded = false,
  bannerAd,
  alreadyEarnedToday = false,
  onWatchRewardedAd,
}) => {
  const { currentUser, isAdmin } = useAuth();
  const {
    currentStation,
    status,
    errorMessage,
    volume,
    isMuted,
    sleepTimerRemainingSec,
    favoriteStationIds,
    recentStationIds,
    playStation,
    togglePlayPause,
    playNext,
    playPrevious,
    setVolume,
    toggleMute,
    setSleepTimerMinutes,
    toggleFavorite,
    isFavorite,
  } = useRadio();

  const [scopeTab, setScopeTab] = useState<RadioScopeTab>('nepal');
  const [provinceFilter, setProvinceFilter] = useState<'all' | NepalProvince>('all');
  const [worldGenre, setWorldGenre] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [activeGlobalSearch, setActiveGlobalSearch] = useState('');

  const [nepalStations, setNepalStations] = useState<RadioStation[]>(
    CURATED_NEPAL_FALLBACK_STATIONS
  );
  const [worldStations, setWorldStations] = useState<RadioStation[]>([]);
  const [indiaStations, setIndiaStations] = useState<RadioStation[]>([]);
  const [searchResults, setSearchResults] = useState<RadioStation[] | null>(null);
  const [communityStations, setCommunityStations] = useState<RadioStation[]>([]);

  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [brokenLogoIds, setBrokenLogoIds] = useState<Record<string, boolean>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Subscribe to community-submitted custom stations in Firestore
  useEffect(() => {
    if (!currentUser) return;
    return subscribeToCommunityRadioStations(setCommunityStations);
  }, [currentUser?.uid]);

  // Load live Nepal FM stations on mount
  const loadNepalStations = useCallback(async () => {
    setLoadingDirectory(true);
    setDirectoryError(null);
    try {
      const live = await fetchRadioDirectory({ scope: 'nepal' });
      if (live.length > 0) {
        // Merge curated fallbacks if their stream URL isn't already listed
        const seen = new Set(live.map((s) => s.streamUrl.toLowerCase()));
        const extras = CURATED_NEPAL_FALLBACK_STATIONS.filter(
          (c) => !seen.has(c.streamUrl.toLowerCase())
        );
        setNepalStations([...live, ...extras]);
      }
    } catch {
      setDirectoryError('Live directory is temporarily slow — showing curated Nepal FM stations.');
    } finally {
      setLoadingDirectory(false);
    }
  }, []);

  const loadWorldStations = useCallback(async (tag: string) => {
    setLoadingDirectory(true);
    setDirectoryError(null);
    try {
      const live = await fetchRadioDirectory({ scope: 'world', tag });
      setWorldStations(live);
    } catch {
      setDirectoryError('Could not load global stations right now. Please tap Refresh.');
    } finally {
      setLoadingDirectory(false);
    }
  }, []);

  const loadIndiaStations = useCallback(async () => {
    setLoadingDirectory(true);
    setDirectoryError(null);
    try {
      const live = await fetchRadioDirectory({ scope: 'india' });
      setIndiaStations(live);
    } catch {
      setDirectoryError('Could not load India & Hindi stations right now.');
    } finally {
      setLoadingDirectory(false);
    }
  }, []);

  useEffect(() => {
    loadNepalStations();
  }, [loadNepalStations]);

  useEffect(() => {
    if (scopeTab === 'world') {
      loadWorldStations(worldGenre);
    } else if (scopeTab === 'india' && indiaStations.length === 0) {
      loadIndiaStations();
    }
  }, [scopeTab, worldGenre, indiaStations.length, loadWorldStations, loadIndiaStations]);

  const handleGlobalSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) {
      setSearchResults(null);
      setActiveGlobalSearch('');
      return;
    }
    setLoadingDirectory(true);
    setDirectoryError(null);
    setActiveGlobalSearch(q);
    try {
      const live = await fetchRadioDirectory({
        scope: scopeTab === 'nepal' ? 'nepal' : 'world',
        queryText: q,
      });
      setSearchResults(live);
    } catch {
      setDirectoryError('Global radio search failed. Showing local matches.');
      setSearchResults(null);
    } finally {
      setLoadingDirectory(false);
    }
  };

  const clearSearch = () => {
    setSearchInput('');
    setActiveGlobalSearch('');
    setSearchResults(null);
  };

  // Master index of all known stations for Favorites & Recent lookup
  const allKnownStations = useMemo(() => {
    const map = new Map<string, RadioStation>();
    [
      ...communityStations,
      ...nepalStations,
      ...worldStations,
      ...indiaStations,
      ...(searchResults || []),
    ].forEach((s) => {
      if (!map.has(s.id)) map.set(s.id, s);
    });
    return map;
  }, [communityStations, nepalStations, worldStations, indiaStations, searchResults]);

  const displayedStations = useMemo(() => {
    const localQ = searchInput.trim().toLowerCase();

    if (searchResults !== null && activeGlobalSearch) {
      return searchResults;
    }

    let base: RadioStation[] = [];
    if (scopeTab === 'nepal') {
      const nepalCommunity = communityStations.filter((s) => s.countryCode === 'NP');
      base = [...nepalCommunity, ...nepalStations];
      if (provinceFilter !== 'all') {
        base = base.filter((s) => s.province === provinceFilter);
      }
    } else if (scopeTab === 'world') {
      const intlCommunity = communityStations.filter((s) => s.countryCode !== 'NP');
      base = [...intlCommunity, ...worldStations];
    } else if (scopeTab === 'india') {
      base = indiaStations;
    } else if (scopeTab === 'favorites') {
      base = favoriteStationIds
        .map((id) => allKnownStations.get(id))
        .filter((s): s is RadioStation => Boolean(s));
    } else if (scopeTab === 'recent') {
      base = recentStationIds
        .map((id) => allKnownStations.get(id))
        .filter((s): s is RadioStation => Boolean(s));
    }

    if (!localQ) return base;
    return base.filter(
      (s) =>
        s.name.toLowerCase().includes(localQ) ||
        (s.city || '').toLowerCase().includes(localQ) ||
        s.province.toLowerCase().includes(localQ) ||
        s.genre.toLowerCase().includes(localQ) ||
        (s.frequency || '').toLowerCase().includes(localQ) ||
        s.country.toLowerCase().includes(localQ)
    );
  }, [
    scopeTab,
    provinceFilter,
    communityStations,
    nepalStations,
    worldStations,
    indiaStations,
    favoriteStationIds,
    recentStationIds,
    allKnownStations,
    searchInput,
    searchResults,
    activeGlobalSearch,
  ]);

  const handleDeleteCommunityStation = async (station: RadioStation) => {
    if (!station.isCommunity) return;
    setDeletingId(station.id);
    try {
      await deleteCommunityRadioStation(station.id);
    } finally {
      setDeletingId(null);
    }
  };

  const isPlaying = status === 'playing';
  const isBuffering = status === 'buffering';

  return (
    <div className={embedded ? 'space-y-6' : 'max-w-6xl mx-auto py-5 px-3 sm:px-6 space-y-6'}>
      {/* Focal Anchor: Studio Hero & Live Now-Playing Tuner Deck */}
      <section className="relative rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-[#0B1120] text-white">
        {!heroImgFailed && (
          <img
            src={radioStudioHero}
            alt="Kathmandu FM radio broadcast studio overlooking Himalayan twilight skyline"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-40"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#080E1D]/95 via-[#0B1429]/85 to-[#0B1429]/65" />

        <div className="relative z-10 p-5 sm:p-7 space-y-6">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-amber-300 tracking-wide">
                CONNECT NEPAL Live FM &amp; World Radio · सबै रेडियो
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
                All Nepal FM &amp; Worldwide Radio Stations
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 tabular-nums">
                {nepalStations.length} Nepal FM stations across 7 provinces · 40,000+ global stations searchable live
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 text-[#DC143C]" />
              Add FM Station
            </button>
          </div>

          {/* Live Now-Playing Console */}
          <div className="pt-5 border-t border-white/15 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            {/* Active Station Info */}
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-[#003893] to-[#DC143C] flex items-center justify-center shrink-0 overflow-hidden border border-white/15">
                {currentStation?.favicon && !brokenLogoIds[currentStation.id] ? (
                  <img
                    src={currentStation.favicon}
                    alt={currentStation.name}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setBrokenLogoIds((prev) => ({
                        ...prev,
                        [currentStation.id]: true,
                      }))
                    }
                    className="w-full h-full object-cover bg-white"
                  />
                ) : (
                  <Radio className="w-7 h-7 text-white" />
                )}
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  {isPlaying && (
                    <span className="inline-flex items-end gap-0.5 h-3" aria-hidden="true">
                      <span className="w-0.5 h-2 bg-emerald-400 animate-pulse" />
                      <span className="w-0.5 h-3 bg-emerald-400 animate-pulse" />
                      <span className="w-0.5 h-1.5 bg-emerald-400 animate-pulse" />
                    </span>
                  )}
                  <span className="font-semibold text-white/90">
                    {!currentStation
                      ? 'Ready to tune'
                      : isBuffering
                      ? 'Connecting to broadcast...'
                      : isPlaying
                      ? 'On Air · Live'
                      : status === 'error'
                      ? 'Stream Offline'
                      : 'Paused'}
                  </span>
                  {currentStation?.frequency && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-amber-300">
                        {currentStation.frequency}
                      </span>
                    </>
                  )}
                </div>

                <h2 className="text-lg sm:text-xl font-bold truncate mt-0.5">
                  {currentStation
                    ? currentStation.name
                    : 'Tap any station below to listen live'}
                </h2>

                {currentStation && (
                  <p className="text-xs text-slate-300 truncate mt-0.5 tabular-nums">
                    {currentStation.city || currentStation.province} · {currentStation.genre}
                    {currentStation.codec ? ` · ${currentStation.codec}` : ''}
                    {currentStation.bitrate ? ` · ${currentStation.bitrate} kbps` : ''}
                  </p>
                )}

                {errorMessage && (
                  <p className="text-xs text-amber-300 mt-1 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{errorMessage}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Transport, Volume & Sleep Timer Controls */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Prev / Play-Pause / Next */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!currentStation}
                  onClick={playPrevious}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
                  aria-label="Previous station"
                >
                  <SkipBack className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (currentStation) {
                      togglePlayPause();
                    } else if (displayedStations.length > 0) {
                      playStation(displayedStations[0], displayedStations);
                    }
                  }}
                  className="min-h-[48px] min-w-[48px] rounded-2xl bg-[#DC143C] hover:bg-[#b81031] text-white flex items-center justify-center shadow-md transition-colors cursor-pointer"
                  aria-label={isPlaying ? 'Pause radio' : 'Play radio'}
                >
                  {isBuffering ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={!currentStation}
                  onClick={playNext}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
                  aria-label="Next station"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>

              {/* Favorite Active Station */}
              {currentStation && (
                <button
                  type="button"
                  onClick={() => toggleFavorite(currentStation.id)}
                  className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    isFavorite(currentStation.id)
                      ? 'bg-[#DC143C]/25 text-rose-300'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                  aria-label={
                    isFavorite(currentStation.id)
                      ? 'Remove from favorites'
                      : 'Add to favorites'
                  }
                >
                  <Heart
                    className={`w-4 h-4 ${
                      isFavorite(currentStation.id) ? 'fill-current' : ''
                    }`}
                  />
                </button>
              )}

              {/* Volume Control */}
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10">
                <button
                  type="button"
                  onClick={toggleMute}
                  className="p-1 text-white/90 hover:text-white cursor-pointer"
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  aria-label="Radio volume"
                  className="w-20 accent-[#DC143C] cursor-pointer"
                />
              </div>

              {/* Sleep Timer */}
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 text-xs">
                <Clock className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                <select
                  aria-label="Sleep timer"
                  value={
                    sleepTimerRemainingSec === null
                      ? '0'
                      : String(Math.ceil(sleepTimerRemainingSec / 60))
                  }
                  onChange={(e) => {
                    const mins = Number(e.target.value);
                    setSleepTimerMinutes(mins > 0 ? mins : null);
                  }}
                  className="bg-transparent text-white text-xs font-semibold focus:outline-none cursor-pointer"
                >
                  <option value="0" className="text-slate-900">
                    Sleep: Off
                  </option>
                  <option value="15" className="text-slate-900">
                    15 min
                  </option>
                  <option value="30" className="text-slate-900">
                    30 min
                  </option>
                  <option value="60" className="text-slate-900">
                    60 min
                  </option>
                </select>
                {sleepTimerRemainingSec !== null && (
                  <span className="font-mono tabular-nums text-amber-300 font-bold">
                    {formatSleepCountdown(sleepTimerRemainingSec)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Scope Navigation Tabs */}
      <section className="space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Radio regions"
            className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#111726] border border-slate-200/80 dark:border-slate-800 overflow-x-auto scrollbar-none"
          >
            {(
              [
                { id: 'nepal', label: 'All Nepal FM' },
                { id: 'world', label: 'World Radio' },
                { id: 'india', label: 'India & Hindi' },
                { id: 'favorites', label: `Favorites (${favoriteStationIds.length})` },
                { id: 'recent', label: 'Recent' },
              ] as Array<{ id: RadioScopeTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={scopeTab === tab.id}
                onClick={() => {
                  setScopeTab(tab.id);
                  setSearchResults(null);
                  setActiveGlobalSearch('');
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scopeTab === tab.id
                    ? 'bg-white dark:bg-[#003893] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search All Radio Stations */}
          <form onSubmit={handleGlobalSearchSubmit} className="flex items-center gap-2 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (!e.target.value.trim()) {
                    setSearchResults(null);
                    setActiveGlobalSearch('');
                  }
                }}
                placeholder="Search Kantipur, Pokhara, BBC, Hindi, Lo-Fi..."
                className="w-full min-h-[42px] pl-10 pr-8 py-2 rounded-xl bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#003893]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={clearSearch}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Search global live radio directory"
            >
              <Globe className="w-3.5 h-3.5" />
              Search All
            </button>
          </form>
        </div>

        {/* Sub-Filter Bar: Nepal 7 Provinces OR World Genres */}
        {scopeTab === 'nepal' && !activeGlobalSearch && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {NEPAL_PROVINCE_FILTERS.map((prov) => (
              <button
                key={prov.id}
                type="button"
                onClick={() => setProvinceFilter(prov.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  provinceFilter === prov.id
                    ? 'bg-[#DC143C] text-white'
                    : 'bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {prov.label}
              </button>
            ))}
          </div>
        )}

        {scopeTab === 'world' && !activeGlobalSearch && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {WORLD_GENRE_FILTERS.map((g) => (
              <button
                key={g.id || 'top'}
                type="button"
                onClick={() => setWorldGenre(g.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  worldGenre === g.id
                    ? 'bg-[#003893] text-white'
                    : 'bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        )}

        {/* Directory Status Strip */}
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            {activeGlobalSearch
              ? `Search results for "${activeGlobalSearch}" (${displayedStations.length})`
              : `Showing ${displayedStations.length} live stations`}
          </span>

          <button
            type="button"
            disabled={loadingDirectory}
            onClick={() => {
              if (scopeTab === 'nepal') loadNepalStations();
              else if (scopeTab === 'world') loadWorldStations(worldGenre);
              else if (scopeTab === 'india') loadIndiaStations();
            }}
            className="inline-flex items-center gap-1.5 font-semibold text-[#003893] dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDirectory ? 'animate-spin' : ''}`} />
            Refresh Directory
          </button>
        </div>

        {directoryError && (
          <div className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-800 dark:text-amber-300">
            {directoryError}
          </div>
        )}
      </section>

      {/* Live Stations Grid */}
      {loadingDirectory && displayedStations.length === 0 ? (
        <div className="py-14 text-center rounded-2xl bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-800 space-y-2">
          <Loader2 className="w-7 h-7 animate-spin text-[#003893] mx-auto" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Scanning live radio frequencies...
          </p>
        </div>
      ) : displayedStations.length === 0 ? (
        <div className="py-14 px-6 text-center rounded-2xl bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-800 space-y-3">
          <Radio className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {scopeTab === 'favorites'
                ? 'No favorite stations yet'
                : scopeTab === 'recent'
                ? 'No recently played stations yet'
                : 'No stations matched your filter'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {scopeTab === 'favorites'
                ? 'Tap the heart icon on any Nepali FM or world radio station to save it here.'
                : 'Try searching across all 40,000+ global stations or add a custom FM stream URL.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setScopeTab('nepal');
                setProvinceFilter('all');
                clearSearch();
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Browse All Nepal FM
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#003893] text-white text-xs font-semibold cursor-pointer"
            >
              Add Custom FM
            </button>
          </div>
        </div>
      ) : (
        <section
          className={`grid gap-3 ${
            embedded
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {displayedStations.map((station) => {
            const isCurrent = currentStation?.id === station.id;
            const isActivePlaying = isCurrent && isPlaying;
            const isActiveBuffering = isCurrent && isBuffering;
            const fav = isFavorite(station.id);
            const canDelete = Boolean(
              station.isCommunity &&
                currentUser &&
                (station.uploaderId === currentUser.uid || isAdmin)
            );

            return (
              <div
                key={station.id}
                className={`p-3.5 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                  isCurrent
                    ? 'bg-blue-50/70 dark:bg-[#152038] border-[#003893] dark:border-blue-500/80'
                    : 'bg-white dark:bg-[#111726] border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (isCurrent) {
                      togglePlayPause();
                    } else {
                      playStation(station, displayedStations);
                    }
                  }}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  {/* Station Logo / Play Trigger */}
                  <div className="relative w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shrink-0 overflow-hidden">
                    {station.favicon && !brokenLogoIds[station.id] ? (
                      <img
                        src={station.favicon}
                        alt={station.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenLogoIds((prev) => ({
                            ...prev,
                            [station.id]: true,
                          }))
                        }
                        className="w-full h-full object-cover bg-white"
                      />
                    ) : (
                      <Radio
                        className={`w-5 h-5 ${
                          isCurrent
                            ? 'text-[#DC143C]'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      />
                    )}

                    {isCurrent && (
                      <div className="absolute inset-0 bg-slate-950/55 flex items-center justify-center text-white">
                        {isActiveBuffering ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : isActivePlaying ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Clean Zero-Pill Station Metadata */}
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate leading-snug">
                      {station.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                      {[
                        station.frequency,
                        station.city || station.province,
                        station.genre,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5 tabular-nums">
                      {[
                        station.language || station.country,
                        station.codec,
                        station.bitrate ? `${station.bitrate} kbps` : undefined,
                        isActivePlaying ? 'Live now' : undefined,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </button>

                {/* Row Actions (44px touch targets) */}
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleFavorite(station.id)}
                    className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                      fav
                        ? 'text-[#DC143C] bg-rose-50 dark:bg-rose-950/30'
                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                    aria-label={fav ? 'Remove from favorites' : 'Save favorite station'}
                  >
                    <Heart className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} />
                  </button>

                  {canDelete && (
                    <button
                      type="button"
                      disabled={deletingId === station.id}
                      onClick={() => handleDeleteCommunityStation(station)}
                      className="min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                      aria-label="Delete custom station"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Subtle Ad Placement consistent with Patro, News, and E-Library */}
      {bannerAd && onWatchRewardedAd && (
        <SponsoredAdCard
          ad={bannerAd}
          alreadyEarnedToday={alreadyEarnedToday}
          onWatchRewardedAd={onWatchRewardedAd}
        />
      )}
      <GoogleAdSenseUnit placement="banner" />

      {/* Add Custom FM Modal */}
      {showAddModal && (
        <AddRadioStationModal
          onClose={() => setShowAddModal(false)}
          onAdded={(created) => {
            playStation(created, [created, ...displayedStations]);
          }}
        />
      )}
    </div>
  );
};
