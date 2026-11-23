import React from 'react';
import {
  Play,
  Pause,
  SkipForward,
  X,
  Radio,
  Loader2,
} from 'lucide-react';
import { useRadio } from '../../context/RadioContext';

interface RadioMiniPlayerProps {
  visible: boolean;
  onOpenRadioView: () => void;
}

export const RadioMiniPlayer: React.FC<RadioMiniPlayerProps> = ({
  visible,
  onOpenRadioView,
}) => {
  const {
    currentStation,
    status,
    queue,
    togglePlayPause,
    playNext,
    stopRadio,
  } = useRadio();

  if (!visible || !currentStation) return null;

  const isPlaying = status === 'playing';
  const isBuffering = status === 'buffering';

  return (
    <div
      role="region"
      aria-label="Live radio mini player"
      className="fixed bottom-[64px] lg:bottom-4 left-2.5 right-2.5 lg:left-auto lg:right-5 lg:w-[372px] z-40 rounded-2xl bg-[#0F172A]/95 dark:bg-[#131B2E]/95 text-white border border-slate-700/80 shadow-xl backdrop-blur-md px-3 py-2 flex items-center justify-between gap-2.5"
    >
      <button
        type="button"
        onClick={onOpenRadioView}
        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
      >
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#003893] to-[#DC143C] flex items-center justify-center shrink-0">
          <Radio className="w-4 h-4 text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold truncate leading-tight">
            {currentStation.name}
          </p>
          <p className="text-[11px] text-slate-300 truncate mt-0.5">
            {isBuffering
              ? 'Connecting to live stream...'
              : status === 'error'
              ? 'Stream offline — tap to switch'
              : `${currentStation.frequency ? `${currentStation.frequency} · ` : ''}${
                  currentStation.city || currentStation.country
                }${isPlaying ? ' · Live' : ' · Paused'}`}
          </p>
        </div>
      </button>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={togglePlayPause}
          className="min-h-[38px] min-w-[38px] rounded-xl bg-white text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          aria-label={isPlaying ? 'Pause radio' : 'Play radio'}
        >
          {isBuffering ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>

        {queue.length > 1 && (
          <button
            type="button"
            onClick={playNext}
            className="min-h-[38px] min-w-[38px] rounded-xl text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Next radio station"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={stopRadio}
          className="min-h-[38px] min-w-[38px] rounded-xl text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Stop and close radio player"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
