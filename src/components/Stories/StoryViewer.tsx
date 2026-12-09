import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Eye,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  Sparkles,
  Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  markStoryViewed,
  reactToStory,
  deleteStory,
  subscribeToStory,
} from '../../services/storyService';
import { getOrCreateDirectChat, sendMessage } from '../../services/chatService';
import { isVideoUrl } from '../../services/storageService';
import { Story } from '../../types';
import { PurpleTickBadge } from '../Verification/PurpleTickBadge';
import { resolveMediaUrl } from '../../utils/api';

interface StoryViewerProps {
  stories: Story[];
  initialIndex: number;
  onClose: () => void;
}

interface FloatingReaction {
  id: string;
  emoji: string;
  offsetX: number;
}

const STORY_REACTIONS = [
  { emoji: '❤️', label: 'Love' },
  { emoji: '🔥', label: 'Fire' },
  { emoji: '😂', label: 'Haha' },
  { emoji: '👏', label: 'Clap' },
  { emoji: '😮', label: 'Wow' },
  { emoji: '😢', label: 'Sad' },
];

export const StoryViewer: React.FC<StoryViewerProps> = ({
  stories,
  initialIndex,
  onClose,
}) => {
  const { currentUser, userProfile } = useAuth();
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [liveStory, setLiveStory] = useState<Story | null>(stories[initialIndex] || null);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isReplyFocused, setIsReplyFocused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replySentBanner, setReplySentBanner] = useState(false);
  const [isStoryMuted, setIsStoryMuted] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [reactingEmoji, setReactingEmoji] = useState<string | null>(null);
  const [reactionFeedback, setReactionFeedback] = useState<string | null>(null);

  const baseStory = stories[currentIndex];
  const currentStory = liveStory && liveStory.id === baseStory?.id ? liveStory : baseStory;
  const progressTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync live story document from Firestore so reactions & viewer counts update in real time
  useEffect(() => {
    if (!baseStory) return;
    setLiveStory(baseStory);
    const unsubscribe = subscribeToStory(baseStory.id, (updated) => {
      if (updated) {
        setLiveStory(updated);
      }
    });
    return () => unsubscribe();
  }, [baseStory?.id]);

  // Mark story viewed
  useEffect(() => {
    if (baseStory && currentUser) {
      markStoryViewed(baseStory.id, currentUser.uid);
    }
  }, [baseStory?.id, currentUser?.uid]);

  // Story progress bar & auto advance
  useEffect(() => {
    if (!baseStory || isPaused || isReplyFocused) return;

    const duration = baseStory.type === 'video' ? 10000 : 6000;
    const step = 50;

    progressTimerRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          if (progressTimerRef.current) clearInterval(progressTimerRef.current);
          handleNext();
          return 0;
        }
        return prev + (step / duration) * 100;
      });
    }, step);

    return () => {
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
    };
  }, [currentIndex, isPaused, isReplyFocused, baseStory?.id]);

  useEffect(() => {
    setProgress(0);
  }, [currentIndex]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const handleNext = () => {
    if (currentIndex < stories.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      setProgress(0);
    }
  };

  const spawnFloatingEmoji = (emoji: string) => {
    const burst: FloatingReaction[] = [0, 1, 2].map((i) => ({
      id: `${Date.now()}-${i}-${Math.random()}`,
      emoji,
      offsetX: (i - 1) * 28 + (Math.random() * 14 - 7),
    }));
    setFloatingReactions((prev) => [...prev, ...burst]);
    setTimeout(() => {
      const ids = new Set(burst.map((b) => b.id));
      setFloatingReactions((prev) => prev.filter((item) => !ids.has(item.id)));
    }, 1100);
  };

  const handleReact = async (emoji: string) => {
    if (!currentStory || !currentUser || reactingEmoji) return;

    setReactingEmoji(emoji);

    // Optimistic UI update
    const existingReactions = { ...(currentStory.reactions || {}) };
    const existingUsers = existingReactions[emoji] || [];
    const alreadyReacted = existingUsers.includes(currentUser.uid);

    if (!alreadyReacted) {
      spawnFloatingEmoji(emoji);
    }

    const optimisticReactions = { ...existingReactions };
    if (alreadyReacted) {
      const filtered = existingUsers.filter((id) => id !== currentUser.uid);
      if (filtered.length === 0) {
        delete optimisticReactions[emoji];
      } else {
        optimisticReactions[emoji] = filtered;
      }
    } else {
      optimisticReactions[emoji] = [...existingUsers, currentUser.uid];
    }

    setLiveStory((prev) =>
      prev ? { ...prev, reactions: optimisticReactions } : { ...currentStory, reactions: optimisticReactions }
    );

    try {
      const result = await reactToStory(currentStory.id, currentUser.uid, emoji, {
        reactorName: userProfile?.fullName || userProfile?.username || 'Someone',
        reactorPhotoURL: userProfile?.photoURL,
        storyAuthorId: currentStory.authorId,
      });

      setReactionFeedback(result.added ? `Sent ${emoji} reaction` : `Removed ${emoji} reaction`);
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = setTimeout(() => setReactionFeedback(null), 1800);
    } catch (err) {
      console.error('Story reaction failed:', err);
    } finally {
      setReactingEmoji(null);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !currentStory || !currentUser || !userProfile) return;

    setSendingReply(true);
    try {
      const chatId = await getOrCreateDirectChat(currentUser.uid, currentStory.authorId);
      await sendMessage({
        chatId,
        senderId: currentUser.uid,
        senderName: userProfile.fullName || userProfile.username,
        senderPhotoURL: userProfile.photoURL,
        content: `Replied to your story: "${replyText.trim()}"`,
        type: 'text',
      });
      setReplyText('');
      setReplySentBanner(true);
      setTimeout(() => setReplySentBanner(false), 2000);
    } catch (err) {
      console.error('Failed to reply to story:', err);
    } finally {
      setSendingReply(false);
    }
  };

  const handleDelete = async () => {
    if (!currentStory) return;
    try {
      await deleteStory(currentStory.id);
      handleNext();
    } catch (err) {
      console.error('Failed to delete story:', err);
      setReactionFeedback('Could not delete story right now.');
    }
  };

  if (!currentStory) return null;

  const isAuthor = currentUser?.uid === currentStory.authorId;
  const reactionsMap = currentStory.reactions || {};
  const totalReactionsCount = Object.values(reactionsMap).reduce(
    (sum, uids) => sum + (Array.isArray(uids) ? uids.length : 0),
    0
  );

  const stopHoldEvent = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-md select-none"
      onMouseDown={() => setIsPaused(true)}
      onMouseUp={() => setIsPaused(false)}
      onTouchStart={() => setIsPaused(true)}
      onTouchEnd={() => setIsPaused(false)}
    >
      <div className="relative w-full max-w-md h-[90vh] max-h-[820px] rounded-3xl overflow-hidden bg-gray-900 shadow-2xl flex flex-col justify-between">
        {/* Progress bars header */}
        <div
          className="absolute top-0 left-0 right-0 p-3 bg-gradient-to-b from-black/80 to-transparent z-30"
          onMouseDown={stopHoldEvent}
          onTouchStart={stopHoldEvent}
        >
          <div className="flex gap-1.5 mb-3">
            {stories.map((s, idx) => (
              <div
                key={s.id}
                className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden"
              >
                <div
                  className="h-full bg-white transition-all duration-75"
                  style={{
                    width:
                      idx < currentIndex
                        ? '100%'
                        : idx === currentIndex
                        ? `${progress}%`
                        : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          {/* Author info */}
          <div className="flex items-center justify-between text-white">
            <div className="flex items-center gap-2.5">
              <img
                src={
                  currentStory.authorPhotoURL ||
                  `https://api.dicebear.com/7.x/avataaars/svg?seed=${currentStory.authorName}`
                }
                alt=""
                className="w-9 h-9 rounded-full object-cover ring-2 ring-white/50"
              />
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="font-bold text-xs">{currentStory.authorName}</p>
                  {((isAuthor && userProfile?.isVerified) || (currentStory as any).isAuthorVerified) && (
                    <PurpleTickBadge size="xs" />
                  )}
                </div>
                <p className="text-[10px] text-gray-300">
                  {new Date(currentStory.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  {isPaused || isReplyFocused ? ' · Paused' : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {currentStory.type === 'video' && (
                <button
                  type="button"
                  onClick={() => setIsStoryMuted(!isStoryMuted)}
                  className="p-1.5 text-white/90 hover:text-white rounded-full bg-black/40"
                  title={isStoryMuted ? 'Unmute' : 'Mute'}
                >
                  {isStoryMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              )}
              {isAuthor && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="p-1.5 text-rose-400 hover:text-rose-200"
                  title="Delete Story"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-white/80 hover:text-white rounded-full bg-black/30"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Story Body */}
        <div className="flex-1 flex items-center justify-center relative overflow-hidden">
          {currentStory.type === 'text' ? (
            <div
              className="w-full h-full flex items-center justify-center p-8 text-center text-white font-extrabold text-2xl leading-relaxed"
              style={{ backgroundColor: currentStory.backgroundColor || '#4f46e5' }}
            >
              <p className="max-w-xs">{currentStory.textContent}</p>
            </div>
          ) : isVideoUrl(currentStory.mediaUrl || '', currentStory.type) ? (
            <video
              key={currentStory.mediaUrl}
              src={resolveMediaUrl(currentStory.mediaUrl || '')}
              autoPlay
              controls
              playsInline
              muted={isStoryMuted}
              className="w-full h-full object-contain bg-black"
            />
          ) : (
            <img
              src={resolveMediaUrl(currentStory.mediaUrl || '')}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          )}

          {/* Floating Animated Reaction Emojis Overlay */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden z-20">
            {floatingReactions.map((item) => (
              <span
                key={item.id}
                className="absolute bottom-24 text-4xl drop-shadow-lg animate-bounce transition-all duration-1000"
                style={{ transform: `translateX(${item.offsetX}px) translateY(-90px)` }}
              >
                {item.emoji}
              </span>
            ))}
          </div>

          {/* Live Reaction / Reply Feedback Pill */}
          {(reactionFeedback || replySentBanner) && (
            <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg">
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>{replySentBanner ? 'Reply sent to chat' : reactionFeedback}</span>
            </div>
          )}

          {/* Caption banner if exists */}
          {currentStory.caption && (
            <div className="absolute bottom-6 inset-x-4 p-3 bg-black/60 backdrop-blur-md rounded-2xl text-center text-xs text-white z-20">
              {currentStory.caption}
            </div>
          )}

          {/* Left/Right navigation tap zones */}
          <button
            type="button"
            onClick={handlePrev}
            onMouseDown={stopHoldEvent}
            onTouchStart={stopHoldEvent}
            className="absolute left-0 top-1/4 bottom-1/4 w-1/3 opacity-0 hover:opacity-20 flex items-center justify-start pl-2 text-white z-10"
          >
            <ChevronLeft className="w-8 h-8" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            onMouseDown={stopHoldEvent}
            onTouchStart={stopHoldEvent}
            className="absolute right-0 top-1/4 bottom-1/4 w-1/3 opacity-0 hover:opacity-20 flex items-center justify-end pr-2 text-white z-10"
          >
            <ChevronRight className="w-8 h-8" />
          </button>
        </div>

        {/* Bottom Bar: Quick Emoji Reactions & Reply / Author Insights */}
        <div
          className="p-3 bg-gradient-to-t from-black via-black/85 to-transparent z-30 space-y-2.5"
          onMouseDown={stopHoldEvent}
          onTouchStart={stopHoldEvent}
          onMouseUp={stopHoldEvent}
          onTouchEnd={stopHoldEvent}
        >
          {/* Quick Reaction Emoji Buttons with Live Counts */}
          <div className="flex items-center justify-between gap-1.5 px-1">
            {STORY_REACTIONS.map(({ emoji, label }) => {
              const uids = reactionsMap[emoji] || [];
              const count = uids.length;
              const hasReacted = currentUser ? uids.includes(currentUser.uid) : false;

              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleReact(emoji)}
                  title={`${hasReacted ? 'Remove' : 'React with'} ${label}`}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-2xl border transition-all active:scale-90 cursor-pointer ${
                    hasReacted
                      ? 'bg-indigo-600/45 border-indigo-400/90 text-white shadow-md shadow-indigo-500/30 scale-105'
                      : 'bg-white/10 hover:bg-white/20 border-white/10 text-white/90'
                  }`}
                >
                  <span className="text-lg leading-none">{emoji}</span>
                  {count > 0 && (
                    <span className="text-[11px] font-extrabold tabular-nums">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Viewer & Reaction Insights for Author OR Reply input for Viewers */}
          {isAuthor ? (
            <div className="flex items-center justify-between px-3.5 py-2.5 bg-white/10 rounded-2xl text-xs text-white border border-white/10">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-cyan-400" />
                  <span className="font-semibold">
                    {currentStory.viewers ? currentStory.viewers.length : 1} Views
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span className="font-semibold">
                    {totalReactionsCount} {totalReactionsCount === 1 ? 'Reaction' : 'Reactions'}
                  </span>
                </div>
              </div>
              <span className="text-[11px] text-gray-400">24h story</span>
            </div>
          ) : (
            <form onSubmit={handleSendReply} className="flex items-center gap-2">
              <input
                type="text"
                placeholder={`Reply to ${currentStory.authorName}...`}
                value={replyText}
                onFocus={() => setIsReplyFocused(true)}
                onBlur={() => setIsReplyFocused(false)}
                onChange={(e) => setReplyText(e.target.value)}
                className="flex-1 py-2.5 px-4 bg-white/15 text-white placeholder-white/60 rounded-full text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400/70"
              />
              <button
                type="submit"
                disabled={sendingReply || !replyText.trim()}
                className="p-2.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50 transition-colors cursor-pointer"
                title="Send reply"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
