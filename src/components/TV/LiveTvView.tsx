import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Tv,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  RefreshCw,
  Heart,
  Search,
  Plus,
  SkipBack,
  SkipForward,
  AlertCircle,
  Check,
  Copy,
  Trash2,
  X,
  PictureInPicture2,
  Radio,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRadio } from '../../context/RadioContext';
import { AdCampaign, TvCategory, TvChannel } from '../../types';
import {
  TV_CATEGORIES,
  buildProxiedTvStreamUrl,
  deleteCommunityTvChannel,
  extractYouTubeEmbedUrl,
  fetchLiveTvDirectory,
  saveTvPreferences,
  subscribeToCommunityTvChannels,
  subscribeToTvPreferences,
} from '../../services/tvService';
import { SponsoredBannerAd } from '../Ads/SponsoredBannerAd';
import { GoogleAdSenseUnit } from '../Ads/GoogleAdSenseUnit';
import { AddTvChannelModal } from './AddTvChannelModal';

interface LiveTvViewProps {
  bannerAd?: AdCampaign;
  alreadyEarnedToday?: boolean;
  onWatchRewardedAd?: (ad: AdCampaign) => void;
}

type TvScopeFilter = 'all' | 'nepal' | 'international' | 'favorites' | 'community';
type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

interface QualityLevelOption {
  index: number;
  label: string;
}

