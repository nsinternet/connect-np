import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Plus,
  Phone,
  Video,
  MoreVertical,
  Paperclip,
  Smile,
  Mic,
  MicOff,
  Send,
  Pin,
  Reply,
  Copy,
  Edit2,
  Trash2,
  Check,
  CheckCheck,
  Users,
  Image as ImageIcon,
  FileText,
  X,
  Volume2,
  Play,
  Pause,
  Download,
  AlertCircle,
  Archive,
  BellOff,
  Bell,
  Sparkles,
  Square,
  RotateCcw,
  ChevronUp,
  ChevronDown,
  MessageCircle,
  Filter,
  SmilePlus,
  MapPin,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  subscribeToUserChats,
  subscribeToMessages,
  sendMessage,
  toggleMessageReaction,
  editMessage,
  deleteMessage,
  togglePinMessage,
  markChatAsRead,
  markMessagesAsRead,
  toggleMuteChat,
  toggleArchiveChat,
  getOrCreateDirectChat,
} from '../../services/chatService';
import {
  uploadMediaFile,
  isImageFile,
  isVideoFile,
  isVideoUrl,
} from '../../services/storageService';
import { soundManager } from '../../utils/sound';
import { Chat, Message, UserProfile } from '../../types';
import { NewGroupModal } from './NewGroupModal';
import { GroupInfoModal } from './GroupInfoModal';
import { ExportChatModal } from './ExportChatModal';
import { HighlightText } from './HighlightText';
import { MessageReactionPicker, QUICK_REACTION_EMOJIS } from './MessageReactionPicker';
import { AudioVoicePlayer } from '../Media/AudioVoicePlayer';
import { generateSyntheticAudioBlob } from '../../utils/media';
import { PurpleTickBadge } from '../Verification/PurpleTickBadge';
import { resolveMediaUrl } from '../../utils/api';

interface ChatViewProps {
  initialChatId?: string | null;
  onStartCall: (targetUser: UserProfile, type: 'audio' | 'video') => void;
  onOpenUserProfile?: (userId: string) => void;
  onShareLiveLocation?: (targetUser: UserProfile) => void;
}

const GROUP_SENDER_COLORS = [
  'text-indigo-600 dark:text-indigo-400',
  'text-emerald-600 dark:text-emerald-400',
  'text-amber-600 dark:text-amber-400',
  'text-rose-600 dark:text-rose-400',
  'text-sky-600 dark:text-sky-400',
  'text-violet-600 dark:text-violet-400',
];

function getGroupSenderColor(senderId: string): string {
  let hash = 0;
  for (let i = 0; i < senderId.length; i++) {
    hash = (hash * 31 + senderId.charCodeAt(i)) | 0;
  }
  return GROUP_SENDER_COLORS[Math.abs(hash) % GROUP_SENDER_COLORS.length];
}

