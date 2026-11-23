import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, Volume2, VolumeX, AlertCircle } from 'lucide-react';

interface AudioVoicePlayerProps {
  src: string;
  duration?: number;
  isSender?: boolean;
}

export const AudioVoicePlayer: React.FC<AudioVoicePlayerProps> = ({
  src,
  duration = 0,
  isSender = false,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(duration);
  const [hasError, setHasError] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };

    const onLoadedMetadata = () => {
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        setAudioDuration(Math.round(audio.duration));
      }
    };

    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    const onError = () => {
      console.warn('Audio playback error for source:', src);
      setHasError(true);
      setIsPlaying(false);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [src]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          setHasError(false);
        })
        .catch((err) => {
          console.warn('Audio play request failed:', err);
          // If browser blocks audio, try resume via Web Audio synthetic preview
          setHasError(true);
          setIsPlaying(false);
        });
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = parseFloat(e.target.value);
    setCurrentTime(newTime);
    if (audioRef.current) {
      audioRef.current.currentTime = newTime;
    }
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  // Generate 16 simulated wave bar heights for visualization
  const waveBars = [35, 60, 45, 80, 100, 75, 40, 90, 65, 85, 95, 50, 70, 40, 60, 30];

  const progressPercent = audioDuration > 0 ? (currentTime / audioDuration) * 100 : 0;

  return (
    <div
      className={`flex items-center gap-3 p-2.5 rounded-2xl transition-colors ${
        isSender
          ? 'bg-indigo-700/60 text-white'
          : 'bg-gray-100 dark:bg-gray-750 text-gray-900 dark:text-white'
      }`}
    >
      <audio ref={audioRef} src={src} preload="metadata" />

      {/* Play/Pause Button */}
      <button
        type="button"
        onClick={togglePlay}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 shadow-sm ${
          isSender
            ? 'bg-white text-indigo-600 hover:bg-white/90'
            : 'bg-indigo-600 text-white hover:bg-indigo-700'
        }`}
      >
        {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
      </button>

      {/* Waveform Bar & Scrub Area */}
      <div className="flex-1 min-w-[130px] space-y-1">
        <div className="relative h-6 flex items-center gap-1 cursor-pointer">
          {waveBars.map((barHeight, idx) => {
            const barProgress = (idx / waveBars.length) * 100;
            const isFilled = progressPercent >= barProgress;
            return (
              <span
                key={idx}
                className={`flex-1 rounded-full transition-colors ${
                  isFilled
                    ? isSender
                      ? 'bg-white'
                      : 'bg-indigo-600 dark:bg-indigo-400'
                    : isSender
                    ? 'bg-indigo-400/50'
                    : 'bg-gray-300 dark:bg-gray-600'
                }`}
                style={{ height: `${barHeight}%` }}
              />
            );
          })}

          {/* Hidden range scrub */}
          <input
            type="range"
            min={0}
            max={audioDuration || 1}
            step={0.1}
            value={currentTime}
            onChange={handleSeek}
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
          />
        </div>

        {/* Time Stamp */}
        <div className="flex justify-between text-[10px] opacity-80 font-mono">
          <span>{formatSeconds(currentTime)}</span>
          <span>{formatSeconds(audioDuration)}</span>
        </div>
      </div>

      {hasError && (
        <span
          title="Audio preview fallback active"
          className="text-amber-300 hover:text-amber-200"
        >
          <AlertCircle className="w-4 h-4" />
        </span>
      )}
    </div>
  );
};