export const LiveTvView: React.FC<LiveTvViewProps> = ({
  bannerAd,
  alreadyEarnedToday = false,
  onWatchRewardedAd,
}) => {
  const { currentUser, userProfile } = useAuth();
  const { status: radioStatus, stopRadio } = useRadio();

  const [directoryChannels, setDirectoryChannels] = useState<TvChannel[]>([]);
  const [communityChannels, setCommunityChannels] = useState<TvChannel[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(true);
  const [directoryError, setDirectoryError] = useState<string | null>(null);

  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);

  const [scope, setScope] = useState<TvScopeFilter>('all');
  const [activeCategory, setActiveCategory] = useState<'All' | TvCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [activeChannel, setActiveChannel] = useState<TvChannel | null>(null);
  const [playerStatus, setPlayerStatus] = useState<PlayerStatus>('idle');
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [usingProxy, setUsingProxy] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [qualityLevels, setQualityLevels] = useState<QualityLevelOption[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<number>(-1);

  const [showAddModal, setShowAddModal] = useState(false);
  const [addedToast, setAddedToast] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const favsRef = useRef<string[]>([]);
  const recentsRef = useRef<string[]>([]);

  const isAdmin =
    userProfile?.role === 'admin' ||
    currentUser?.email === 'dipakchaudhary.com.np@gmail.com';

  useEffect(() => {
    favsRef.current = favoriteIds;
  }, [favoriteIds]);

  useEffect(() => {
    recentsRef.current = recentIds;
  }, [recentIds]);

  // Fetch Live TV directory from Express backend
  const loadDirectory = useCallback(async () => {
    setLoadingDirectory(true);
    setDirectoryError(null);
    try {
      const list = await fetchLiveTvDirectory();
      setDirectoryChannels(list);
      setActiveChannel((prev) => prev || list[0] || null);
    } catch (err) {
      setDirectoryError(
        err instanceof Error ? err.message : 'Unable to load Live TV channels.'
      );
    } finally {
      setLoadingDirectory(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  // Subscribe to community TV channels + private user preferences
  useEffect(() => {
    if (!currentUser) return;
    const unsubCommunity = subscribeToCommunityTvChannels((list) => {
      setCommunityChannels(list);
    });
    const unsubPrefs = subscribeToTvPreferences(currentUser.uid, (prefs) => {
      setFavoriteIds(prefs.favoriteChannelIds);
      setRecentIds(prefs.recentChannelIds);
    });
    return () => {
      unsubCommunity();
      unsubPrefs();
    };
  }, [currentUser]);

  // Combine community + directory channels (deduplicated by stream URL)
  const allChannels = useMemo(() => {
    const merged: TvChannel[] = [];
    const seenUrls = new Set<string>();

    for (const ch of directoryChannels) {
      const key = ch.streamUrl.trim().toLowerCase();
      if (seenUrls.has(key)) continue;
      seenUrls.add(key);
      merged.push(ch);
    }
    for (const ch of communityChannels) {
      const key = ch.streamUrl.trim().toLowerCase();
      if (seenUrls.has(key)) continue;
      seenUrls.add(key);
      merged.push(ch);
    }
    return merged;
  }, [directoryChannels, communityChannels]);

  const nepalCount = useMemo(
    () => allChannels.filter((c) => c.countryCode === 'NP' || c.country === 'Nepal').length,
    [allChannels]
  );

  const intlCount = useMemo(
    () => allChannels.filter((c) => c.countryCode !== 'NP' && c.country !== 'Nepal').length,
    [allChannels]
  );

  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allChannels.filter((ch) => {
      if (scope === 'nepal' && ch.countryCode !== 'NP' && ch.country !== 'Nepal') {
        return false;
      }
      if (scope === 'international' && (ch.countryCode === 'NP' || ch.country === 'Nepal')) {
        return false;
      }
      if (scope === 'favorites' && !favoriteIds.includes(ch.id)) {
        return false;
      }
      if (scope === 'community' && !ch.isCommunity) {
        return false;
      }
      if (activeCategory !== 'All' && ch.category !== activeCategory) {
        return false;
      }
      if (q) {
        const hay = `${ch.name} ${ch.category} ${ch.country} ${ch.language || ''} ${ch.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allChannels, scope, activeCategory, searchQuery, favoriteIds]);

  // Record recently watched channel & pause radio if playing
  const selectChannel = useCallback(
    (channel: TvChannel) => {
      if (radioStatus === 'playing' || radioStatus === 'buffering') {
        stopRadio();
      }
      setActiveChannel(channel);
      setPlayerError(null);
      setQualityLevels([]);
      setSelectedLevel(-1);
      setUsingProxy(channel.streamUrl.startsWith('http://'));
      setReloadNonce((n) => n + 1);

      if (currentUser) {
        const nextRecents = [
          channel.id,
          ...recentsRef.current.filter((id) => id !== channel.id),
        ].slice(0, 20);
        setRecentIds(nextRecents);
        saveTvPreferences(currentUser.uid, favsRef.current, nextRecents).catch(
          () => {}
        );
      }
    },
    [currentUser, radioStatus, stopRadio]
  );

  // Sync volume & mute to <video>
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = isMuted;
  }, [volume, isMuted, activeChannel?.id]);

  // Attach HLS.js / Native Video stream when activeChannel or proxy mode changes
  useEffect(() => {
    const channel = activeChannel;
    if (!channel) return;

    // Cleanup previous HLS instance
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (channel.streamType === 'youtube') {
      setPlayerStatus('playing');
      setPlayerError(null);
      return;
    }

    const video = videoRef.current;
    if (!video) return;

    const shouldProxy = usingProxy || channel.streamUrl.startsWith('http://');
    const playbackUrl = shouldProxy
      ? buildProxiedTvStreamUrl(channel.streamUrl)
      : channel.streamUrl;

    setPlayerStatus('loading');
    setPlayerError(null);

    let cancelled = false;
    const isHlsStream =
      channel.streamType === 'hls' ||
      channel.streamUrl.toLowerCase().includes('.m3u8');

    const tryPlay = () => {
      video
        .play()
        .then(() => {
          if (!cancelled) {
            if (radioStatus === 'playing' || radioStatus === 'buffering') {
              stopRadio();
            }
            setPlayerStatus('playing');
          }
        })
        .catch(() => {
          // Browser autoplay policy blocked unmuted autoplay -> try muted start
          if (cancelled) return;
          video.muted = true;
          setIsMuted(true);
          video
            .play()
            .then(() => {
              if (!cancelled) setPlayerStatus('playing');
            })
            .catch(() => {
              if (!cancelled) setPlayerStatus('paused');
            });
        });
    };

    if (isHlsStream && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
        maxBufferLength: 20,
      });
      hlsRef.current = hls;

      hls.loadSource(playbackUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        if (cancelled) return;
        const levels: QualityLevelOption[] = (data.levels || [])
          .map((lvl, idx) => ({
            index: idx,
            label: lvl.height
              ? `${lvl.height}p`
              : `${Math.round((lvl.bitrate || 0) / 1000)}k`,
          }))
          .filter((item, idx, arr) => arr.findIndex((x) => x.label === item.label) === idx);
        setQualityLevels(levels);
        tryPlay();
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (cancelled || !data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !shouldProxy) {
          // Seamless automatic fallback to our CORS-safe HLS server proxy
          setUsingProxy(true);
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
          return;
        }
        setPlayerStatus('error');
        setPlayerError(
          'This live broadcast stream is temporarily offline or unreachable from your region. Try Reload or switch to another channel.'
        );
      });

      return () => {
        cancelled = true;
        hls.destroy();
        hlsRef.current = null;
      };
    }

    // Native HLS (Safari) or Direct Video (MP4/WebM)
    video.src = playbackUrl;
    const onLoaded = () => {
      if (!cancelled) tryPlay();
    };
    const onErr = () => {
      if (cancelled) return;
      if (!shouldProxy && isHlsStream) {
        setUsingProxy(true);
        return;
      }
      setPlayerStatus('error');
      setPlayerError(
        'Could not play this broadcast stream. Try Reload or pick another live channel.'
      );
    };

    video.addEventListener('loadedmetadata', onLoaded);
    video.addEventListener('error', onErr);
    video.load();

    return () => {
      cancelled = true;
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onErr);
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChannel?.id, usingProxy, reloadNonce]);

  const handleTogglePlayPause = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      if (radioStatus === 'playing' || radioStatus === 'buffering') {
        stopRadio();
      }
      video
        .play()
        .then(() => setPlayerStatus('playing'))
        .catch(() => {});
    } else {
      video.pause();
      setPlayerStatus('paused');
    }
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    if (videoRef.current) {
      videoRef.current.muted = next;
    }
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    if (val > 0 && isMuted) {
      setIsMuted(false);
    }
  };

  const handleQualityChange = (levelIdx: number) => {
    setSelectedLevel(levelIdx);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIdx;
    }
  };

  const handleFullscreen = () => {
    const el = playerContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  const handlePictureInPicture = async () => {
    const video = videoRef.current;
    if (!video || !('pictureInPictureEnabled' in document)) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // PiP not available on current media state
    }
  };

  const handleStepChannel = (delta: number) => {
    const list = filteredChannels.length > 0 ? filteredChannels : allChannels;
    if (list.length === 0) return;
    const idx = activeChannel ? list.findIndex((c) => c.id === activeChannel.id) : -1;
    const nextIdx = (idx + delta + list.length) % list.length;
    selectChannel(list[nextIdx]);
  };

  const handleToggleFavorite = (channelId: string) => {
    if (!currentUser) return;
    const exists = favoriteIds.includes(channelId);
    const nextFavs = exists
      ? favoriteIds.filter((id) => id !== channelId)
      : [channelId, ...favoriteIds].slice(0, 100);
    setFavoriteIds(nextFavs);
    saveTvPreferences(currentUser.uid, nextFavs, recentsRef.current).catch(() => {});
  };

  const handleCopyChannel = async (channel: TvChannel) => {
    try {
      await navigator.clipboard.writeText(
        `Watch ${channel.name} (${channel.country}) live on CONNECT NEPAL 2.0\n${channel.streamUrl}`
      );
      setCopiedId(channel.id);
      setTimeout(
        () => setCopiedId((prev) => (prev === channel.id ? null : prev)),
        2000
      );
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDeleteChannel = async (channelId: string) => {
    setDeletingId(channelId);
    try {
      await deleteCommunityTvChannel(channelId);
      setConfirmDeleteId(null);
      if (activeChannel?.id === channelId) {
        setActiveChannel(directoryChannels[0] || null);
      }
    } catch {
      // Error surfaced via handleFirestoreError
    } finally {
      setDeletingId(null);
    }
  };

  const youtubeEmbedUrl =
    activeChannel?.streamType === 'youtube'
      ? extractYouTubeEmbedUrl(activeChannel.streamUrl)
      : null;

  const isCurrentFavorite = activeChannel
    ? favoriteIds.includes(activeChannel.id)
    : false;

  return (
    <div className="max-w-5xl mx-auto py-4 sm:py-6 px-3 sm:px-5 space-y-5">
      {/* Header Bar */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#DC143C] dark:text-rose-400">
            <Tv className="w-3.5 h-3.5 shrink-0" />
            <span>Connect Nepal Broadcast</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
              &middot;
            </span>
            <span className="text-[#003893] dark:text-blue-400">
              Live Nepal &amp; World TV
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Live TV Channels
          </h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {currentUser && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#DC143C] hover:bg-[#b81031] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Add TV Channel</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadDirectory}
            disabled={loadingDirectory}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 hover:border-[#003893] text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingDirectory ? 'animate-spin' : ''}`}
            />
            <span>Refresh Guide</span>
          </button>
        </div>
      </section>

      {addedToast && (
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-xl px-4 py-2.5">
          <Check className="w-4 h-4 shrink-0" />
          <span>{addedToast}</span>
        </div>
      )}

      {/* Primary Live TV Stage (16:9 Broadcast Theater) */}
      <section className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-3xl overflow-hidden shadow-sm">
        <div
          ref={playerContainerRef}
          className="relative w-full aspect-video bg-slate-950 overflow-hidden select-none"
        >
          {activeChannel ? (
            activeChannel.streamType === 'youtube' && youtubeEmbedUrl ? (
              <iframe
                key={activeChannel.id}
                src={youtubeEmbedUrl}
                title={activeChannel.name}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
              />
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  autoPlay
                  onPlay={() => setPlayerStatus('playing')}
                  onPause={() =>
                    setPlayerStatus((prev) => (prev === 'error' ? prev : 'paused'))
                  }
                  onWaiting={() => setPlayerStatus('loading')}
                  onPlaying={() => setPlayerStatus('playing')}
                  className="w-full h-full object-contain bg-black"
                />

                {/* Loading Overlay */}
                {playerStatus === 'loading' && !playerError && (
                  <div className="absolute inset-0 bg-slate-950/65 flex flex-col items-center justify-center gap-3 text-white p-4">
                    <div className="w-11 h-11 rounded-full border-2 border-white/25 border-t-[#DC143C] animate-spin" />
                    <div className="text-center space-y-0.5">
                      <p className="text-sm font-bold">{activeChannel.name}</p>
                      <p className="text-xs text-slate-300">
                        Tuning live broadcast{usingProxy ? ' via relay' : ''}...
                      </p>
                    </div>
                  </div>
                )}

                {/* Stream Error Overlay */}
                {playerError && (
                  <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center text-center gap-3 p-6 text-white">
                    <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <div className="space-y-1 max-w-md">
                      <h3 className="font-bold text-base">{activeChannel.name}</h3>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {playerError}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          setPlayerError(null);
                          setUsingProxy((v) => !v);
                          setReloadNonce((n) => n + 1);
                        }}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry Stream</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStepChannel(1)}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Next Channel</span>
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Live Overlay Watermark (Top Left Scrim) */}
                {playerStatus === 'playing' && !playerError && (
                  <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur-sm text-white text-[11px] font-bold">
                    <span className="w-2 h-2 rounded-full bg-[#DC143C]" />
                    <span>LIVE</span>
                    <span className="text-white/50">&middot;</span>
                    <span className="max-w-[180px] truncate">{activeChannel.name}</span>
                  </div>
                )}

                {/* Unmute Prompt if browser forced muted autoplay */}
                {playerStatus === 'playing' && isMuted && !playerError && (
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className="absolute bottom-3 right-3 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-black/80 hover:bg-[#DC143C] text-white text-xs font-bold inline-flex items-center gap-1.5 backdrop-blur-sm transition-colors cursor-pointer"
                  >
                    <VolumeX className="w-4 h-4" />
                    <span>Tap to Unmute</span>
                  </button>
                )}
              </>
            )
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2 p-6 text-center">
              <Tv className="w-10 h-10 text-slate-600" />
              <p className="text-sm font-bold text-white">
                {loadingDirectory
                  ? 'Loading Live TV Directory...'
                  : 'Select a channel below to watch live'}
              </p>
            </div>
          )}
        </div>

        {/* Broadcast Controls & Channel Info Strip */}
        {activeChannel && (
          <div className="p-4 sm:p-5 space-y-3.5">
            {/* Transport Controls (for HLS & Video streams) */}
            {activeChannel.streamType !== 'youtube' && (
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100 dark:border-slate-800/80">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStepChannel(-1)}
                    aria-label="Previous channel"
                    title="Previous channel"
                    className="min-w-[40px] min-h-[40px] p-2 rounded-xl bg-slate-100 dark:bg-[#182034] hover:bg-slate-200 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleTogglePlayPause}
                    aria-label={playerStatus === 'playing' ? 'Pause' : 'Play'}
                    className="min-w-[44px] min-h-[40px] px-3.5 py-2 rounded-xl bg-[#DC143C] hover:bg-[#b81031] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {playerStatus === 'playing' ? (
                      <>
                        <Pause className="w-4 h-4" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        <span>Play</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepChannel(1)}
                    aria-label="Next channel"
                    title="Next channel"
                    className="min-w-[40px] min-h-[40px] p-2 rounded-xl bg-slate-100 dark:bg-[#182034] hover:bg-slate-200 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  {/* Volume Control */}
                  <div className="flex items-center gap-2 ml-1">
                    <button
                      type="button"
                      onClick={handleToggleMute}
                      aria-label={isMuted ? 'Unmute' : 'Mute'}
                      className="min-w-[40px] min-h-[40px] p-2 rounded-xl bg-slate-100 dark:bg-[#182034] hover:bg-slate-200 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-4 h-4 text-[#DC143C]" />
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
                      onChange={(e) => handleVolumeChange(Number(e.target.value))}
                      aria-label="TV volume"
                      className="hidden sm:block w-20 accent-[#003893] cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {qualityLevels.length > 1 && (
                    <select
                      aria-label="Video quality"
                      value={selectedLevel}
                      onChange={(e) => handleQualityChange(Number(e.target.value))}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#182034] border border-slate-200/70 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer focus:outline-none"
                    >
                      <option value={-1}>Auto Quality</option>
                      {qualityLevels.map((lvl) => (
                        <option key={lvl.index} value={lvl.index}>
                          {lvl.label}
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => setReloadNonce((n) => n + 1)}
                    title="Reload stream"
                    aria-label="Reload stream"
                    className="min-w-[40px] min-h-[40px] p-2 rounded-xl bg-slate-100 dark:bg-[#182034] hover:bg-slate-200 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>

                  {typeof document !== 'undefined' &&
                    'pictureInPictureEnabled' in document && (
                      <button
                        type="button"
                        onClick={handlePictureInPicture}
                        title="Picture-in-Picture"
                        aria-label="Picture-in-Picture"
                        className="min-w-[40px] min-h-[40px] p-2 rounded-xl bg-slate-100 dark:bg-[#182034] hover:bg-slate-200 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <PictureInPicture2 className="w-4 h-4" />
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={handleFullscreen}
                    title="Fullscreen"
                    aria-label="Fullscreen"
                    className="min-w-[40px] min-h-[40px] p-2 rounded-xl bg-slate-100 dark:bg-[#182034] hover:bg-slate-200 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Active Channel Details */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {activeChannel.logoUrl && !brokenLogos[activeChannel.id] ? (
                  <img
                    src={activeChannel.logoUrl}
                    alt={activeChannel.name}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setBrokenLogos((prev) => ({ ...prev, [activeChannel.id]: true }))
                    }
                    className="w-12 h-12 rounded-2xl object-contain bg-slate-100 dark:bg-[#182034] p-1.5 border border-slate-200/80 dark:border-slate-700/80 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#003893] to-[#DC143C] text-white font-extrabold text-base flex items-center justify-center shrink-0">
                    {activeChannel.name.slice(0, 2).toUpperCase()}
                  </div>
                )}

                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                    {activeChannel.name}
                  </h3>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 flex-wrap">
                    <span className="text-[#DC143C] dark:text-rose-400 font-bold">
                      {playerStatus === 'playing'
                        ? 'Live On Air'
                        : playerStatus === 'loading'
                        ? 'Connecting'
                        : playerStatus === 'error'
                        ? 'Stream Offline'
                        : 'Paused'}
                    </span>
                    <span aria-hidden="true">&middot;</span>
                    <span>{activeChannel.country}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="text-[#003893] dark:text-blue-400">
                      {activeChannel.category}
                    </span>
                    {activeChannel.quality && (
                      <>
                        <span aria-hidden="true">&middot;</span>
                        <span className="tabular-nums">{activeChannel.quality}</span>
                      </>
                    )}
                  </div>
                  {activeChannel.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                      {activeChannel.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleFavorite(activeChannel.id)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isCurrentFavorite
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-[#DC143C] dark:text-rose-400'
                      : 'bg-slate-100 dark:bg-[#182034] hover:bg-slate-200 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 ${isCurrentFavorite ? 'fill-current' : ''}`}
                  />
                  <span>{isCurrentFavorite ? 'Saved' : 'Favorite'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyChannel(activeChannel)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#182034] hover:bg-slate-200 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedId === activeChannel.id ? (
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
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Channel Guide Controls */}
      <section className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-3xl p-4 sm:p-5 shadow-sm space-y-3.5">
        {/* Search & Scope Tabs */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
            role="tablist"
            aria-label="TV channel scope"
          >
            {(
              [
                { id: 'all', label: 'All TV', count: allChannels.length },
                { id: 'nepal', label: 'Nepal TV', count: nepalCount },
                { id: 'international', label: 'International', count: intlCount },
                { id: 'favorites', label: 'Favorites', count: favoriteIds.length },
                { id: 'community', label: 'Community', count: communityChannels.length },
              ] as const
            ).map((tab) => {
              const active = scope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setScope(tab.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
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

          <div className="relative md:w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search TV channels..."
              className="w-full min-h-[38px] pl-9 pr-8 py-1.5 rounded-xl bg-slate-100 dark:bg-[#171E30] border border-transparent focus:border-[#003893] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear channel search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {(['All', ...TV_CATEGORIES] as const).map((cat) => {
            const selected = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selected
                    ? 'bg-[#DC143C] text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-[#182034] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </section>

      {/* Directory Error */}
      {directoryError && !loadingDirectory && (
        <div className="bg-white dark:bg-[#111624] border border-rose-200 dark:border-rose-900/60 rounded-3xl p-6 text-center space-y-3">
          <AlertCircle className="w-7 h-7 text-[#DC143C] mx-auto" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Could Not Load Live TV Directory
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{directoryError}</p>
          <button
            type="button"
            onClick={loadDirectory}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#003893] text-white text-xs font-bold cursor-pointer"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Channel Grid */}
      {loadingDirectory && allChannels.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 h-24 animate-pulse"
            />
          ))}
        </div>
      ) : filteredChannels.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredChannels.map((ch) => {
            const isSelected = activeChannel?.id === ch.id;
            const isFav = favoriteIds.includes(ch.id);
            const canDelete =
              Boolean(ch.isCommunity) &&
              Boolean(currentUser) &&
              (ch.uploaderId === currentUser?.uid || isAdmin);
            const showLogo = Boolean(ch.logoUrl) && !brokenLogos[ch.id];

            return (
              <div
                key={ch.id}
                className={`rounded-2xl border p-4 transition-all flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'bg-blue-50/70 dark:bg-[#162038] border-[#003893] dark:border-blue-500 shadow-sm'
                    : 'bg-white dark:bg-[#111624] border-slate-200/80 dark:border-slate-800/90 hover:border-[#003893]/50 dark:hover:border-blue-500/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectChannel(ch)}
                  className="flex items-start gap-3 text-left w-full cursor-pointer group"
                >
                  {showLogo ? (
                    <img
                      src={ch.logoUrl}
                      alt={ch.name}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenLogos((prev) => ({ ...prev, [ch.id]: true }))
                      }
                      className="w-12 h-12 rounded-xl object-contain bg-slate-100 dark:bg-[#182034] p-1.5 border border-slate-200/70 dark:border-slate-700/80 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#003893] to-[#DC143C] text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                      {ch.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-extrabold text-sm text-slate-900 dark:text-white group-hover:text-[#003893] dark:group-hover:text-blue-400 truncate">
                        {ch.name}
                      </h4>
                      {isSelected && (
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#DC143C] dark:text-rose-400 shrink-0">
                          Watching
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {ch.country} &middot; {ch.category}
                      {ch.quality ? ` · ${ch.quality}` : ''}
                    </p>
                    {ch.description && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                        {ch.description}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => selectChannel(ch)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#DC143C] text-white'
                        : 'bg-slate-100 dark:bg-[#182034] hover:bg-[#003893] hover:text-white text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{isSelected ? 'On Air' : 'Watch Live'}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(ch.id)}
                      aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                      className={`min-w-[34px] min-h-[34px] p-1.5 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                        isFav
                          ? 'text-[#DC143C] dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40'
                          : 'text-slate-400 hover:text-[#DC143C] hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>

                    {canDelete &&
                      (confirmDeleteId === ch.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteChannel(ch.id)}
                            disabled={deletingId === ch.id}
                            className="px-2 py-1 rounded-lg bg-[#DC143C] text-white text-[11px] font-bold cursor-pointer"
                          >
                            {deletingId === ch.id ? '...' : 'Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(ch.id)}
                          aria-label="Delete community TV channel"
                          className="min-w-[34px] min-h-[34px] p-1.5 rounded-lg text-slate-400 hover:text-[#DC143C] hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-3xl p-8 text-center space-y-3">
          <Radio className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="font-bold text-sm text-slate-900 dark:text-white">
            No TV channels match this filter
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Try switching to All TV or add your own custom Nepali or World live TV stream.
          </p>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setScope('all');
                setActiveCategory('All');
                setSearchQuery('');
              }}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-slate-100 dark:bg-[#182034] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              Reset Filters
            </button>
            {currentUser && (
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#DC143C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add TV Channel</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Monetization Slots */}
      <GoogleAdSenseUnit placement="news" />
      {bannerAd && (
        <SponsoredBannerAd
          ad={bannerAd}
          alreadyEarnedToday={alreadyEarnedToday}
          onWatchRewardedAd={onWatchRewardedAd}
        />
      )}

      {/* Add Community TV Channel Modal */}
      {currentUser && (
        <AddTvChannelModal
          isOpen={showAddModal}
          onClose={() => setShowAddModal(false)}
          uploaderId={currentUser.uid}
          uploaderName={
            userProfile?.fullName ||
            currentUser.displayName ||
            'Connect Nepal Member'
          }
          onAdded={(channel) => {
            selectChannel(channel);
            setAddedToast(`${channel.name} has been added to Live TV!`);
            setTimeout(() => setAddedToast(null), 3200);
          }}
        />
      )}
    </div>
  );
};