export const ChatView: React.FC<ChatViewProps> = ({
  initialChatId,
  onStartCall,
  onOpenUserProfile,
  onShareLiveLocation,
}) => {
  const { currentUser, userProfile } = useAuth();
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(initialChatId || null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [chatFilter, setChatFilter] = useState<'all' | 'direct' | 'groups' | 'archived'>('all');
  const [searchChatsQuery, setSearchChatsQuery] = useState('');
  const [showNewGroupModal, setShowNewGroupModal] = useState(false);
  const [showGroupInfoModal, setShowGroupInfoModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);

  // Active chat search & action state
  const [searchInChatQuery, setSearchInChatQuery] = useState('');
  const [showChatSearch, setShowChatSearch] = useState(false);
  const [searchScope, setSearchScope] = useState<'all' | 'messages' | 'members'>('all');
  const [searchSenderFilter, setSearchSenderFilter] = useState<UserProfile | null>(null);
  const [filterFeedToMatches, setFilterFeedToMatches] = useState(false);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [showChatMenu, setShowChatMenu] = useState(false);

  // Message actions state
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [hoveredMessageId, setHoveredMessageId] = useState<string | null>(null);
  const [longPressedMessageId, setLongPressedMessageId] = useState<string | null>(null);
  const [pressingMessageId, setPressingMessageId] = useState<string | null>(null);
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState<string | null>(null);
  const [reactionDetailsMessageId, setReactionDetailsMessageId] = useState<string | null>(null);
  const [seenDetailsMessageId, setSeenDetailsMessageId] = useState<string | null>(null);
  const [newlyReadMessageIds, setNewlyReadMessageIds] = useState<Set<string>>(() => new Set());
  const [newlyReadChatIds, setNewlyReadChatIds] = useState<Set<string>>(() => new Set());
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  // Media upload state
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [chatError, setChatError] = useState<string | null>(null);

  // Audio Voice Note state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [waveformLevels, setWaveformLevels] = useState<number[]>(Array(20).fill(18));
  const [recordedPreview, setRecordedPreview] = useState<{
    blob: Blob;
    url: string;
    duration: number;
    mimeType: string;
  } | null>(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const waveformRafRef = useRef<number | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingSecondsRef = useRef<number>(0);
  const isRecordingPausedRef = useRef<boolean>(false);
  const isCancelledRef = useRef<boolean>(false);
  const sendImmediatelyRef = useRef<boolean>(false);
  const activeMimeTypeRef = useRef<string>('audio/webm');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const prevMessageReadStateRef = useRef<Record<string, boolean>>({});
  const prevChatLastReadStateRef = useRef<Record<string, boolean>>({});
  const readBounceTimersRef = useRef<Record<string, number>>({});
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextContextMenuRef = useRef<boolean>(false);

  // Subscribe to chats
  useEffect(() => {
    if (!currentUser) return;
    const unsubscribe = subscribeToUserChats(currentUser.uid, (data) => {
      setChats(data);
      if (!activeChatId && data.length > 0) {
        setActiveChatId(data[0].id);
      }
    });
    return () => unsubscribe();
  }, [currentUser]);

  // Set active chat if passed from parent
  useEffect(() => {
    if (initialChatId) {
      setActiveChatId(initialChatId);
    }
  }, [initialChatId]);

  // Subscribe to messages in active chat
  useEffect(() => {
    setShowGroupInfoModal(false);
    setShowExportModal(false);
    setShowChatMenu(false);
    setShowChatSearch(false);
    setSearchInChatQuery('');
    setSearchScope('all');
    setSearchSenderFilter(null);
    setFilterFeedToMatches(false);
    setActiveMatchIndex(0);
    setReactionPickerMessageId(null);
    setReactionDetailsMessageId(null);
    setSeenDetailsMessageId(null);
    setLongPressedMessageId(null);
    setPressingMessageId(null);
    prevMessageReadStateRef.current = {};
    setNewlyReadMessageIds(new Set());

    if (!activeChatId || !currentUser) {
      setMessages([]);
      return;
    }

    // Mark unread messages as seen if tab is currently visible
    if (document.visibilityState === 'visible') {
      markChatAsRead(activeChatId, currentUser.uid);
    }

    const unsubscribe = subscribeToMessages(activeChatId, (msgs) => {
      setMessages(msgs);
      if (msgs.length > 0) {
        const unreadIncomingIds = msgs
          .filter(
            (m) =>
              m.senderId !== currentUser.uid &&
              m.type !== 'system' &&
              (!m.isRead || !m.readBy?.includes(currentUser.uid))
          )
          .map((m) => m.id);

        const last = msgs[msgs.length - 1];
        if (
          last.senderId !== currentUser.uid &&
          last.type !== 'system' &&
          (!last.isRead || !last.readBy?.includes(currentUser.uid))
        ) {
          soundManager.playMessageChime();
        }

        if (unreadIncomingIds.length > 0 && document.visibilityState === 'visible') {
          markMessagesAsRead(activeChatId, unreadIncomingIds, currentUser.uid);
        }
      }
    });

    return () => unsubscribe();
  }, [activeChatId, currentUser]);

  // Mark unseen incoming messages as seen when user returns to / focuses the tab
  useEffect(() => {
    if (!activeChatId || !currentUser) return;

    const markVisibleMessagesSeen = () => {
      if (document.visibilityState !== 'visible') return;
      const unreadIds = messages
        .filter(
          (m) =>
            m.senderId !== currentUser.uid &&
            m.type !== 'system' &&
            (!m.isRead || !m.readBy?.includes(currentUser.uid))
        )
        .map((m) => m.id);
      if (unreadIds.length > 0) {
        markMessagesAsRead(activeChatId, unreadIds, currentUser.uid);
      }
    };

    document.addEventListener('visibilitychange', markVisibleMessagesSeen);
    window.addEventListener('focus', markVisibleMessagesSeen);
    return () => {
      document.removeEventListener('visibilitychange', markVisibleMessagesSeen);
      window.removeEventListener('focus', markVisibleMessagesSeen);
    };
  }, [activeChatId, currentUser, messages]);

  // Detect sent -> read transitions for outgoing messages to trigger subtle double-check bounce
  useEffect(() => {
    if (!currentUser) return;

    const transitionedIds: string[] = [];
    const nextState: Record<string, boolean> = { ...prevMessageReadStateRef.current };

    for (const msg of messages) {
      if (msg.senderId !== currentUser.uid || msg.type === 'system') continue;
      const isSeen = Boolean(
        msg.isRead || (msg.readBy || []).some((id) => id !== msg.senderId)
      );
      const wasSeen = prevMessageReadStateRef.current[msg.id];
      if (wasSeen === false && isSeen) {
        transitionedIds.push(msg.id);
      }
      nextState[msg.id] = isSeen;
    }

    prevMessageReadStateRef.current = nextState;

    if (transitionedIds.length > 0) {
      setNewlyReadMessageIds((prev) => {
        const next = new Set(prev);
        transitionedIds.forEach((id) => next.add(id));
        return next;
      });

      transitionedIds.forEach((id) => {
        const timerKey = `msg:${id}`;
        if (readBounceTimersRef.current[timerKey]) {
          window.clearTimeout(readBounceTimersRef.current[timerKey]);
        }
        readBounceTimersRef.current[timerKey] = window.setTimeout(() => {
          setNewlyReadMessageIds((prev) => {
            if (!prev.has(id)) return prev;
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
          delete readBounceTimersRef.current[timerKey];
        }, 650);
      });
    }
  }, [messages, currentUser]);

  // Detect sent -> read transitions for sidebar chat list previews
  useEffect(() => {
    if (!currentUser) return;

    const transitionedChatIds: string[] = [];
    const nextState: Record<string, boolean> = { ...prevChatLastReadStateRef.current };

    for (const chat of chats) {
      if (
        !chat.lastMessage ||
        chat.lastMessage.senderId !== currentUser.uid ||
        chat.lastMessage.type === 'system'
      ) {
        continue;
      }
      const key = `${chat.id}:${chat.lastMessageTimestamp || ''}`;
      const isSeen = Boolean(
        chat.lastMessage.isRead ||
          (chat.lastMessage.readBy || []).some((id) => id !== currentUser.uid)
      );
      const wasSeen = prevChatLastReadStateRef.current[key];
      if (wasSeen === false && isSeen) {
        transitionedChatIds.push(chat.id);
      }
      nextState[key] = isSeen;
    }

    prevChatLastReadStateRef.current = nextState;

    if (transitionedChatIds.length > 0) {
      setNewlyReadChatIds((prev) => {
        const next = new Set(prev);
        transitionedChatIds.forEach((id) => next.add(id));
        return next;
      });

      transitionedChatIds.forEach((id) => {
        const timerKey = `chat:${id}`;
        if (readBounceTimersRef.current[timerKey]) {
          window.clearTimeout(readBounceTimersRef.current[timerKey]);
        }
        readBounceTimersRef.current[timerKey] = window.setTimeout(() => {
          setNewlyReadChatIds((prev) => {
            if (!prev.has(id)) return prev;
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
          delete readBounceTimersRef.current[timerKey];
        }, 650);
      });
    }
  }, [chats, currentUser]);

  // Clean up any active read-bounce and long-press timers on unmount
  useEffect(() => {
    return () => {
      Object.values(readBounceTimersRef.current).forEach((timerId) => {
        window.clearTimeout(timerId);
      });
      readBounceTimersRef.current = {};
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    };
  }, []);

  // Dismiss long-press reaction overlay with Escape key
  useEffect(() => {
    if (!longPressedMessageId) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLongPressedMessageId(null);
        setReactionPickerMessageId(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [longPressedMessageId]);

  const cancelMessageLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartPosRef.current = null;
    setPressingMessageId(null);
  };

  const startMessageLongPress = (
    event: React.PointerEvent<HTMLDivElement>,
    msg: Message
  ) => {
    if (msg.isDeleted || msg.type === 'system') return;
    // Only trigger on primary mouse button or touch/pen press
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    // Ignore presses originating inside interactive controls (buttons, links, media controls)
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, audio, video')) {
      return;
    }

    cancelMessageLongPress();
    longPressStartPosRef.current = { x: event.clientX, y: event.clientY };
    setPressingMessageId(msg.id);

    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressStartPosRef.current = null;
      setPressingMessageId(null);
      suppressNextContextMenuRef.current = true;
      window.setTimeout(() => {
        suppressNextContextMenuRef.current = false;
      }, 400);

      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(15);
        } catch {
          // Ignore vibration errors on restricted browsers
        }
      }

      setHoveredMessageId(null);
      setReactionDetailsMessageId(null);
      setSeenDetailsMessageId(null);
      setReactionPickerMessageId(null);
      setLongPressedMessageId(msg.id);
    }, 420);
  };

  const moveMessageLongPress = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!longPressStartPosRef.current) return;
    const dx = Math.abs(event.clientX - longPressStartPosRef.current.x);
    const dy = Math.abs(event.clientY - longPressStartPosRef.current.y);
    if (dx > 10 || dy > 10) {
      cancelMessageLongPress();
    }
  };

  const dismissLongPressReactionMenu = () => {
    setLongPressedMessageId(null);
    setReactionPickerMessageId(null);
  };

  // Focus search input when opened
  useEffect(() => {
    if (showChatSearch) {
      searchInputRef.current?.focus();
    }
  }, [showChatSearch]);

  // Auto-scroll to bottom of messages (paused while actively browsing search results)
  useEffect(() => {
    if (showChatSearch && (searchInChatQuery.trim() || searchSenderFilter)) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, showChatSearch, searchInChatQuery, searchSenderFilter]);

  const activeChat = chats.find((c) => c.id === activeChatId);

  // Find target participant for direct chats
  const otherParticipant =
    activeChat?.type === 'direct'
      ? activeChat.participants?.find((p) => p.uid !== currentUser?.uid)
      : null;

  const chatTitle =
    activeChat?.type === 'group'
      ? activeChat.name
      : otherParticipant?.fullName || otherParticipant?.username || 'Chat';

  const chatPhoto =
    activeChat?.type === 'group'
      ? activeChat.photoURL || `https://api.dicebear.com/7.x/identicon/svg?seed=${activeChat.name}`
      : otherParticipant?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${otherParticipant?.username || 'user'}`;

  const groupMemberNamesPreview =
    activeChat?.type === 'group' && activeChat.participants && activeChat.participants.length > 0
      ? activeChat.participants
          .map((p) => (p.uid === currentUser?.uid ? 'You' : p.fullName?.split(' ')[0] || p.username))
          .slice(0, 4)
          .join(', ') +
        (activeChat.participants.length > 4 ? ` +${activeChat.participants.length - 4}` : '')
      : '';

  // Filter conversations
  const filteredChats = chats.filter((c) => {
    const isArchived = c.archivedFor?.includes(currentUser?.uid || '');
    if (chatFilter === 'archived') {
      return isArchived;
    }
    if (isArchived) return false;
    if (chatFilter === 'direct' && c.type !== 'direct') return false;
    if (chatFilter === 'groups' && c.type !== 'group') return false;

    if (searchChatsQuery.trim()) {
      const q = searchChatsQuery.toLowerCase();
      const nameMatch = c.name?.toLowerCase().includes(q);
      const participantMatch = c.participants?.some(
        (p) => p.fullName?.toLowerCase().includes(q) || p.username?.toLowerCase().includes(q)
      );
      return nameMatch || participantMatch;
    }
    return true;
  });

  // Handle send message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || !activeChatId || !currentUser || !userProfile) return;

    const textToSend = inputText.trim();
    setInputText('');

    if (editingMessage) {
      await editMessage(activeChatId, editingMessage.id, textToSend);
      setEditingMessage(null);
      return;
    }

    try {
      await sendMessage({
        chatId: activeChatId,
        senderId: currentUser.uid,
        senderName: userProfile.fullName || userProfile.username,
        senderPhotoURL: userProfile.photoURL,
        content: textToSend,
        type: 'text',
        replyTo: replyingTo
          ? {
              id: replyingTo.id,
              senderName: replyingTo.senderName,
              content: replyingTo.content,
              type: replyingTo.type,
            }
          : null,
      });
      setReplyingTo(null);
    } catch (err) {
      console.error('Failed to send message:', err);
    }
  };

  // Toggle emoji reaction with instant optimistic update + atomic Firestore write
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!activeChatId || !currentUser) return;
    const uid = currentUser.uid;
    let previousReactions: Record<string, string[]> | undefined;

    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        previousReactions = m.reactions ? { ...m.reactions } : undefined;
        const next: Record<string, string[]> = {};
        for (const [key, list] of Object.entries(m.reactions || {})) {
          if (Array.isArray(list) && list.length > 0) {
            next[key] = [...list];
          }
        }
        const existing = next[emoji] || [];
        if (existing.includes(uid)) {
          const filtered = existing.filter((id) => id !== uid);
          if (filtered.length === 0) {
            delete next[emoji];
          } else {
            next[emoji] = filtered;
          }
        } else {
          next[emoji] = [...existing, uid];
        }
        return { ...m, reactions: next };
      })
    );

    try {
      await toggleMessageReaction(activeChatId, messageId, uid, emoji);
    } catch (err) {
      console.error('Failed to save reaction to Firestore:', err);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, reactions: previousReactions } : m
        )
      );
    }
  };

  const getReactorName = (uid: string): string => {
    if (uid === currentUser?.uid) return 'You';
    const participant = activeChat?.participants?.find((p) => p.uid === uid);
    return participant?.fullName || participant?.username || 'Member';
  };

  const getReactorTooltip = (emoji: string, uids: string[]): string => {
    const names = uids
      .slice()
      .sort((a, b) => (a === currentUser?.uid ? -1 : b === currentUser?.uid ? 1 : 0))
      .map(getReactorName);
    const hasReacted = currentUser ? uids.includes(currentUser.uid) : false;
    return `${emoji} ${names.join(', ')} · ${hasReacted ? 'Click to remove' : 'Click to react'}`;
  };

  // Handle file uploads (Images, Videos, Documents)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeChatId || !currentUser || !userProfile) return;

    setChatError(null);
    setUploadingMedia(true);
    setUploadProgress(0);

    const isImage = isImageFile(file);
    const isVideo = isVideoFile(file);
    const isAudio = file.type.startsWith('audio/');
    const type = isImage ? 'image' : isVideo ? 'video' : isAudio ? 'audio' : 'file';

    const path = `chats/${activeChatId}/${Date.now()}_${file.name}`;
    try {
      const downloadUrl = await uploadMediaFile(path, file, (progress) => {
        setUploadProgress(Math.round(progress));
      });

      await sendMessage({
        chatId: activeChatId,
        senderId: currentUser.uid,
        senderName: userProfile.fullName || userProfile.username,
        senderPhotoURL: userProfile.photoURL,
        content: file.name,
        type,
        mediaUrl: downloadUrl,
        fileName: file.name,
        fileSize: file.size,
      });
    } catch (err) {
      console.error('Failed to upload attachment:', err);
      setChatError(
        err instanceof Error
          ? err.message
          : 'Could not send attachment. Please check the file size and try again.'
      );
    } finally {
      setUploadingMedia(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const formatVoiceDuration = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const cleanupRecordingResources = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (waveformRafRef.current) {
      cancelAnimationFrame(waveformRafRef.current);
      waveformRafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
      analyserRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  const clearRecordedPreview = () => {
    if (recordedPreview?.url) {
      URL.revokeObjectURL(recordedPreview.url);
    }
    setRecordedPreview(null);
  };

  // Cleanup recording resources on unmount or chat switch
  useEffect(() => {
    return () => {
      isCancelledRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupRecordingResources();
    };
  }, [activeChatId]);

  const uploadAndSendVoiceBlob = async (blob: Blob, durationSecs: number, mimeType: string) => {
    if (!activeChatId || !currentUser || !userProfile) return;
    setUploadingMedia(true);
    setUploadProgress(0);
    try {
      const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      const path = `chats/${activeChatId}/voice_${Date.now()}.${ext}`;
      const audioUrl = await uploadMediaFile(path, blob, (progress) => {
        setUploadProgress(Math.round(progress));
      });
      await sendMessage({
        chatId: activeChatId,
        senderId: currentUser.uid,
        senderName: userProfile.fullName || userProfile.username,
        senderPhotoURL: userProfile.photoURL,
        content: 'Voice message',
        type: 'audio',
        mediaUrl: audioUrl,
        duration: Math.max(1, durationSecs),
      });
    } catch (err) {
      console.error('Failed to send voice note:', err);
    } finally {
      setUploadingMedia(false);
      setUploadProgress(0);
    }
  };

  const startWaveformAnimation = (analyser: AnalyserNode | null) => {
    const dataArray = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const tick = () => {
      if (isRecordingPausedRef.current) {
        setWaveformLevels(Array(20).fill(14));
      } else if (analyser && dataArray) {
        analyser.getByteFrequencyData(dataArray);
        const step = Math.max(1, Math.floor(dataArray.length / 20));
        const bars: number[] = [];
        for (let i = 0; i < 20; i++) {
          const val = dataArray[i * step] || 0;
          bars.push(Math.max(14, Math.min(100, Math.round((val / 255) * 100))));
        }
        setWaveformLevels(bars);
      } else {
        // Gentle virtual mic animation when physical mic is unavailable
        const t = Date.now() / 160;
        const bars = Array.from({ length: 20 }, (_, i) =>
          Math.round(22 + Math.abs(Math.sin(t + i * 0.45)) * 58)
        );
        setWaveformLevels(bars);
      }
      waveformRafRef.current = requestAnimationFrame(tick);
    };

    waveformRafRef.current = requestAnimationFrame(tick);
  };

  // Start voice note recording
  const startVoiceRecording = async () => {
    clearRecordedPreview();
    isCancelledRef.current = false;
    sendImmediatelyRef.current = false;
    isRecordingPausedRef.current = false;
    recordingSecondsRef.current = 0;
    audioChunksRef.current = [];

    setIsRecordingVoice(true);
    setIsRecordingPaused(false);
    setRecordingSeconds(0);

    recordingTimerRef.current = setInterval(() => {
      if (!isRecordingPausedRef.current) {
        recordingSecondsRef.current += 1;
        setRecordingSeconds(recordingSecondsRef.current);
      }
    }, 1000);

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = stream;

        // Live waveform AnalyserNode
        try {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 64;
            source.connect(analyser);
            audioContextRef.current = ctx;
            analyserRef.current = analyser;
            startWaveformAnimation(analyser);
          } else {
            startWaveformAnimation(null);
          }
        } catch {
          startWaveformAnimation(null);
        }

        // Select best supported audio MIME type
        const candidateTypes = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/mp4',
          'audio/ogg;codecs=opus',
        ];
        const supportedMime =
          typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
            ? candidateTypes.find((t) => MediaRecorder.isTypeSupported(t)) || ''
            : '';

        activeMimeTypeRef.current = supportedMime || 'audio/webm';
        const mediaRecorder = supportedMime
          ? new MediaRecorder(stream, { mimeType: supportedMime })
          : new MediaRecorder(stream);
        mediaRecorderRef.current = mediaRecorder;

        mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };

        mediaRecorder.onstop = async () => {
          const finalDuration = Math.max(1, recordingSecondsRef.current);
          const wasCancelled = isCancelledRef.current;
          const shouldSendNow = sendImmediatelyRef.current;
          const mimeType = activeMimeTypeRef.current;
          const chunks = [...audioChunksRef.current];

          cleanupRecordingResources();
          setIsRecordingVoice(false);
          setIsRecordingPaused(false);
          setRecordingSeconds(0);
          recordingSecondsRef.current = 0;

          if (wasCancelled) {
            audioChunksRef.current = [];
            return;
          }

          const audioBlob =
            chunks.length > 0
              ? new Blob(chunks, { type: mimeType })
              : await generateSyntheticAudioBlob(finalDuration);

          if (shouldSendNow) {
            await uploadAndSendVoiceBlob(audioBlob, finalDuration, mimeType);
          } else {
            const previewUrl = URL.createObjectURL(audioBlob);
            setRecordedPreview({
              blob: audioBlob,
              url: previewUrl,
              duration: finalDuration,
              mimeType,
            });
          }
        };

        mediaRecorder.start(250);
        return;
      }
    } catch (err) {
      console.warn('Physical mic unavailable or permission denied, using virtual audio recording mode:', err);
    }

    // Fallback virtual recording visualizer if physical mic is unavailable
    startWaveformAnimation(null);
  };

  const togglePauseVoiceRecording = () => {
    if (!isRecordingVoice) return;
    const nextPaused = !isRecordingPaused;
    isRecordingPausedRef.current = nextPaused;
    setIsRecordingPaused(nextPaused);

    if (mediaRecorderRef.current) {
      try {
        if (nextPaused && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.pause();
        } else if (!nextPaused && mediaRecorderRef.current.state === 'paused') {
          mediaRecorderRef.current.resume();
        }
      } catch {
        // Some browsers may not support pause/resume; timer pause still applies
      }
    }
  };

  const stopVoiceRecording = async (sendImmediately: boolean) => {
    if (!isRecordingVoice) return;
    isCancelledRef.current = false;
    sendImmediatelyRef.current = sendImmediately;

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      return;
    }

    // Virtual audio fallback completion
    const finalDuration = Math.max(1, recordingSecondsRef.current);
    cleanupRecordingResources();
    setIsRecordingVoice(false);
    setIsRecordingPaused(false);
    setRecordingSeconds(0);
    recordingSecondsRef.current = 0;

    const audioBlob = await generateSyntheticAudioBlob(finalDuration);
    if (sendImmediately) {
      await uploadAndSendVoiceBlob(audioBlob, finalDuration, 'audio/wav');
    } else {
      const previewUrl = URL.createObjectURL(audioBlob);
      setRecordedPreview({
        blob: audioBlob,
        url: previewUrl,
        duration: finalDuration,
        mimeType: 'audio/wav',
      });
    }
  };

  const cancelVoiceRecording = () => {
    isCancelledRef.current = true;
    sendImmediatelyRef.current = false;
    audioChunksRef.current = [];

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupRecordingResources();
      }
    } else {
      cleanupRecordingResources();
    }

    setIsRecordingVoice(false);
    setIsRecordingPaused(false);
    setRecordingSeconds(0);
    recordingSecondsRef.current = 0;
  };

  const handleSendRecordedPreview = async () => {
    if (!recordedPreview) return;
    const { blob, duration, mimeType } = recordedPreview;
    clearRecordedPreview();
    await uploadAndSendVoiceBlob(blob, duration, mimeType);
  };

  // In-chat search logic for messages and group members
  const trimmedSearch = searchInChatQuery.trim().toLowerCase();
  const searchTokens = trimmedSearch.split(/\s+/).filter(Boolean);
  const isGroupChat = activeChat?.type === 'group';
  const groupAdminIds = activeChat?.adminIds || [];

  const matchingMembers: UserProfile[] = isGroupChat
    ? (activeChat?.participants || []).filter((member) => {
        if (searchTokens.length === 0) return true;
        const isCreator = member.uid === activeChat?.createdBy;
        const isAdmin = groupAdminIds.includes(member.uid) || isCreator;
        const roleKeywords = isCreator ? 'creator admin' : isAdmin ? 'admin' : 'member';
        const searchable = [
          member.fullName,
          member.username,
          member.email,
          roleKeywords,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return searchTokens.every((token) => searchable.includes(token));
      })
    : [];

  const isMessageSearchActive =
    showChatSearch && (searchTokens.length > 0 || Boolean(searchSenderFilter));

  const matchedMessages: Message[] = isMessageSearchActive
    ? messages.filter((m) => {
        if (m.isDeleted) return false;
        if (searchSenderFilter && m.senderId !== searchSenderFilter.uid) return false;
        if (searchTokens.length === 0) return true;
        const searchable = [
          m.content,
          m.senderName,
          m.fileName,
          m.replyTo?.content,
          m.replyTo?.senderName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return searchTokens.every((token) => searchable.includes(token));
      })
    : [];

  const matchedMessageIds = new Set(matchedMessages.map((m) => m.id));
  const clampedMatchIndex =
    matchedMessages.length > 0
      ? Math.min(activeMatchIndex, matchedMessages.length - 1)
      : 0;
  const focusedMatchMessageId =
    isMessageSearchActive && matchedMessages.length > 0
      ? matchedMessages[clampedMatchIndex]?.id || null
      : null;

  // Reset active match pointer to the most recent match when query/sender changes
  useEffect(() => {
    if (matchedMessages.length > 0) {
      setActiveMatchIndex(matchedMessages.length - 1);
    } else {
      setActiveMatchIndex(0);
    }
  }, [trimmedSearch, searchSenderFilter?.uid, matchedMessages.length]);

  // Scroll the focused search match smoothly into view
  useEffect(() => {
    if (!focusedMatchMessageId) return;
    const node = messageRefs.current[focusedMatchMessageId];
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusedMatchMessageId, filterFeedToMatches]);

  const goToPrevMatch = () => {
    if (matchedMessages.length === 0) return;
    setActiveMatchIndex((prev) =>
      prev <= 0 ? matchedMessages.length - 1 : prev - 1
    );
  };

  const goToNextMatch = () => {
    if (matchedMessages.length === 0) return;
    setActiveMatchIndex((prev) =>
      prev >= matchedMessages.length - 1 ? 0 : prev + 1
    );
  };

  const resetChatSearch = () => {
    setSearchInChatQuery('');
    setSearchSenderFilter(null);
    setFilterFeedToMatches(false);
    setSearchScope('all');
    setActiveMatchIndex(0);
    setShowChatSearch(false);
  };

  const handleFilterByMember = (member: UserProfile) => {
    setShowChatSearch(true);
    setSearchSenderFilter(member);
    setSearchScope('messages');
    setFilterFeedToMatches(true);
    setTimeout(() => searchInputRef.current?.focus(), 0);
  };

  const displayedMessages =
    isMessageSearchActive && filterFeedToMatches ? matchedMessages : messages;
  const activeHighlightQuery = showChatSearch ? searchInChatQuery : '';

  const pinnedMessage = messages.find((m) => m.isPinned);

  return (
    <div className="flex h-[calc(100vh-4rem)] max-w-7xl mx-auto overflow-hidden bg-white dark:bg-gray-900 border-x border-gray-200 dark:border-gray-800 transition-colors">
      {/* LEFT: Conversation List */}
      <div
        className={`${
          activeChatId ? 'hidden md:flex' : 'flex'
        } flex-col w-full md:w-80 lg:w-96 border-r border-gray-200 dark:border-gray-800 shrink-0 bg-white dark:bg-gray-900`}
      >
        {/* Header & New Group */}
        <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2">
          <h2 className="text-xl font-black text-gray-900 dark:text-white tracking-tight">Chats</h2>
          <button
            type="button"
            onClick={() => setShowNewGroupModal(true)}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-600 hover:text-white transition-colors inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"
            title="Create New Group"
          >
            <Plus className="w-4 h-4" />
            <span>New Group</span>
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="px-4 py-2 flex items-center gap-1.5 overflow-x-auto text-xs font-semibold">
          {(['all', 'direct', 'groups', 'archived'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setChatFilter(tab)}
              className={`px-3 py-1.5 rounded-full capitalize transition-colors whitespace-nowrap ${
                chatFilter === tab
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Search Chat list */}
        <div className="px-4 py-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search conversations..."
              value={searchChatsQuery}
              onChange={(e) => setSearchChatsQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Chat List Items */}
        <div className="flex-1 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800/60">
          {filteredChats.length > 0 ? (
            filteredChats.map((chat) => {
              const other =
                chat.type === 'direct'
                  ? chat.participants?.find((p) => p.uid !== currentUser?.uid)
                  : null;
              const title =
                chat.type === 'group'
                  ? chat.name
                  : other?.fullName || other?.username || 'Direct Message';
              const photo =
                chat.type === 'group'
                  ? chat.photoURL || `https://api.dicebear.com/7.x/identicon/svg?seed=${chat.name}`
                  : other?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${other?.username || 'user'}`;
              const isSelected = chat.id === activeChatId;
              const isOnline = other?.status === 'online';

              return (
                <div
                  key={chat.id}
                  onClick={() => setActiveChatId(chat.id)}
                  className={`px-4 py-3.5 flex items-center gap-3 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-l-4 border-indigo-600'
                      : 'hover:bg-gray-50 dark:hover:bg-gray-800/40'
                  }`}
                >
                  <div className="relative shrink-0">
                    <img
                      src={photo}
                      alt=""
                      className="w-12 h-12 rounded-2xl object-cover border border-gray-200 dark:border-gray-700"
                    />
                    {chat.type === 'direct' && (
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-gray-900 ${
                          isOnline ? 'bg-emerald-500' : 'bg-gray-400'
                        }`}
                      />
                    )}
                    {chat.type === 'group' && (
                      <span className="absolute -bottom-1 -right-1 bg-indigo-600 text-white p-0.5 rounded-md">
                        <Users className="w-3 h-3" />
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
                        {title}
                        {chat.type === 'group' && (
                          <span className="ml-1.5 text-[11px] font-medium text-gray-400 dark:text-gray-500">
                            · {chat.participantIds.length}
                          </span>
                        )}
                      </p>
                      {chat.lastMessageTimestamp && (
                        <span className="text-[10px] text-gray-400 shrink-0">
                          {new Date(chat.lastMessageTimestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                      <div className="flex items-center gap-1 min-w-0 pr-1">
                        {chat.lastMessage &&
                          chat.lastMessage.senderId === currentUser?.uid &&
                          chat.lastMessage.type !== 'system' && (() => {
                            const lastSeen = Boolean(
                              chat.lastMessage?.isRead ||
                                (chat.lastMessage?.readBy || []).some(
                                  (id) => id !== currentUser?.uid
                                )
                            );
                            return lastSeen ? (
                              <span
                                className="inline-flex items-center shrink-0"
                                title="Seen"
                                aria-label="Seen"
                              >
                                <CheckCheck
                                  className={`w-3.5 h-3.5 text-indigo-500 dark:text-cyan-400 ${
                                    newlyReadChatIds.has(chat.id) ? 'animate-read-bounce' : ''
                                  }`}
                                />
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center shrink-0"
                                title="Sent"
                                aria-label="Sent"
                              >
                                <Check className="w-3.5 h-3.5 text-gray-400" />
                              </span>
                            );
                          })()}
                        <p className="truncate">
                          {chat.type === 'group' &&
                          chat.lastMessage?.text &&
                          chat.lastMessage.type !== 'system' &&
                          chat.lastMessage.senderName ? (
                            <>
                              <span className="font-semibold text-gray-700 dark:text-gray-300">
                                {chat.lastMessage.senderId === currentUser?.uid
                                  ? 'You'
                                  : chat.lastMessage.senderName.split(' ')[0]}
                                :{' '}
                              </span>
                              {chat.lastMessage.text}
                            </>
                          ) : (
                            chat.lastMessage?.text || 'Started a conversation'
                          )}
                        </p>
                      </div>
                      {chat.mutedFor?.includes(currentUser?.uid || '') && (
                        <BellOff className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="p-8 text-center">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {chatFilter === 'groups'
                  ? 'No group chats yet. Create one to message multiple friends together.'
                  : 'No conversations found. Search for a user or start a group.'}
              </p>
              <button
                type="button"
                onClick={() => setShowNewGroupModal(true)}
                className="mt-4 min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>Create New Group</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT: Active Chat Conversation */}
      {activeChat ? (
        <div className="flex-1 flex flex-col h-full bg-gray-50/50 dark:bg-gray-950/40 relative">
          {/* Active Chat Header */}
          <div className="px-4 py-3 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-2 z-10">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActiveChatId(null)}
                className="md:hidden p-2 text-gray-500 hover:text-gray-800 dark:hover:text-white shrink-0"
                aria-label="Back to chats"
              >
                <X className="w-5 h-5" />
              </button>

              {activeChat.type === 'group' ? (
                <button
                  type="button"
                  onClick={() => setShowGroupInfoModal(true)}
                  className="flex items-center gap-3 min-w-0 text-left hover:opacity-90 transition-opacity cursor-pointer"
                  title="Open Group Info & Members"
                >
                  <div className="relative shrink-0">
                    <img
                      src={chatPhoto}
                      alt={chatTitle}
                      className="w-10 h-10 rounded-2xl object-cover border border-gray-200 dark:border-gray-700"
                    />
                    <span className="absolute -bottom-1 -right-1 bg-indigo-600 text-white p-0.5 rounded-md">
                      <Users className="w-2.5 h-2.5" />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-gray-900 dark:text-white truncate">
                      {chatTitle}
                    </h3>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                      {activeChat.participantIds.length} members
                      {groupMemberNamesPreview ? ` · ${groupMemberNamesPreview}` : ''}
                    </p>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => otherParticipant && onOpenUserProfile?.(otherParticipant.uid)}
                  className="flex items-center gap-3 min-w-0 text-left hover:opacity-85 transition-opacity cursor-pointer group"
                  title="View Profile"
                >
                  <div className="relative shrink-0">
                    <img
                      src={chatPhoto}
                      alt={chatTitle}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-2xl object-cover border border-gray-200 dark:border-gray-700"
                    />
                    <span
                      className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-gray-900 ${
                        otherParticipant?.status === 'online' ? 'bg-emerald-500' : 'bg-gray-400'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors flex items-center gap-1.5 truncate">
                      <span className="truncate">{chatTitle}</span>
                      {otherParticipant?.isVerified && <PurpleTickBadge size="xs" />}
                    </h3>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                      {otherParticipant?.status === 'online'
                        ? 'Active now'
                        : otherParticipant?.lastSeen
                        ? `Last seen ${new Date(otherParticipant.lastSeen).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : 'Offline'}
                    </p>
                  </div>
                </button>
              )}
            </div>

            {/* Header Actions: Calls, Group Info & Options */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {activeChat.type === 'group' && (
                <button
                  type="button"
                  onClick={() => setShowGroupInfoModal(true)}
                  className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl text-indigo-600 dark:text-indigo-400 bg-indigo-50/80 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"
                  title="Group Info & Members"
                >
                  <Users className="w-4 h-4" />
                  <span className="hidden sm:inline">Members</span>
                </button>
              )}

              {otherParticipant && (
                <>
                  <button
                    type="button"
                    onClick={() => onStartCall(otherParticipant, 'audio')}
                    className="p-2 rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                    title="Start Voice Call"
                  >
                    <Phone className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCall(otherParticipant, 'video')}
                    className="p-2 rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                    title="Start Video Call"
                  >
                    <Video className="w-5 h-5" />
                  </button>
                  {onShareLiveLocation && (
                    <button
                      type="button"
                      onClick={() => onShareLiveLocation(otherParticipant)}
                      className="p-2 rounded-xl text-[#DC143C] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      title={`Share or Track Live Location with ${otherParticipant.fullName}`}
                      aria-label="Live Location Sharing"
                    >
                      <MapPin className="w-5 h-5" />
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  if (showChatSearch) {
                    resetChatSearch();
                  } else {
                    setShowChatSearch(true);
                  }
                }}
                className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  showChatSearch
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
                title={
                  activeChat.type === 'group'
                    ? 'Search messages & members'
                    : 'Search in chat'
                }
                aria-label={
                  activeChat.type === 'group'
                    ? 'Search messages and members'
                    : 'Search in chat'
                }
              >
                <Search className="w-5 h-5" />
              </button>

              {activeChat.type === 'group' && (
                <button
                  type="button"
                  onClick={() => setShowExportModal(true)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                  title="Export Group Chat Log (.TXT / .JSON)"
                  aria-label="Export group chat log"
                >
                  <Download className="w-5 h-5" />
                </button>
              )}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowChatMenu(!showChatMenu)}
                  className="p-2 rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                >
                  <MoreVertical className="w-5 h-5" />
                </button>

                {showChatMenu && currentUser && (
                  <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-700 py-1.5 z-50 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => {
                        setShowChatMenu(false);
                        setShowChatSearch(true);
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2 text-gray-800 dark:text-gray-100"
                    >
                      <Search className="w-4 h-4" />
                      <span>
                        {activeChat.type === 'group'
                          ? 'Search Messages & Members'
                          : 'Search in Chat'}
                      </span>
                    </button>
                    {activeChat.type === 'group' && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowChatMenu(false);
                          setShowGroupInfoModal(true);
                        }}
                        className="w-full px-4 py-2.5 text-left hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-semibold"
                      >
                        <Users className="w-4 h-4" />
                        <span>Group Info & Members</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowChatMenu(false);
                        setShowExportModal(true);
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2 text-gray-800 dark:text-gray-100"
                    >
                      <Download className="w-4 h-4" />
                      <span>Export Chat Log (.TXT / .JSON)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const isMuted = activeChat.mutedFor?.includes(currentUser.uid) || false;
                        toggleMuteChat(activeChat.id, currentUser.uid, isMuted);
                        setShowChatMenu(false);
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
                    >
                      {activeChat.mutedFor?.includes(currentUser.uid) ? (
                        <>
                          <Bell className="w-4 h-4" /> Unmute Chat
                        </>
                      ) : (
                        <>
                          <BellOff className="w-4 h-4" /> Mute Chat
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const isArchived = activeChat.archivedFor?.includes(currentUser.uid) || false;
                        toggleArchiveChat(activeChat.id, currentUser.uid, isArchived);
                        setShowChatMenu(false);
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
                    >
                      <Archive className="w-4 h-4" />
                      {activeChat.archivedFor?.includes(currentUser.uid) ? 'Unarchive' : 'Archive Chat'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Unified In-Chat Search Panel (Messages + Group Members) */}
          {showChatSearch && (
            <div className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 z-10">
              {/* Primary Search Input & Match Navigator */}
              <div className="px-4 py-2.5 flex items-center gap-2">
                <Search className="w-4 h-4 text-indigo-500 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder={
                    isGroupChat
                      ? searchSenderFilter
                        ? `Search keywords in ${searchSenderFilter.fullName || searchSenderFilter.username}'s messages...`
                        : 'Search messages or members by name or keyword...'
                      : 'Search messages in this chat...'
                  }
                  value={searchInChatQuery}
                  onChange={(e) => setSearchInChatQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      resetChatSearch();
                    } else if (e.key === 'Enter' && matchedMessages.length > 0) {
                      e.preventDefault();
                      if (e.shiftKey) {
                        goToNextMatch();
                      } else {
                        goToPrevMatch();
                      }
                    }
                  }}
                  className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none"
                />

                {searchInChatQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInChatQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                    title="Clear search text"
                    aria-label="Clear search text"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* Prev / Next Match Controls */}
                {isMessageSearchActive && searchScope !== 'members' && (
                  <div className="flex items-center gap-1 shrink-0 pl-1 border-l border-gray-200 dark:border-gray-700">
                    <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 px-1.5 tabular-nums whitespace-nowrap">
                      {matchedMessages.length > 0
                        ? `${clampedMatchIndex + 1} / ${matchedMessages.length}`
                        : '0 matches'}
                    </span>
                    <button
                      type="button"
                      disabled={matchedMessages.length === 0}
                      onClick={goToPrevMatch}
                      className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-35 transition-colors cursor-pointer"
                      title="Older match (Enter)"
                      aria-label="Previous match"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={matchedMessages.length === 0}
                      onClick={goToNextMatch}
                      className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-35 transition-colors cursor-pointer"
                      title="Newer match (Shift+Enter)"
                      aria-label="Next match"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={resetChatSearch}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer shrink-0"
                  title="Close search (Esc)"
                  aria-label="Close search"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scope Tabs & Active Filters Bar */}
              {(isGroupChat || isMessageSearchActive) && (
                <div className="px-4 pb-2.5 flex flex-wrap items-center justify-between gap-2">
                  {isGroupChat ? (
                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-800">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          {
                            id: 'messages',
                            label: isMessageSearchActive
                              ? `Messages · ${matchedMessages.length}`
                              : 'Messages',
                          },
                          {
                            id: 'members',
                            label: `Members · ${matchingMembers.length}`,
                          },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSearchScope(tab.id)}
                          className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
                            searchScope === tab.id
                              ? 'bg-white dark:bg-gray-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[11px] text-gray-500 dark:text-gray-400">
                      Searching messages by keyword or sender
                    </span>
                  )}

                  <div className="flex items-center gap-2 flex-wrap">
                    {searchSenderFilter && (
                      <button
                        type="button"
                        onClick={() => setSearchSenderFilter(null)}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
                        title="Clear member filter"
                      >
                        <span>
                          From: {searchSenderFilter.fullName || searchSenderFilter.username}
                        </span>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {isMessageSearchActive && searchScope !== 'members' && (
                      <button
                        type="button"
                        onClick={() => setFilterFeedToMatches((prev) => !prev)}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          filterFeedToMatches
                            ? 'bg-indigo-600 text-white'
                            : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                        }`}
                      >
                        <Filter className="w-3.5 h-3.5" />
                        <span>Matches only</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Group Members Matching Results */}
              {isGroupChat &&
                !searchSenderFilter &&
                (searchScope === 'members' ||
                  (searchScope === 'all' && trimmedSearch.length > 0)) && (
                  <div className="border-t border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-950/40 px-4 py-2">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 tabular-nums">
                        Matching members · {matchingMembers.length}
                      </span>
                      {matchingMembers.length > 0 && (
                        <span className="text-[11px] text-gray-400 dark:text-gray-500">
                          Select to view their messages
                        </span>
                      )}
                    </div>

                    {matchingMembers.length > 0 ? (
                      <div className="max-h-44 overflow-y-auto divide-y divide-gray-200/70 dark:divide-gray-800 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                        {matchingMembers.map((member) => {
                          const isSelf = member.uid === currentUser?.uid;
                          const isCreator = member.uid === activeChat.createdBy;
                          const isAdmin =
                            groupAdminIds.includes(member.uid) || isCreator;
                          const roleLabel = isCreator
                            ? 'Creator'
                            : isAdmin
                            ? 'Admin'
                            : 'Member';
                          const memberMsgCount = messages.filter(
                            (m) => !m.isDeleted && m.senderId === member.uid
                          ).length;

                          return (
                            <div
                              key={member.uid}
                              className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="relative shrink-0">
                                  <img
                                    src={
                                      member.photoURL ||
                                      `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                                        member.username
                                      )}`
                                    }
                                    alt={member.fullName || member.username}
                                    referrerPolicy="no-referrer"
                                    className="w-8 h-8 rounded-full object-cover border border-gray-200 dark:border-gray-700"
                                  />
                                  {member.status === 'online' && (
                                    <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-500 border border-white dark:border-gray-900" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1">
                                    <p className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                                      <HighlightText
                                        text={member.fullName || member.username}
                                        query={searchInChatQuery}
                                      />
                                      {isSelf ? ' (You)' : ''}
                                    </p>
                                    {member.isVerified && <PurpleTickBadge size="xs" />}
                                  </div>
                                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate tabular-nums">
                                    @
                                    <HighlightText
                                      text={member.username}
                                      query={searchInChatQuery}
                                    />{' '}
                                    · {roleLabel} · {memberMsgCount}{' '}
                                    {memberMsgCount === 1 ? 'msg' : 'msgs'}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleFilterByMember(member)}
                                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-600 hover:text-white text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  Messages
                                </button>
                                {!isSelf && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!currentUser) return;
                                      try {
                                        const directId = await getOrCreateDirectChat(
                                          currentUser.uid,
                                          member.uid
                                        );
                                        setActiveChatId(directId);
                                      } catch (err) {
                                        console.error('Could not open direct message:', err);
                                        setChatError('Could not open direct chat right now.');
                                      }
                                    }}
                                    className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-gray-500 hover:text-indigo-600 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                                    title={`Direct message ${member.fullName || member.username}`}
                                    aria-label={`Direct message ${member.fullName || member.username}`}
                                  >
                                    <MessageCircle className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-500 dark:text-gray-400 py-2">
                        No members found matching &ldquo;{searchInChatQuery}&rdquo;.
                      </p>
                    )}
                  </div>
                )}
            </div>
          )}

          {/* Pinned Message Banner */}
          {pinnedMessage && (
            <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/60 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 truncate">
                <Pin className="w-3.5 h-3.5 shrink-0" />
                <span className="font-semibold truncate">Pinned:</span>
                <span className="truncate">{pinnedMessage.content}</span>
              </div>
              <button
                onClick={() => togglePinMessage(activeChat.id, pinnedMessage.id, true)}
                className="text-amber-700 dark:text-amber-400 hover:underline text-[11px] font-semibold shrink-0 ml-2"
              >
                Unpin
              </button>
            </div>
          )}

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 relative">
            {longPressedMessageId && (
              <div
                onClick={dismissLongPressReactionMenu}
                onPointerDown={dismissLongPressReactionMenu}
                aria-hidden="true"
                className="fixed inset-0 bg-gray-950/20 backdrop-blur-[1px] z-30"
              />
            )}

            {displayedMessages.length === 0 && isMessageSearchActive ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
                <div className="w-12 h-12 rounded-2xl bg-gray-100 dark:bg-gray-800 text-gray-400 flex items-center justify-center mb-3">
                  <Search className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-gray-900 dark:text-white">
                  No matching messages found
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-xs">
                  {searchSenderFilter && trimmedSearch
                    ? `No messages from ${searchSenderFilter.fullName || searchSenderFilter.username} containing "${searchInChatQuery}".`
                    : searchSenderFilter
                    ? `${searchSenderFilter.fullName || searchSenderFilter.username} hasn't sent any messages in this chat yet.`
                    : `No messages matched "${searchInChatQuery}".`}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchInChatQuery('');
                    setSearchSenderFilter(null);
                    setFilterFeedToMatches(false);
                  }}
                  className="mt-4 min-h-[38px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Show all messages
                </button>
              </div>
            ) : (
              displayedMessages.map((msg, msgIndex) => {
                const isMine = msg.senderId === currentUser?.uid;
                const isSystem = msg.type === 'system';
                const isMatched = isMessageSearchActive && matchedMessageIds.has(msg.id);
                const isFocusedMatch = focusedMatchMessageId === msg.id;

                if (isSystem) {
                  return (
                    <div
                      key={msg.id}
                      ref={(el) => {
                        messageRefs.current[msg.id] = el;
                      }}
                      className="text-center my-2"
                    >
                      <span
                        className={`px-3 py-1 rounded-full bg-gray-200/80 dark:bg-gray-800 text-[11px] font-medium text-gray-600 dark:text-gray-300 inline-block transition-all ${
                          isFocusedMatch
                            ? 'ring-2 ring-amber-400 ring-offset-2 dark:ring-offset-gray-900'
                            : isMatched
                            ? 'ring-1 ring-amber-300'
                            : ''
                        }`}
                      >
                        <HighlightText text={msg.content} query={activeHighlightQuery} />
                      </span>
                    </div>
                  );
                }

                const isLongPressed = longPressedMessageId === msg.id;
                const isPressing = pressingMessageId === msg.id;

                return (
                  <React.Fragment key={msg.id}>
                  <div
                    ref={(el) => {
                      messageRefs.current[msg.id] = el;
                    }}
                    onMouseEnter={() => {
                      if (!longPressedMessageId) setHoveredMessageId(msg.id);
                    }}
                    onMouseLeave={() => setHoveredMessageId(null)}
                    className={`flex items-end gap-2 group relative ${
                      isMine ? 'justify-end' : 'justify-start'
                    } ${isLongPressed ? 'z-40' : ''}`}
                  >
                    {/* Participant Avatar in Group */}
                    {!isMine && activeChat.type === 'group' && (
                      <img
                        src={
                          msg.senderPhotoURL ||
                          `https://api.dicebear.com/7.x/avataaars/svg?seed=${msg.senderName}`
                        }
                        alt=""
                        className="w-7 h-7 rounded-full object-cover shrink-0 mb-1"
                      />
                    )}

                    {/* Message Bubble Container (supports long-press for emoji reactions) */}
                    <div
                      onPointerDown={(e) => startMessageLongPress(e, msg)}
                      onPointerMove={moveMessageLongPress}
                      onPointerUp={cancelMessageLongPress}
                      onPointerCancel={cancelMessageLongPress}
                      onPointerLeave={cancelMessageLongPress}
                      onContextMenu={(e) => {
                        if (suppressNextContextMenuRef.current || isPressing || isLongPressed) {
                          e.preventDefault();
                        }
                      }}
                      className={`max-w-[78%] sm:max-w-[65%] rounded-3xl p-3.5 relative shadow-sm transition-transform transition-shadow duration-150 touch-callout-none ${
                        isPressing ? 'scale-[0.97] select-none' : ''
                      } ${
                        isLongPressed
                          ? 'ring-2 ring-indigo-500/60 dark:ring-indigo-400/70 shadow-xl select-none'
                          : ''
                      } ${
                        isMine
                          ? 'bg-gradient-to-tr from-indigo-600 to-purple-600 text-white rounded-br-sm'
                          : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white rounded-bl-sm border border-gray-100 dark:border-gray-700/80'
                      } ${
                        isFocusedMatch
                          ? 'ring-2 ring-amber-400 dark:ring-amber-400 ring-offset-2 dark:ring-offset-gray-900'
                          : isMatched
                          ? 'ring-1 ring-amber-300 dark:ring-amber-500/60'
                          : ''
                      }`}
                    >
                      {/* Quoted Reply Preview */}
                      {msg.replyTo && (
                        <div
                          className={`mb-2 p-2 rounded-xl text-xs border-l-4 ${
                            isMine
                              ? 'bg-indigo-700/60 border-white text-indigo-100'
                              : 'bg-gray-100 dark:bg-gray-750 border-indigo-500 text-gray-600 dark:text-gray-300'
                          }`}
                        >
                          <p className="font-bold text-[10px]">
                            <HighlightText
                              text={msg.replyTo.senderName}
                              query={activeHighlightQuery}
                              variant={isMine ? 'inverted' : 'default'}
                            />
                          </p>
                          <p className="truncate text-[11px]">
                            <HighlightText
                              text={msg.replyTo.content}
                              query={activeHighlightQuery}
                              variant={isMine ? 'inverted' : 'default'}
                            />
                          </p>
                        </div>
                      )}

                      {/* Sender Name in Group */}
                      {!isMine && activeChat.type === 'group' && (() => {
                        const senderProfile = activeChat.participants?.find(
                          (p) => p.uid === msg.senderId
                        );
                        return (
                          <p
                            className={`text-[11px] font-bold mb-1 flex items-center gap-1 ${getGroupSenderColor(
                              msg.senderId
                            )}`}
                          >
                            <span>
                              <HighlightText
                                text={msg.senderName}
                                query={activeHighlightQuery}
                              />
                            </span>
                            {senderProfile?.isVerified && <PurpleTickBadge size="xs" />}
                          </p>
                        );
                      })()}

                      {/* Content Based on Message Type */}
                      {msg.type === 'image' && msg.mediaUrl && (
                        <div className="rounded-2xl overflow-hidden mb-1.5 border border-black/10">
                          <img
                            src={resolveMediaUrl(msg.mediaUrl)}
                            alt="Attachment"
                            referrerPolicy="no-referrer"
                            className="max-h-72 w-full object-cover hover:scale-102 transition-transform cursor-pointer"
                            onClick={() => setLightboxImageUrl(resolveMediaUrl(msg.mediaUrl || '') || null)}
                          />
                        </div>
                      )}

                      {(msg.type === 'video' || (msg.type === 'file' && isVideoUrl(msg.mediaUrl || '', msg.type))) && msg.mediaUrl && (
                        <div className="rounded-2xl overflow-hidden mb-1.5 border border-black/10 bg-black">
                          <video
                            src={resolveMediaUrl(msg.mediaUrl)}
                            controls
                            playsInline
                            preload="metadata"
                            className="max-h-72 w-full rounded-2xl object-contain"
                          />
                        </div>
                      )}

                      {msg.type === 'audio' && msg.mediaUrl && (
                        <div className="mb-1">
                          <AudioVoicePlayer
                            src={resolveMediaUrl(msg.mediaUrl)}
                            duration={msg.duration}
                            isSender={isMine}
                          />
                        </div>
                      )}

                      {msg.type === 'file' && msg.mediaUrl && !isVideoUrl(msg.mediaUrl, msg.type) && (
                        <a
                          href={resolveMediaUrl(msg.mediaUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-3 p-2.5 rounded-2xl bg-black/10 dark:bg-white/10 mb-1 hover:opacity-90"
                        >
                          <FileText className="w-6 h-6" />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold truncate">
                              <HighlightText
                                text={msg.fileName || 'Document'}
                                query={activeHighlightQuery}
                                variant={isMine ? 'inverted' : 'default'}
                              />
                            </p>
                            <p className="text-[10px] opacity-70">
                              {msg.fileSize ? `${Math.round(msg.fileSize / 1024)} KB` : 'Download'}
                            </p>
                          </div>
                          <Download className="w-4 h-4 opacity-70" />
                        </a>
                      )}

                      {/* Text Message Content */}
                      {Boolean(msg.content && msg.type === 'text') && (
                        <p
                          className={`text-sm leading-relaxed break-words whitespace-pre-wrap ${
                            msg.isDeleted ? 'italic opacity-60' : ''
                          }`}
                        >
                          <HighlightText
                            text={msg.content}
                            query={activeHighlightQuery}
                            variant={isMine ? 'inverted' : 'default'}
                          />
                        </p>
                      )}

                    {/* Message Meta Info: Timestamp, Edited tag, Read/Delivered ticks */}
                    <div
                      className={`flex items-center justify-end gap-1 text-[10px] mt-1 ${
                        isMine ? 'text-indigo-200' : 'text-gray-400'
                      }`}
                    >
                      {msg.isPinned && <Pin className="w-3 h-3 text-amber-300" />}
                      {msg.isEdited && <span>(edited)</span>}
                      <span>
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {isMine && (() => {
                        const readerIds = (msg.readBy || []).filter(
                          (id) => id !== msg.senderId
                        );
                        const isMessageSeen = Boolean(msg.isRead || readerIds.length > 0);
                        const readerNames = readerIds.map(getReactorName);
                        const formattedReadTime = msg.readAt
                          ? new Date(msg.readAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '';
                        const seenTooltip = isMessageSeen
                          ? activeChat.type === 'group' && readerNames.length > 0
                            ? `Seen by ${readerNames.join(', ')}${
                                formattedReadTime ? ` · ${formattedReadTime}` : ''
                              }`
                            : formattedReadTime
                            ? `Seen at ${formattedReadTime}`
                            : 'Seen'
                          : 'Sent';

                        return (
                          <button
                            type="button"
                            onClick={() => {
                              if (isMessageSeen && activeChat.type === 'group') {
                                setSeenDetailsMessageId((prev) =>
                                  prev === msg.id ? null : msg.id
                                );
                              }
                            }}
                            className={`inline-flex items-center ${
                              isMessageSeen && activeChat.type === 'group'
                                ? 'cursor-pointer hover:opacity-80'
                                : 'cursor-default'
                            }`}
                            title={seenTooltip}
                            aria-label={seenTooltip}
                          >
                            {isMessageSeen ? (
                              <CheckCheck
                                className={`w-3.5 h-3.5 text-cyan-300 ${
                                  newlyReadMessageIds.has(msg.id) ? 'animate-read-bounce' : ''
                                }`}
                              />
                            ) : (
                              <Check className="w-3.5 h-3.5 text-indigo-200/80" />
                            )}
                          </button>
                        );
                      })()}
                    </div>

                    {/* Emoji Reactions Bar */}
                    {(() => {
                      const reactionEntries = Object.entries(msg.reactions || {}).filter(
                        ([, uids]) => Array.isArray(uids) && uids.length > 0
                      );
                      if (reactionEntries.length === 0) return null;

                      const totalReactionCount = reactionEntries.reduce(
                        (sum, [, uids]) => sum + uids.length,
                        0
                      );

                      return (
                        <div className="flex flex-wrap items-center gap-1 mt-2 -mb-0.5 relative">
                          {reactionEntries.map(([emoji, uids]) => {
                            const hasReacted = currentUser
                              ? uids.includes(currentUser.uid)
                              : false;
                            const reactionButtonClass = isMine
                              ? hasReacted
                                ? 'bg-white/25 border-white/75 text-white'
                                : 'bg-black/15 border-white/25 text-indigo-50 hover:bg-white/20'
                              : hasReacted
                              ? 'bg-indigo-50 dark:bg-indigo-950/70 border-indigo-400 dark:border-indigo-500 text-indigo-700 dark:text-indigo-200'
                              : 'bg-gray-100 dark:bg-gray-700/80 border-gray-200 dark:border-gray-600 text-gray-800 dark:text-gray-200 hover:bg-gray-200/80 dark:hover:bg-gray-700';

                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => handleToggleReaction(msg.id, emoji)}
                                title={getReactorTooltip(emoji, uids)}
                                aria-label={getReactorTooltip(emoji, uids)}
                                aria-pressed={hasReacted}
                                className={`min-h-[26px] px-2 py-0.5 rounded-full text-[11px] font-bold border flex items-center gap-1 shadow-xs transition-all active:scale-95 cursor-pointer tabular-nums ${reactionButtonClass}`}
                              >
                                <span className="text-xs leading-none">{emoji}</span>
                                <span>{uids.length}</span>
                              </button>
                            );
                          })}

                          {/* Quick add reaction button */}
                          {!msg.isDeleted && (
                            <button
                              type="button"
                              onClick={() =>
                                setReactionPickerMessageId((prev) =>
                                  prev === msg.id ? null : msg.id
                                )
                              }
                              className={`min-w-[26px] min-h-[26px] px-1.5 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                                isMine
                                  ? 'border-white/30 text-indigo-100 hover:bg-white/20'
                                  : 'border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                              }`}
                              title="Add another reaction"
                              aria-label="Add another reaction"
                            >
                              <SmilePlus className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Who Reacted Details Trigger */}
                          {totalReactionCount > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setReactionDetailsMessageId((prev) =>
                                  prev === msg.id ? null : msg.id
                                )
                              }
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                                isMine
                                  ? 'text-indigo-100/90 hover:bg-white/15'
                                  : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                              }`}
                              title="View who reacted"
                            >
                              Details
                            </button>
                          )}

                          {/* Who Reacted Popover */}
                          {reactionDetailsMessageId === msg.id && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className={`absolute bottom-full mb-2 w-60 bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 p-3 z-40 text-gray-900 dark:text-white ${
                                isMine ? 'right-0' : 'left-0'
                              }`}
                            >
                              <div className="flex items-center justify-between pb-2 mb-2 border-b border-gray-100 dark:border-gray-800">
                                <span className="text-xs font-bold tabular-nums">
                                  Reactions ({totalReactionCount})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setReactionDetailsMessageId(null)}
                                  className="w-6 h-6 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 cursor-pointer"
                                  aria-label="Close reaction details"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="max-h-44 overflow-y-auto space-y-2">
                                {reactionEntries.map(([emoji, uids]) => (
                                  <div key={emoji} className="space-y-1">
                                    <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 tabular-nums">
                                      {emoji} · {uids.length}
                                    </p>
                                    {uids.map((uid) => {
                                      const isSelfUid = uid === currentUser?.uid;
                                      const participant = activeChat.participants?.find(
                                        (p) => p.uid === uid
                                      );
                                      return (
                                        <div
                                          key={`${emoji}-${uid}`}
                                          className="flex items-center justify-between gap-2 text-xs"
                                        >
                                          <div className="flex items-center gap-2 min-w-0">
                                            <img
                                              src={
                                                participant?.photoURL ||
                                                `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                                                  participant?.username || uid
                                                )}`
                                              }
                                              alt=""
                                              referrerPolicy="no-referrer"
                                              className="w-5 h-5 rounded-full object-cover shrink-0"
                                            />
                                            <span className="truncate font-medium">
                                              {getReactorName(uid)}
                                            </span>
                                          </div>
                                          {isSelfUid && (
                                            <button
                                              type="button"
                                              onClick={() => handleToggleReaction(msg.id, emoji)}
                                              className="text-[10px] font-semibold text-rose-500 hover:underline shrink-0 cursor-pointer"
                                            >
                                              Remove
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Long-Press Floating Emoji Reaction Bar (Touch & Pointer Hold) */}
                  {isLongPressed && !msg.isDeleted && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                      role="toolbar"
                      aria-label="Emoji reactions"
                      className={`animate-reaction-tray-in absolute flex items-center gap-1 bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 px-2 py-1.5 z-50 max-w-[calc(100vw-2rem)] ${
                        msgIndex === 0 ? 'top-full mt-2' : 'bottom-full mb-2'
                      } ${isMine ? 'right-0' : 'left-0'}`}
                    >
                      {QUICK_REACTION_EMOJIS.map((emoji) => {
                        const userReacted = Boolean(
                          currentUser && msg.reactions?.[emoji]?.includes(currentUser.uid)
                        );
                        return (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              handleToggleReaction(msg.id, emoji);
                              dismissLongPressReactionMenu();
                            }}
                            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-xl transition-transform hover:scale-120 active:scale-95 cursor-pointer shrink-0 ${
                              userReacted
                                ? 'bg-indigo-100 dark:bg-indigo-900/70 ring-1 ring-indigo-500'
                                : 'hover:bg-gray-100 dark:hover:bg-gray-800'
                            }`}
                            title={
                              userReacted
                                ? `Remove ${emoji} reaction`
                                : `React with ${emoji}`
                            }
                            aria-label={
                              userReacted
                                ? `Remove ${emoji} reaction`
                                : `React with ${emoji}`
                            }
                            aria-pressed={userReacted}
                          >
                            {emoji}
                          </button>
                        );
                      })}

                      {/* Expand Full Categorized Emoji Picker from Long-Press Bar */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setReactionPickerMessageId((prev) =>
                              prev === msg.id ? null : msg.id
                            )
                          }
                          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                            reactionPickerMessageId === msg.id
                              ? 'bg-indigo-600 text-white'
                              : 'text-gray-600 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                          }`}
                          title="More emoji reactions"
                          aria-label="More emoji reactions"
                        >
                          <SmilePlus className="w-5 h-5" />
                        </button>

                        {reactionPickerMessageId === msg.id && (
                          <MessageReactionPicker
                            selectedEmojis={Object.entries(msg.reactions || {})
                              .filter(
                                ([, uids]) =>
                                  Boolean(
                                    currentUser &&
                                      Array.isArray(uids) &&
                                      uids.includes(currentUser.uid)
                                  )
                              )
                              .map(([emoji]) => emoji)}
                            align={isMine ? 'right' : 'left'}
                            onSelect={(emoji) => {
                              handleToggleReaction(msg.id, emoji);
                              dismissLongPressReactionMenu();
                            }}
                            onClose={() => setReactionPickerMessageId(null)}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {/* Hover Quick Actions Bar (Emoji Reactions, More Emojis Picker, Reply, Pin, Edit, Delete) */}
                  {!isLongPressed &&
                    (hoveredMessageId === msg.id || reactionPickerMessageId === msg.id) &&
                    !msg.isDeleted && (
                      <div
                        className={`absolute top-0 -translate-y-1/2 flex items-center gap-0.5 bg-white dark:bg-gray-800 rounded-full shadow-lg border border-gray-200 dark:border-gray-700 px-2 py-1 z-30 ${
                          isMine ? 'right-0 mr-3' : 'left-0 ml-3'
                        }`}
                      >
                        {QUICK_REACTION_EMOJIS.map((emoji) => {
                          const userReacted = Boolean(
                            currentUser && msg.reactions?.[emoji]?.includes(currentUser.uid)
                          );
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => handleToggleReaction(msg.id, emoji)}
                              className={`w-7 h-7 rounded-full flex items-center justify-center text-sm transition-transform hover:scale-125 active:scale-95 cursor-pointer ${
                                userReacted
                                  ? 'bg-indigo-100 dark:bg-indigo-900/70 ring-1 ring-indigo-500'
                                  : 'hover:bg-gray-100 dark:hover:bg-gray-700'
                              }`}
                              title={
                                userReacted
                                  ? `Remove ${emoji} reaction`
                                  : `React with ${emoji}`
                              }
                              aria-label={
                                userReacted
                                  ? `Remove ${emoji} reaction`
                                  : `React with ${emoji}`
                              }
                              aria-pressed={userReacted}
                            >
                              {emoji}
                            </button>
                          );
                        })}

                        {/* Full Emoji Reaction Picker Trigger */}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setReactionPickerMessageId((prev) =>
                                prev === msg.id ? null : msg.id
                              )
                            }
                            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                              reactionPickerMessageId === msg.id
                                ? 'bg-indigo-600 text-white'
                                : 'text-gray-500 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                            }`}
                            title="More emoji reactions"
                            aria-label="More emoji reactions"
                          >
                            <SmilePlus className="w-3.5 h-3.5" />
                          </button>

                          {reactionPickerMessageId === msg.id && (
                            <MessageReactionPicker
                              selectedEmojis={Object.entries(msg.reactions || {})
                                .filter(
                                  ([, uids]) =>
                                    Boolean(
                                      currentUser &&
                                        Array.isArray(uids) &&
                                        uids.includes(currentUser.uid)
                                    )
                                )
                                .map(([emoji]) => emoji)}
                              align={isMine ? 'right' : 'left'}
                              onSelect={(emoji) => handleToggleReaction(msg.id, emoji)}
                              onClose={() => setReactionPickerMessageId(null)}
                            />
                          )}
                        </div>

                        <span
                          className="w-px h-4 bg-gray-200 dark:bg-gray-700 mx-0.5"
                          aria-hidden="true"
                        />

                        <button
                          type="button"
                          onClick={() => setReplyingTo(msg)}
                          className="w-7 h-7 rounded-full flex items-center justify-center hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 transition-colors cursor-pointer"
                          title="Reply"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePinMessage(activeChat.id, msg.id, Boolean(msg.isPinned))}
                          className="w-7 h-7 rounded-full flex items-center justify-center hover:text-amber-500 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 transition-colors cursor-pointer"
                          title="Pin Message"
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        {isMine && msg.type === 'text' && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMessage(msg);
                              setInputText(msg.content);
                            }}
                            className="w-7 h-7 rounded-full flex items-center justify-center hover:text-blue-500 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 transition-colors cursor-pointer"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isMine && (
                          <button
                            type="button"
                            onClick={() => deleteMessage(activeChat.id, msg.id)}
                            className="w-7 h-7 rounded-full flex items-center justify-center hover:text-rose-500 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 transition-colors cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Seen / Sent Status Row beneath the latest outgoing message (and Seen By popover) */}
                  {isMine && (() => {
                    const lastMineMsg = [...displayedMessages]
                      .reverse()
                      .find((m) => m.senderId === currentUser?.uid && m.type !== 'system');
                    const isLatestMine = lastMineMsg?.id === msg.id;
                    const readerIds = (msg.readBy || []).filter(
                      (id) => id !== msg.senderId
                    );
                    const isMessageSeen = Boolean(msg.isRead || readerIds.length > 0);
                    const showPopover = seenDetailsMessageId === msg.id;

                    if (!isLatestMine && !showPopover) return null;

                    const readerProfiles = readerIds
                      .map((uid) => activeChat.participants?.find((p) => p.uid === uid))
                      .filter(Boolean) as UserProfile[];
                    const otherMemberIds = (activeChat.participantIds || []).filter(
                      (uid) => uid !== msg.senderId
                    );
                    const unseenProfiles = otherMemberIds
                      .filter((uid) => !readerIds.includes(uid))
                      .map((uid) => activeChat.participants?.find((p) => p.uid === uid))
                      .filter(Boolean) as UserProfile[];
                    const seenByEveryone =
                      activeChat.type === 'group' &&
                      otherMemberIds.length > 0 &&
                      readerIds.length >= otherMemberIds.length;
                    const formattedReadTime = msg.readAt
                      ? new Date(msg.readAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '';

                    const groupSeenLabel = seenByEveryone
                      ? 'Seen by everyone'
                      : readerIds.length === 1
                      ? `Seen by ${getReactorName(readerIds[0]).split(' ')[0]}`
                      : readerIds.length === 2
                      ? `Seen by ${getReactorName(readerIds[0]).split(' ')[0]}, ${
                          getReactorName(readerIds[1]).split(' ')[0]
                        }`
                      : `Seen by ${getReactorName(readerIds[0]).split(' ')[0]} +${
                          readerIds.length - 1
                        }`;

                    return (
                      <div className="flex justify-end mt-1 pr-1 relative">
                        {isLatestMine &&
                          (isMessageSeen ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (activeChat.type === 'group') {
                                  setSeenDetailsMessageId((prev) =>
                                    prev === msg.id ? null : msg.id
                                  );
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400 ${
                                activeChat.type === 'group'
                                  ? 'hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer'
                                  : 'cursor-default'
                              }`}
                            >
                              <CheckCheck
                                className={`w-3.5 h-3.5 text-indigo-600 dark:text-cyan-400 shrink-0 ${
                                  newlyReadMessageIds.has(msg.id) ? 'animate-read-bounce' : ''
                                }`}
                              />
                              {activeChat.type === 'group' ? (
                                <>
                                  {readerProfiles.length > 0 && (
                                    <span className="flex -space-x-1.5">
                                      {readerProfiles.slice(0, 3).map((reader) => (
                                        <img
                                          key={reader.uid}
                                          src={
                                            reader.photoURL ||
                                            `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                                              reader.username
                                            )}`
                                          }
                                          alt={reader.fullName || reader.username}
                                          referrerPolicy="no-referrer"
                                          className="w-4 h-4 rounded-full object-cover ring-1 ring-white dark:ring-gray-900"
                                        />
                                      ))}
                                    </span>
                                  )}
                                  <span>{groupSeenLabel}</span>
                                </>
                              ) : (
                                <>
                                  {otherParticipant && (
                                    <img
                                      src={
                                        otherParticipant.photoURL ||
                                        `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                                          otherParticipant.username
                                        )}`
                                      }
                                      alt={otherParticipant.fullName || otherParticipant.username}
                                      referrerPolicy="no-referrer"
                                      className="w-4 h-4 rounded-full object-cover"
                                    />
                                  )}
                                  <span>
                                    Seen{formattedReadTime ? ` · ${formattedReadTime}` : ''}
                                  </span>
                                </>
                              )}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-400 dark:text-gray-500">
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              <span>Sent</span>
                            </span>
                          ))}

                        {/* Group Seen By Breakdown Popover */}
                        {showPopover && activeChat.type === 'group' && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 bottom-full mb-2 w-64 bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 p-3 z-40 text-left"
                          >
                            <div className="flex items-center justify-between pb-2 mb-2 border-b border-gray-100 dark:border-gray-800">
                              <span className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1.5 tabular-nums">
                                <CheckCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-cyan-400" />
                                <span>
                                  Seen by {readerIds.length} of {otherMemberIds.length}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setSeenDetailsMessageId(null)}
                                className="w-6 h-6 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 cursor-pointer"
                                aria-label="Close seen details"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="max-h-48 overflow-y-auto space-y-2">
                              {readerIds.map((uid) => {
                                const participant = activeChat.participants?.find(
                                  (p) => p.uid === uid
                                );
                                return (
                                  <div
                                    key={uid}
                                    className="flex items-center justify-between gap-2 text-xs text-gray-800 dark:text-gray-200"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <img
                                        src={
                                          participant?.photoURL ||
                                          `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                                            participant?.username || uid
                                          )}`
                                        }
                                        alt=""
                                        referrerPolicy="no-referrer"
                                        className="w-6 h-6 rounded-full object-cover shrink-0"
                                      />
                                      <span className="truncate font-medium">
                                        {getReactorName(uid)}
                                      </span>
                                    </div>
                                    <CheckCheck className="w-3.5 h-3.5 text-indigo-500 dark:text-cyan-400 shrink-0" />
                                  </div>
                                );
                              })}

                              {unseenProfiles.length > 0 && (
                                <div className="pt-2 mt-2 border-t border-gray-100 dark:border-gray-800 space-y-1.5">
                                  <p className="text-[10px] font-semibold text-gray-400 tabular-nums">
                                    Not seen yet ({unseenProfiles.length})
                                  </p>
                                  {unseenProfiles.map((member) => (
                                    <div
                                      key={member.uid}
                                      className="flex items-center gap-2 text-xs text-gray-400"
                                    >
                                      <img
                                        src={
                                          member.photoURL ||
                                          `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                                            member.username
                                          )}`
                                        }
                                        alt=""
                                        referrerPolicy="no-referrer"
                                        className="w-5 h-5 rounded-full object-cover opacity-60 shrink-0"
                                      />
                                      <span className="truncate">
                                        {member.fullName || member.username}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </React.Fragment>
              );
            })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Reply-To Preview Bar */}
          {replyingTo && (
            <div className="px-4 py-2 bg-indigo-50 dark:bg-indigo-950/60 border-t border-indigo-200 dark:border-indigo-800 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 truncate">
                <Reply className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="font-bold text-indigo-700 dark:text-indigo-300">
                  Replying to {replyingTo.senderName}:
                </span>
                <span className="text-gray-600 dark:text-gray-300 truncate">
                  {replyingTo.content}
                </span>
              </div>
              <button
                onClick={() => setReplyingTo(null)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 ml-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Edit Message Preview Bar */}
          {editingMessage && (
            <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/60 border-t border-amber-200 dark:border-amber-800 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 truncate">
                <Edit2 className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="font-bold text-amber-700 dark:text-amber-300">Editing message</span>
              </div>
              <button
                onClick={() => {
                  setEditingMessage(null);
                  setInputText('');
                }}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 ml-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Chat Upload / Action Error Banner */}
          {chatError && (
            <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/60 border-t border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="truncate">{chatError}</span>
              </div>
              <button
                type="button"
                onClick={() => setChatError(null)}
                className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-200 shrink-0 cursor-pointer"
                aria-label="Dismiss chat error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Media Upload Progress Indicator */}
          {uploadingMedia && (
            <div className="px-4 py-2 bg-indigo-50 dark:bg-indigo-950/40 flex items-center gap-3 text-xs text-indigo-600 dark:text-indigo-400">
              <span className="w-3.5 h-3.5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
              <span>Uploading attachment... {uploadProgress > 0 ? `${uploadProgress}%` : ''}</span>
            </div>
          )}

          {/* Bottom Chat Input Bar */}
          <div className="p-3 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800">
            {isRecordingVoice ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-3 h-3 rounded-full shrink-0 ${
                      isRecordingPaused ? 'bg-amber-500' : 'bg-rose-500 animate-ping'
                    }`}
                  />
                  <span className="font-mono font-bold text-xs text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                    {formatVoiceDuration(recordingSeconds)}
                  </span>
                  {/* Live Audio Waveform Bars */}
                  <div className="flex items-center gap-0.5 h-7 flex-1 max-w-[180px]" aria-label="Live voice level">
                    {waveformLevels.map((level, idx) => (
                      <span
                        key={idx}
                        className={`w-1 rounded-full transition-all duration-75 ${
                          isRecordingPaused
                            ? 'bg-amber-400/60'
                            : 'bg-rose-500 dark:bg-rose-400'
                        }`}
                        style={{ height: `${Math.max(18, level)}%` }}
                      />
                    ))}
                  </div>
                  <span className="text-[11px] font-semibold text-rose-500/80 dark:text-rose-300/80 hidden sm:inline">
                    {isRecordingPaused ? 'Paused' : 'Recording'}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={cancelVoiceRecording}
                    className="p-2 rounded-xl bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                    title="Discard recording"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePauseVoiceRecording}
                    className="p-2 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-900 transition-colors cursor-pointer"
                    title={isRecordingPaused ? 'Resume recording' : 'Pause recording'}
                  >
                    {isRecordingPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(false)}
                    className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-rose-200 dark:border-rose-700 text-rose-600 dark:text-rose-300 text-xs font-bold flex items-center gap-1 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors cursor-pointer"
                    title="Stop & Preview before sending"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(true)}
                    className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-rose-600 text-white hover:bg-rose-700 flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                    title="Stop and send voice note now"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </button>
                </div>
              </div>
            ) : recordedPreview ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-2xl">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <AudioVoicePlayer
                    src={recordedPreview.url}
                    duration={recordedPreview.duration}
                    isSender={false}
                  />
                </div>
                <div className="flex items-center justify-end gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={clearRecordedPreview}
                    className="p-2 rounded-xl bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-rose-100 hover:text-rose-600 transition-colors cursor-pointer"
                    title="Discard voice snippet"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    className="p-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:text-indigo-600 transition-colors cursor-pointer"
                    title="Re-record"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleSendRecordedPreview}
                    disabled={uploadingMedia}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-indigo-500/25 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Voice</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                {/* Attachment Picker */}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2.5 text-gray-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-2xl transition-colors"
                  title="Attach Photo, Video or Document"
                >
                  <Paperclip className="w-5 h-5" />
                </button>

                {/* Emoji Picker Button */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                    className="p-2.5 text-gray-500 hover:text-amber-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-2xl transition-colors"
                  >
                    <Smile className="w-5 h-5" />
                  </button>

                  {/* Emoji Dropdown */}
                  {showEmojiPicker && (
                    <div className="absolute bottom-full left-0 mb-2 p-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-xl grid grid-cols-6 gap-2 text-xl z-50">
                      {['😀', '😂', '😍', '🔥', '👍', '👏', '🎉', '❤️', '🙌', '😎', '🥳', '✨', '🚀', '💯', '🙏', '👀', '💡', '🌟'].map(
                        (emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              setInputText((prev) => prev + emoji);
                              setShowEmojiPicker(false);
                            }}
                            className="hover:scale-125 transition-transform"
                          >
                            {emoji}
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>

                {/* Text Input */}
                <input
                  type="text"
                  placeholder={
                    activeChat.type === 'group'
                      ? `Message ${chatTitle}...`
                      : 'Type a message...'
                  }
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  className="flex-1 py-2.5 px-4 bg-gray-100 dark:bg-gray-800 rounded-2xl text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                />

                {/* Voice Note Trigger or Send Button */}
                {inputText.trim() ? (
                  <button
                    type="submit"
                    className="p-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-500/25 transition-colors cursor-pointer"
                  >
                    <Send className="w-5 h-5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    className="p-2.5 rounded-2xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:text-rose-500 transition-colors"
                    title="Record Voice Note"
                  >
                    <Mic className="w-5 h-5" />
                  </button>
                )}
              </form>
            )}
          </div>
        </div>
      ) : (
        <div className="hidden md:flex flex-1 flex-col items-center justify-center p-8 text-center bg-gray-50/50 dark:bg-gray-950/20">
          <div className="w-16 h-16 rounded-3xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4 shadow-sm">
            <Sparkles className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-gray-900 dark:text-white">Your Messages</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm mt-1">
            Select a conversation on the left, search for a person, or create a group chat to message multiple members together.
          </p>
          <button
            type="button"
            onClick={() => setShowNewGroupModal(true)}
            className="mt-5 min-h-[42px] px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-md shadow-indigo-500/20 transition-colors cursor-pointer"
          >
            <Users className="w-4 h-4" />
            <span>Create Group Chat</span>
          </button>
        </div>
      )}

      {/* New Group Modal */}
      {showNewGroupModal && (
        <NewGroupModal
          onClose={() => setShowNewGroupModal(false)}
          onCreated={(newChatId) => {
            setActiveChatId(newChatId);
          }}
        />
      )}

      {/* Group Info & Members Modal */}
      {showGroupInfoModal && activeChat && activeChat.type === 'group' && (
        <GroupInfoModal
          chat={activeChat}
          onClose={() => setShowGroupInfoModal(false)}
          onLeaveGroup={() => {
            setShowGroupInfoModal(false);
            setActiveChatId(null);
          }}
          onDirectMessageUser={async (targetUser) => {
            if (!currentUser) return;
            const directChatId = await getOrCreateDirectChat(currentUser.uid, targetUser.uid);
            setShowGroupInfoModal(false);
            setActiveChatId(directChatId);
          }}
          onSearchMemberMessages={handleFilterByMember}
          onExportChat={() => setShowExportModal(true)}
        />
      )}

      {/* Export Chat Log Modal */}
      {showExportModal && activeChat && (
        <ExportChatModal
          chat={activeChat}
          allMessages={messages}
          filteredMessages={isMessageSearchActive ? matchedMessages : undefined}
          filterSummary={
            isMessageSearchActive
              ? [
                  searchSenderFilter
                    ? `From ${searchSenderFilter.fullName || searchSenderFilter.username}`
                    : '',
                  trimmedSearch ? `Keyword "${searchInChatQuery.trim()}"` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              : undefined
          }
          onClose={() => setShowExportModal(false)}
        />
      )}

      {/* In-App Image Attachment Lightbox */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImageUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Close image preview"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxImageUrl}
            alt="Full preview"
            className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
