import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import { RadioStation } from '../types';
import {
  resolvePlaybackUrl,
  saveMyRadioPreferences,
  subscribeToMyRadioPreferences,
} from '../services/radioService';

export type RadioPlaybackStatus = 'idle' | 'buffering' | 'playing' | 'paused' | 'error';

interface RadioContextValue {
  currentStation: RadioStation | null;
  status: RadioPlaybackStatus;
  errorMessage: string | null;
  volume: number;
  isMuted: boolean;
  sleepTimerRemainingSec: number | null;
  favoriteStationIds: string[];
  recentStationIds: string[];
  queue: RadioStation[];
  playStation: (station: RadioStation, stationQueue?: RadioStation[]) => void;
  togglePlayPause: () => void;
  stopRadio: () => void;
  playNext: () => void;
  playPrevious: () => void;
  setVolume: (val: number) => void;
  toggleMute: () => void;
  setSleepTimerMinutes: (minutes: number | null) => void;
  toggleFavorite: (stationId: string) => void;
  isFavorite: (stationId: string) => boolean;
}

const RadioContext = createContext<RadioContextValue | null>(null);

export const RadioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const triedProxyFallbackRef = useRef(false);
  const activeStationRef = useRef<RadioStation | null>(null);

  const [currentStation, setCurrentStation] = useState<RadioStation | null>(null);
  const [queue, setQueue] = useState<RadioStation[]>([]);
  const [status, setStatus] = useState<RadioPlaybackStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [volume, setVolumeState] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState<number | null>(null);

  const [favoriteStationIds, setFavoriteStationIds] = useState<string[]>([]);
  const [recentStationIds, setRecentStationIds] = useState<string[]>([]);
  const favsRef = useRef<string[]>([]);
  const recentsRef = useRef<string[]>([]);

  useEffect(() => {
    favsRef.current = favoriteStationIds;
  }, [favoriteStationIds]);

  useEffect(() => {
    recentsRef.current = recentStationIds;
  }, [recentStationIds]);

  // Subscribe to synced user favorites & recents
  useEffect(() => {
    if (!currentUser) {
      setFavoriteStationIds([]);
      setRecentStationIds([]);
      return;
    }
    const unsub = subscribeToMyRadioPreferences(currentUser.uid, (prefs) => {
      setFavoriteStationIds(prefs.favoriteStationIds);
      setRecentStationIds(prefs.recentStationIds);
    });
    return () => unsub();
  }, [currentUser?.uid]);

  // Create persistent single HTMLAudioElement
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'none';
    audio.volume = volume;
    audioRef.current = audio;

    const handlePlaying = () => {
      setStatus('playing');
      setErrorMessage(null);
    };
    const handleWaiting = () => {
      setStatus('buffering');
    };
    const handlePause = () => {
      setStatus((prev) => (prev === 'idle' ? 'idle' : 'paused'));
    };
    const handleError = () => {
      const station = activeStationRef.current;
      if (!station) return;

      // Auto-retry once through our server audio stream proxy if direct URL failed
      if (!triedProxyFallbackRef.current) {
        triedProxyFallbackRef.current = true;
        const proxied = resolvePlaybackUrl(station.streamUrl, true);
        if (audio.src !== proxied && !audio.src.endsWith(proxied)) {
          setStatus('buffering');
          audio.src = proxied;
          audio.load();
          audio.play().catch(() => {
            setStatus('error');
            setErrorMessage('This station stream is temporarily offline. Try another station.');
          });
          return;
        }
      }

      setStatus('error');
      setErrorMessage('This station stream is temporarily offline. Try another station.');
    };

    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('error', handleError);

    return () => {
      audio.pause();
      audio.src = '';
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('error', handleError);
    };
  }, []);

  // Sync audio volume & mute
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // Sleep timer countdown
  useEffect(() => {
    if (sleepTimerRemainingSec === null) return;
    if (sleepTimerRemainingSec <= 0) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setStatus('paused');
      setSleepTimerRemainingSec(null);
      return;
    }
    const timer = setInterval(() => {
      setSleepTimerRemainingSec((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => clearInterval(timer);
  }, [sleepTimerRemainingSec]);

  const recordRecent = useCallback(
    (stationId: string) => {
      const nextRecents = [
        stationId,
        ...recentsRef.current.filter((id) => id !== stationId),
      ].slice(0, 30);
      setRecentStationIds(nextRecents);
      if (currentUser) {
        saveMyRadioPreferences(currentUser.uid, favsRef.current, nextRecents).catch(() => {});
      }
    },
    [currentUser]
  );

  const playStation = useCallback(
    (station: RadioStation, stationQueue?: RadioStation[]) => {
      const audio = audioRef.current;
      if (!audio) return;

      activeStationRef.current = station;
      setCurrentStation(station);
      if (stationQueue && stationQueue.length > 0) {
        setQueue(stationQueue);
      }

      const initialUrl = resolvePlaybackUrl(station.streamUrl, false);
      triedProxyFallbackRef.current = initialUrl.startsWith('/api/radio/stream');

      setErrorMessage(null);
      setStatus('buffering');

      audio.pause();
      audio.src = initialUrl;
      audio.load();
      audio.play().catch(() => {
        // Browser autoplay or stream error handled by error event / user retry
      });

      recordRecent(station.id);

      // Update OS lock-screen / Bluetooth Media Session metadata when supported
      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: station.name,
            artist: station.frequency
              ? `${station.frequency} · ${station.city || station.province}`
              : `${station.city || station.country} · ${station.genre}`,
            album: 'CONNECT NEPAL Live Radio',
          });
        } catch {
          // Non-fatal
        }
      }
    },
    [recordRecent]
  );

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    const station = activeStationRef.current;
    if (!audio || !station) return;

    if (status === 'playing' || status === 'buffering') {
      audio.pause();
      setStatus('paused');
    } else {
      // Re-open live stream fresh so broadcast stays real-time
      playStation(station);
    }
  }, [status, playStation]);

  const stopRadio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.src = '';
    }
    activeStationRef.current = null;
    setCurrentStation(null);
    setStatus('idle');
    setErrorMessage(null);
    setSleepTimerRemainingSec(null);
  }, []);

  const playNext = useCallback(() => {
    if (!currentStation || queue.length < 2) return;
    const idx = queue.findIndex((s) => s.id === currentStation.id);
    const nextIdx = idx === -1 ? 0 : (idx + 1) % queue.length;
    playStation(queue[nextIdx]);
  }, [currentStation, queue, playStation]);

  const playPrevious = useCallback(() => {
    if (!currentStation || queue.length < 2) return;
    const idx = queue.findIndex((s) => s.id === currentStation.id);
    const prevIdx = idx <= 0 ? queue.length - 1 : idx - 1;
    playStation(queue[prevIdx]);
  }, [currentStation, queue, playStation]);

  const setVolume = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setVolumeState(clamped);
    if (clamped > 0) setIsMuted(false);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const setSleepTimerMinutes = useCallback((minutes: number | null) => {
    if (!minutes || minutes <= 0) {
      setSleepTimerRemainingSec(null);
    } else {
      setSleepTimerRemainingSec(minutes * 60);
    }
  }, []);

  const toggleFavorite = useCallback(
    (stationId: string) => {
      const exists = favsRef.current.includes(stationId);
      const nextFavs = exists
        ? favsRef.current.filter((id) => id !== stationId)
        : [stationId, ...favsRef.current].slice(0, 100);
      setFavoriteStationIds(nextFavs);
      if (currentUser) {
        saveMyRadioPreferences(currentUser.uid, nextFavs, recentsRef.current).catch(() => {});
      }
    },
    [currentUser]
  );

  const isFavorite = useCallback(
    (stationId: string) => favoriteStationIds.includes(stationId),
    [favoriteStationIds]
  );

  // Wire OS media controls (headphones / Android lockscreen)
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', togglePlayPause);
      navigator.mediaSession.setActionHandler('pause', togglePlayPause);
      navigator.mediaSession.setActionHandler('nexttrack', playNext);
      navigator.mediaSession.setActionHandler('previoustrack', playPrevious);
    } catch {
      // Non-fatal
    }
  }, [togglePlayPause, playNext, playPrevious]);

  const value = useMemo<RadioContextValue>(
    () => ({
      currentStation,
      status,
      errorMessage,
      volume,
      isMuted,
      sleepTimerRemainingSec,
      favoriteStationIds,
      recentStationIds,
      queue,
      playStation,
      togglePlayPause,
      stopRadio,
      playNext,
      playPrevious,
      setVolume,
      toggleMute,
      setSleepTimerMinutes,
      toggleFavorite,
      isFavorite,
    }),
    [
      currentStation,
      status,
      errorMessage,
      volume,
      isMuted,
      sleepTimerRemainingSec,
      favoriteStationIds,
      recentStationIds,
      queue,
      playStation,
      togglePlayPause,
      stopRadio,
      playNext,
      playPrevious,
      setVolume,
      toggleMute,
      setSleepTimerMinutes,
      toggleFavorite,
      isFavorite,
    ]
  );

  return <RadioContext.Provider value={value}>{children}</RadioContext.Provider>;
};

export function useRadio(): RadioContextValue {
  const ctx = useContext(RadioContext);
  if (!ctx) {
    throw new Error('useRadio must be used inside RadioProvider');
  }
  return ctx;
}
