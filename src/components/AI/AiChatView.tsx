import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  Send,
  Plus,
  Trash2,
  Globe,
  ImagePlus,
  X,
  Copy,
  Check,
  RotateCcw,
  Square,
  History,
  MessageSquare,
  ExternalLink,
  AlertCircle,
  Loader2,
  PanelRight,
  Wand2,
  Download,
  FileCode2,
  Maximize2,
  Palette,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  AiChatMessage,
  AiChatMode,
  AiChatSession,
  AiChatSource,
  AiGeneratedImage,
  AiImageAspectRatio,
  AiImageStyle,
  AiSpeedMode,
} from '../../types';
import {
  AiImageAttachmentPayload,
  buildSessionTitle,
  createAiChatSession,
  deleteAiChatSession,
  streamAiChatReply,
  subscribeToMyAiChatSessions,
  updateAiChatSession,
} from '../../services/aiChatService';
import { isImageFile } from '../../services/storageService';
import {
  AI_IMAGE_RATIOS,
  AI_IMAGE_STYLES,
  downloadGeneratedImageAsPng,
  downloadGeneratedImageAsSvg,
  generateAiImage,
  saveAiImageToGallery,
} from '../../services/aiImageService';
import {
  AiThinkingBox,
  compressImageForAi,
  FormattedAiMessage,
  MODE_CONFIGS,
  SPEED_OPTIONS,
} from './AiMarkdown';

interface AiChatViewProps {
  aiSideOpen?: boolean;
  onToggleAiSide?: () => void;
  onOpenImageStudio?: () => void;
}

export const AiChatView: React.FC<AiChatViewProps> = ({
  aiSideOpen = false,
  onToggleAiSide,
  onOpenImageStudio,
}) => {
  const { currentUser, userProfile } = useAuth();

  const [speed, setSpeed] = useState<AiSpeedMode>('fast');
  const [sessions, setSessions] = useState<AiChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [mode, setMode] = useState<AiChatMode>('general');
  const [useWebSearch, setUseWebSearch] = useState(false);

  const [input, setInput] = useState('');
  const [attachedImage, setAttachedImage] = useState<{
    payload: AiImageAttachmentPayload;
    previewUrl: string;
    name: string;
  } | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [imageGenMode, setImageGenMode] = useState(false);
  const [imageStyle, setImageStyle] = useState<AiImageStyle>('nepali_heritage');
  const [imageAspectRatio, setImageAspectRatio] = useState<AiImageAspectRatio>('1:1');
  const [lightboxImage, setLightboxImage] = useState<AiGeneratedImage | null>(null);
  const [downloadingPngId, setDownloadingPngId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showMobileHistory, setShowMobileHistory] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Sync user's private AI chat sessions from Firestore
  useEffect(() => {
    if (!currentUser) {
      setSessions([]);
      return;
    }
    const unsub = subscribeToMyAiChatSessions(currentUser.uid, (list) => {
      setSessions(list);
    });
    return () => unsub();
  }, [currentUser?.uid]);

  // Auto-scroll to latest message while chatting or streaming
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [messages, isStreaming]);

  // Abort in-flight stream on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const currentModeConfig =
    MODE_CONFIGS.find((m) => m.id === mode) || MODE_CONFIGS[0];

  const handleSelectSession = (session: AiChatSession) => {
    if (isStreaming) {
      abortRef.current?.abort();
      setIsStreaming(false);
    }
    setActiveSessionId(session.id);
    setMessages(session.messages || []);
    setMode(session.mode || 'general');
    setErrorBanner(null);
    setConfirmDeleteId(null);
    setShowMobileHistory(false);
  };

  const handleStartNewChat = () => {
    if (isStreaming) {
      abortRef.current?.abort();
      setIsStreaming(false);
    }
    setActiveSessionId(null);
    setMessages([]);
    setErrorBanner(null);
    setAttachedImage(null);
    setShowMobileHistory(false);
    textareaRef.current?.focus();
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await deleteAiChatSession(sessionId);
      if (activeSessionId === sessionId) {
        setActiveSessionId(null);
        setMessages([]);
      }
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Could not delete conversation.'
      );
    }
  };

  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isImageFile(file)) {
      setErrorBanner('Please select an image file (JPG, PNG, or WebP).');
      return;
    }
    setErrorBanner(null);
    try {
      const processed = await compressImageForAi(file);
      setAttachedImage(processed);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Could not process the selected image.'
      );
    }
  };

  const handleCopyMessage = (msgId: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedMsgId(msgId);
    setTimeout(() => setCopiedMsgId(null), 1800);
  };

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
  };

  const handleDownloadGeneratedPng = async (item: AiGeneratedImage) => {
    setDownloadingPngId(item.id);
    setErrorBanner(null);
    try {
      await downloadGeneratedImageAsPng(item, 2);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'PNG download failed. Try SVG download instead.'
      );
    } finally {
      setDownloadingPngId(null);
    }
  };

  const generateImageInChat = async (
    rawPrompt: string,
    baseHistory?: AiChatMessage[],
    overrideSessionId?: string | null
  ) => {
    if (!currentUser || isStreaming) return;
    const cleanPrompt = rawPrompt.trim();
    if (!cleanPrompt) return;

    const priorMessages = baseHistory ?? messages;
    const nowIso = new Date().toISOString();
    const styleLabel =
      AI_IMAGE_STYLES.find((s) => s.id === imageStyle)?.label || imageStyle;

    const userMsg: AiChatMessage = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      content: `/imagine ${cleanPrompt}`,
      createdAt: nowIso,
    };

    const assistantMsgId = `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const placeholderAssistant: AiChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      createdAt: nowIso,
    };

    const conversationWithUser = [...priorMessages, userMsg];
    setMessages([...conversationWithUser, placeholderAssistant]);
    if (!baseHistory) {
      setInput('');
      setAttachedImage(null);
    }
    setErrorBanner(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const generated = await generateAiImage({
        prompt: cleanPrompt,
        style: imageStyle,
        aspectRatio: imageAspectRatio,
        signal: controller.signal,
      });

      // Also save to user's personal AI Images gallery
      saveAiImageToGallery(currentUser.uid, generated);

      const finalAssistantMsg: AiChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: `**${generated.title}** — ${generated.caption} _(${styleLabel} · ${generated.aspectRatio})_`,
        generatedImage: generated,
        ...(typeof generated.latencyMs === 'number'
          ? { latencyMs: generated.latencyMs }
          : {}),
        createdAt: new Date().toISOString(),
      };

      const finalMessages = [...conversationWithUser, finalAssistantMsg];
      setMessages(finalMessages);

      const targetSessionId =
        overrideSessionId !== undefined ? overrideSessionId : activeSessionId;
      if (targetSessionId) {
        await updateAiChatSession(targetSessionId, {
          mode,
          messages: finalMessages,
        });
      } else {
        const created = await createAiChatSession({
          userId: currentUser.uid,
          title: buildSessionTitle(`Image: ${cleanPrompt}`),
          mode,
          messages: finalMessages,
        });
        setActiveSessionId(created.id);
      }
    } catch (err: unknown) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (isAbort) {
        setMessages(conversationWithUser);
      } else {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : 'Could not generate image right now. Please try again.'
        );
        setMessages((prev) =>
          prev.filter((m) => !(m.id === assistantMsgId && !m.content.trim()))
        );
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const sendMessage = async (
    overrideText?: string,
    baseHistory?: AiChatMessage[],
    overrideSessionId?: string | null
  ) => {
    if (!currentUser || isStreaming) return;

    const rawText = typeof overrideText === 'string' ? overrideText : input;
    const trimmed = rawText.trim();
    const imageToSend = baseHistory ? null : attachedImage;

    // Route to inline image generator if Image Mode is active or user typed /imagine
    const slashImagineMatch = trimmed.match(/^\/(?:imagine|image|draw)\s+([\s\S]+)$/i);
    if (slashImagineMatch && slashImagineMatch[1].trim()) {
      await generateImageInChat(
        slashImagineMatch[1].trim(),
        baseHistory,
        overrideSessionId
      );
      return;
    }
    if (imageGenMode && !imageToSend && trimmed) {
      await generateImageInChat(trimmed, baseHistory, overrideSessionId);
      return;
    }

    if (!trimmed && !imageToSend) return;

    const promptText =
      trimmed || 'Please analyze this image and explain what you see.';

    const priorMessages = baseHistory ?? messages;
    const nowIso = new Date().toISOString();

    const userMsg: AiChatMessage = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      content: promptText,
      createdAt: nowIso,
      ...(imageToSend ? { hasImage: true, imageName: imageToSend.name } : {}),
    };

    const assistantMsgId = `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const placeholderAssistant: AiChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      thinking: '',
      createdAt: nowIso,
    };

    const conversationWithUser = [...priorMessages, userMsg];
    setMessages([...conversationWithUser, placeholderAssistant]);
    if (!baseHistory) {
      setInput('');
      setAttachedImage(null);
    }
    setErrorBanner(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    let accumulatedText = '';
    let accumulatedThinking = '';
    let collectedSources: AiChatSource[] = [];

    try {
      const result = await streamAiChatReply({
        messages: conversationWithUser.map((m) => ({
          role: m.role,
          content: m.content,
        })),
        mode,
        provider: 'auto',
        speed,
        useWebSearch,
        userName: userProfile?.fullName || undefined,
        image: imageToSend?.payload || null,
        signal: controller.signal,
        onThinking: (chunk) => {
          accumulatedThinking += chunk;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, thinking: accumulatedThinking } : m
            )
          );
        },
        onDelta: (chunk) => {
          accumulatedText += chunk;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, content: accumulatedText } : m
            )
          );
        },
        onSources: (sources) => {
          collectedSources = sources;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, sources } : m
            )
          );
        },
      });

      const finalText = result.fullText || accumulatedText;
      const finalThinking = result.thinking || accumulatedThinking;
      const finalSources =
        result.sources.length > 0 ? result.sources : collectedSources;

      const finalAssistantMsg: AiChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content:
          finalText ||
          'I did not receive a text reply. Please try rephrasing your question.',
        ...(finalThinking ? { thinking: finalThinking } : {}),
        ...(typeof result.latencyMs === 'number' ? { latencyMs: result.latencyMs } : {}),
        ...(finalSources.length > 0 ? { sources: finalSources } : {}),
        createdAt: new Date().toISOString(),
      };

      const finalMessages = [...conversationWithUser, finalAssistantMsg];
      setMessages(finalMessages);

      // Persist session to Firestore
      const targetSessionId =
        overrideSessionId !== undefined ? overrideSessionId : activeSessionId;
      if (targetSessionId) {
        await updateAiChatSession(targetSessionId, {
          mode,
          messages: finalMessages,
        });
      } else {
        const created = await createAiChatSession({
          userId: currentUser.uid,
          title: buildSessionTitle(promptText),
          mode,
          messages: finalMessages,
        });
        setActiveSessionId(created.id);
      }
    } catch (err: unknown) {
      const isAbort =
        err instanceof DOMException && err.name === 'AbortError';

      if (isAbort) {
        if (accumulatedText.trim()) {
          const partialMessages: AiChatMessage[] = [
            ...conversationWithUser,
            {
              id: assistantMsgId,
              role: 'assistant',
              content: accumulatedText,
              ...(accumulatedThinking ? { thinking: accumulatedThinking } : {}),
              ...(collectedSources.length > 0 ? { sources: collectedSources } : {}),
              createdAt: new Date().toISOString(),
            },
          ];
          setMessages(partialMessages);
          const targetSessionId =
            overrideSessionId !== undefined ? overrideSessionId : activeSessionId;
          if (targetSessionId) {
            updateAiChatSession(targetSessionId, {
              mode,
              messages: partialMessages,
            }).catch(() => {});
          } else {
            createAiChatSession({
              userId: currentUser.uid,
              title: buildSessionTitle(promptText),
              mode,
              messages: partialMessages,
            })
              .then((created) => setActiveSessionId(created.id))
              .catch(() => {});
          }
        } else {
          setMessages(conversationWithUser);
        }
      } else {
        const message =
          err instanceof Error
            ? err.message
            : 'Could not reach Connect Nepal AI. Please try again.';
        setErrorBanner(message);
        setMessages((prev) =>
          prev.filter((m) => !(m.id === assistantMsgId && !m.content.trim()))
        );
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleRegenerateLast = () => {
    if (isStreaming || messages.length === 0) return;
    let lastUserIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx < 0) return;
    const lastPrompt = messages[lastUserIdx].content;
    const historyBefore = messages.slice(0, lastUserIdx);
    sendMessage(lastPrompt, historyBefore, activeSessionId);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const historyListContent = (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleStartNewChat}
          className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#003893] to-[#DC143C] hover:opacity-95 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>New Chat</span>
        </button>
        {showMobileHistory && (
          <button
            type="button"
            onClick={() => setShowMobileHistory(false)}
            className="lg:hidden p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close history"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="px-3.5 pt-3 pb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
        <span>Saved Chats</span>
        <span className="tabular-nums">{sessions.length}</span>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1">
        {sessions.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <MessageSquare className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              No saved chats yet
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
              Start a conversation and it will sync privately to your account.
            </p>
          </div>
        ) : (
          sessions.map((session) => {
            const isSelected = activeSessionId === session.id;
            const isConfirming = confirmDeleteId === session.id;
            return (
              <div
                key={session.id}
                className={`group rounded-xl transition-colors ${
                  isSelected
                    ? 'bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/70'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800/70 border border-transparent'
                }`}
              >
                {isConfirming ? (
                  <div className="p-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 truncate">
                      Delete chat?
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDeleteSession(session.id)}
                        className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 pr-1.5">
                    <button
                      type="button"
                      onClick={() => handleSelectSession(session)}
                      className="flex-1 min-w-0 px-3 py-2.5 text-left cursor-pointer"
                    >
                      <p
                        className={`text-xs font-semibold truncate ${
                          isSelected
                            ? 'text-[#003893] dark:text-blue-300'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {session.title}
                      </p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                        {session.messages?.length || 0} msgs ·{' '}
                        {new Date(session.updatedAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(session.id);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 opacity-70 group-hover:opacity-100 transition-all cursor-pointer"
                      aria-label="Delete conversation"
                      title="Delete chat"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="h-[calc(100vh-4rem-4rem)] lg:h-[calc(100vh-4rem)] flex overflow-hidden bg-[#F7F8FC] dark:bg-[#090D16]">
      {/* Desktop Chat History Rail */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#0E1320]">
        {historyListContent}
      </aside>

      {/* Mobile Chat History Drawer */}
      {showMobileHistory && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setShowMobileHistory(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0E1320] h-full shadow-2xl border-r border-slate-200 dark:border-slate-800 z-10">
            {historyListContent}
          </div>
        </div>
      )}

      {/* Main AI Chat Workspace */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top Controls Bar */}
        <div className="shrink-0 px-4 sm:px-6 py-3 border-b border-slate-200/80 dark:border-slate-800/90 bg-white/95 dark:bg-[#0E1320]/95 backdrop-blur-md space-y-2.5">
          <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setShowMobileHistory(true)}
                className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                title="Chat History"
                aria-label="Open chat history"
              >
                <History className="w-4 h-4" />
              </button>
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#003893] to-[#DC143C] flex items-center justify-center text-white shadow-sm shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                  Connect Nepal AI
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Fast Reply · AI Thinking · Nepali &amp; English
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Speed & Thinking Switcher */}
              <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 dark:bg-[#151C2E] border border-slate-200/80 dark:border-slate-700/80">
                {SPEED_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = speed === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSpeed(opt.id)}
                      title={opt.desc}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? opt.id === 'fast'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : opt.id === 'thinking'
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'bg-[#003893] text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setUseWebSearch((v) => !v)}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                  useWebSearch
                    ? 'bg-[#003893] border-[#003893] text-white shadow-sm'
                    : 'bg-slate-50 dark:bg-[#151C2E] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#003893]/50'
                }`}
                title="Search live web sources for up-to-date answers"
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Web</span>
                <span className="text-[10px] opacity-90">
                  {useWebSearch ? 'ON' : 'OFF'}
                </span>
              </button>

              {onOpenImageStudio && (
                <button
                  type="button"
                  onClick={onOpenImageStudio}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border bg-slate-50 dark:bg-[#151C2E] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#003893]/60 transition-colors cursor-pointer whitespace-nowrap"
                  title="Open full AI Image Studio"
                >
                  <Palette className="w-3.5 h-3.5 text-[#DC143C] shrink-0" />
                  <span className="hidden sm:inline">Image Studio</span>
                </button>
              )}

              {onToggleAiSide && (
                <button
                  type="button"
                  onClick={onToggleAiSide}
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                    aiSideOpen
                      ? 'bg-[#DC143C] border-[#DC143C] text-white'
                      : 'bg-slate-50 dark:bg-[#151C2E] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#DC143C]/60'
                  }`}
                  title="Keep AI Side Panel open while browsing other tabs"
                >
                  <PanelRight className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">
                    AI Side {aiSideOpen ? 'ON' : 'OFF'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Assistant Mode Row */}
          <div className="max-w-4xl mx-auto flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {MODE_CONFIGS.map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-xs'
                      : 'bg-slate-100 dark:bg-[#151C2E] text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-4xl mx-auto">
            {messages.length === 0 ? (
              <div className="py-6 sm:py-10">
                <div className="max-w-2xl mx-auto text-center">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#003893] to-[#DC143C] text-white flex items-center justify-center shadow-lg shadow-[#003893]/20 mb-4">
                    <Bot className="w-7 h-7" />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    नमस्ते{userProfile?.fullName ? `, ${userProfile.fullName.split(' ')[0]}` : ''}! How can I help today?
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                    {currentModeConfig.shortDesc}. Switch between <strong>Fast Reply</strong> and <strong>AI Thinking</strong> in Nepali or English — or attach a photo.
                  </p>
                </div>

                {/* Quick Starter Prompts */}
                <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-3xl mx-auto">
                  {currentModeConfig.prompts.map((prompt) => (
                    <button
                      key={prompt.title}
                      type="button"
                      onClick={() => sendMessage(prompt.text)}
                      className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111726] hover:border-[#003893]/60 dark:hover:border-blue-500/60 hover:shadow-md transition-all text-left group cursor-pointer"
                    >
                      <p className="text-xs font-extrabold text-[#003893] dark:text-blue-400 group-hover:text-[#DC143C] dark:group-hover:text-rose-400 transition-colors">
                        {prompt.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2 leading-relaxed">
                        {prompt.text}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-5 pb-4">
                {messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  const isLastAssistant =
                    !isUser && idx === messages.length - 1;

                  return (
                    <div
                      key={msg.id}
                      className={`flex gap-3 ${
                        isUser ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {!isUser && (
                        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#003893] to-[#DC143C] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                          <Bot className="w-4 h-4" />
                        </div>
                      )}

                      <div
                        className={`max-w-[88%] sm:max-w-[82%] ${
                          isUser
                            ? 'rounded-2xl rounded-tr-sm px-4 py-3 bg-[#003893] text-white shadow-sm'
                            : 'rounded-2xl rounded-tl-sm px-4 py-3.5 bg-white dark:bg-[#111726] border border-slate-200/90 dark:border-slate-800 shadow-xs'
                        }`}
                      >
                        {isUser ? (
                          <div className="space-y-1.5">
                            {msg.hasImage && (
                              <div className="text-[11px] font-semibold text-blue-100 flex items-center gap-1.5">
                                <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">
                                  Photo attached{msg.imageName ? `: ${msg.imageName}` : ''}
                                </span>
                              </div>
                            )}
                            <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                              {msg.content}
                            </p>
                          </div>
                        ) : (
                          <div>
                            {/* Clean Response Speed Readout */}
                            {typeof msg.latencyMs === 'number' && (
                              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                                <span className="text-slate-600 dark:text-slate-300 font-bold">
                                  Connect Nepal AI
                                </span>
                                <span>·</span>
                                <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                                  {(msg.latencyMs / 1000).toFixed(1)}s
                                </span>
                              </div>
                            )}

                            {/* Live / Collapsible AI Thinking Trace */}
                            {msg.thinking && (
                              <AiThinkingBox
                                thinking={msg.thinking}
                                isActive={isStreaming && isLastAssistant && !msg.content}
                              />
                            )}

                            {!msg.content && !msg.generatedImage && isStreaming && isLastAssistant ? (
                              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-1">
                                <Loader2 className="w-4 h-4 animate-spin text-[#003893] dark:text-blue-400" />
                                <span>
                                  {imageGenMode
                                    ? 'Crafting your custom AI image...'
                                    : useWebSearch
                                    ? 'Searching live web & generating answer...'
                                    : speed === 'thinking'
                                    ? 'Deep AI Thinking in progress...'
                                    : 'Generating fast reply...'}
                                </span>
                              </div>
                            ) : (
                              <>
                                {msg.generatedImage && (
                                  <div className="mb-3 rounded-xl overflow-hidden border border-slate-200/90 dark:border-slate-700/80 bg-slate-950">
                                    <div className="relative flex items-center justify-center p-2 bg-slate-950">
                                      <img
                                        src={msg.generatedImage.svgDataUrl}
                                        alt={msg.generatedImage.title}
                                        referrerPolicy="no-referrer"
                                        onClick={() => setLightboxImage(msg.generatedImage!)}
                                        className="max-h-[360px] w-auto max-w-full rounded-lg object-contain cursor-zoom-in"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setLightboxImage(msg.generatedImage!)}
                                        className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white border border-white/15 cursor-pointer"
                                        title="Full-screen preview"
                                        aria-label="Full-screen preview"
                                      >
                                        <Maximize2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                    <div className="px-3 py-2 bg-slate-50 dark:bg-[#151C2E] border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                                        {msg.generatedImage.title}
                                      </span>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                          type="button"
                                          disabled={downloadingPngId === msg.generatedImage.id}
                                          onClick={() =>
                                            handleDownloadGeneratedPng(msg.generatedImage!)
                                          }
                                          className="px-2.5 py-1 rounded-lg bg-[#003893] hover:bg-[#002d75] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                        >
                                          {downloadingPngId === msg.generatedImage.id ? (
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                          ) : (
                                            <Download className="w-3 h-3" />
                                          )}
                                          <span>PNG</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            downloadGeneratedImageAsSvg(msg.generatedImage!)
                                          }
                                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                        >
                                          <FileCode2 className="w-3 h-3" />
                                          <span>SVG</span>
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                )}
                                <FormattedAiMessage content={msg.content} />
                              </>
                            )}

                            {/* Grounded Web Sources */}
                            {msg.sources && msg.sources.length > 0 && (
                              <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5 flex items-center gap-1.5">
                                  <Globe className="w-3 h-3" />
                                  <span>Verified Web Sources</span>
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {msg.sources.map((src) => (
                                    <a
                                      key={src.url}
                                      href={src.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:text-[#003893] dark:hover:text-blue-300 transition-colors max-w-[240px]"
                                    >
                                      <span className="truncate">
                                        {src.domain || src.title}
                                      </span>
                                      <ExternalLink className="w-3 h-3 shrink-0" />
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Message Actions */}
                            {msg.content && !(isStreaming && isLastAssistant) && (
                              <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/70 flex items-center gap-3 text-[11px] text-slate-400 dark:text-slate-500">
                                <button
                                  type="button"
                                  onClick={() => handleCopyMessage(msg.id, msg.content)}
                                  className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 font-semibold cursor-pointer"
                                >
                                  {copiedMsgId === msg.id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                                      <span className="text-emerald-600 dark:text-emerald-400">
                                        Copied
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>

                                {isLastAssistant && (
                                  <button
                                    type="button"
                                    onClick={handleRegenerateLast}
                                    className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 font-semibold cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Regenerate</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* Inline Error Banner */}
        {errorBanner && (
          <div className="shrink-0 px-4 sm:px-6 pb-2">
            <div className="max-w-4xl mx-auto px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="break-words">{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer shrink-0"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Composer Dock */}
        <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#0E1320]">
          <div className="max-w-4xl mx-auto">
            {attachedImage && (
              <div className="mb-2.5 flex items-center gap-2.5 p-2 rounded-xl bg-slate-100 dark:bg-[#151C2E] border border-slate-200 dark:border-slate-700 w-fit max-w-full">
                <img
                  src={attachedImage.previewUrl}
                  alt={attachedImage.name}
                  className="w-11 h-11 rounded-lg object-cover shrink-0"
                />
                <div className="min-w-0 pr-1">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate max-w-[180px]">
                    {attachedImage.name}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    Ready for AI vision analysis
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  aria-label="Remove attached image"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Inline Image Generator Controls Strip */}
            {imageGenMode && (
              <div className="mb-2.5 p-2.5 rounded-xl bg-gradient-to-r from-blue-50/90 to-rose-50/80 dark:from-[#12192D] dark:to-[#1C1224] border border-blue-200/80 dark:border-blue-900/60 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#003893] dark:text-blue-300">
                    <Wand2 className="w-3.5 h-3.5 text-[#DC143C]" />
                    <span>Image Generation Mode</span>
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      (or type /imagine anytime)
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {AI_IMAGE_RATIOS.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setImageAspectRatio(r.id)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                          imageAspectRatio === r.id
                            ? 'bg-[#003893] text-white'
                            : 'bg-white/80 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 hover:bg-white'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setImageGenMode(false)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      aria-label="Exit image generation mode"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {AI_IMAGE_STYLES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setImageStyle(s.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 border cursor-pointer transition-colors ${
                        imageStyle === s.id
                          ? 'bg-[#DC143C] border-[#DC143C] text-white'
                          : 'bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#003893]/50'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full bg-gradient-to-br ${s.swatch}`}
                      />
                      <span>{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-end gap-2 bg-slate-100 dark:bg-[#151C2E] border border-slate-200/90 dark:border-slate-700/90 focus-within:border-[#003893] dark:focus-within:border-blue-500 rounded-2xl p-2 transition-colors">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePickImage}
                className="hidden"
              />
              <button
                type="button"
                disabled={isStreaming}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[42px] min-w-[42px] rounded-xl text-slate-500 dark:text-slate-400 hover:text-[#003893] dark:hover:text-blue-400 hover:bg-white dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0 disabled:opacity-40 cursor-pointer"
                title="Attach photo for AI vision Q&A"
                aria-label="Attach photo"
              >
                <ImagePlus className="w-5 h-5" />
              </button>

              <button
                type="button"
                disabled={isStreaming}
                onClick={() => setImageGenMode((v) => !v)}
                className={`min-h-[42px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold transition-colors shrink-0 disabled:opacity-40 cursor-pointer ${
                  imageGenMode
                    ? 'bg-gradient-to-r from-[#003893] to-[#DC143C] text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#DC143C] dark:hover:text-rose-400 hover:bg-white dark:hover:bg-slate-800'
                }`}
                title="Generate custom AI image directly in chat"
                aria-label="Toggle AI image generation mode"
              >
                <Wand2 className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Image</span>
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  imageGenMode
                    ? 'Describe the custom image to generate (Nepali or English)...'
                    : mode === 'nepali'
                    ? 'नेपाली वा अंग्रेजीमा प्रश्न सोध्नुहोस् (वा /imagine लेखेर चित्र बनाउनुहोस्)...'
                    : `Ask Connect Nepal AI (${
                        speed === 'thinking'
                          ? 'Deep Thinking'
                          : speed === 'balanced'
                          ? 'Balanced'
                          : 'Fast Reply'
                      }) or type /imagine...`
                }
                disabled={isStreaming}
                className="flex-1 max-h-36 min-h-[42px] py-2.5 px-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 dark:placeholder-slate-400 focus:outline-none resize-none leading-snug"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStopStreaming}
                  className="min-h-[42px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!input.trim() && !attachedImage}
                  onClick={() => sendMessage()}
                  className="min-h-[42px] min-w-[42px] px-3.5 rounded-xl bg-gradient-to-r from-[#003893] to-[#DC143C] hover:opacity-95 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm shrink-0 cursor-pointer whitespace-nowrap"
                  aria-label={imageGenMode ? 'Generate image' : 'Send message'}
                >
                  {imageGenMode ? (
                    <>
                      <Wand2 className="w-4 h-4" />
                      <span className="hidden sm:inline">Generate</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span className="hidden sm:inline">Send</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1.5 text-center">
              AI responses are generated automatically and may occasionally be inaccurate — verify critical legal, medical, or financial details.
            </p>
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox for Chat Generated Images */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="max-w-5xl w-full max-h-[92vh] bg-[#0E1320] border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-white truncate">
                  {lightboxImage.title}
                </p>
                <p className="text-xs text-slate-400 truncate">
                  {lightboxImage.prompt}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadGeneratedPng(lightboxImage)}
                  className="px-3 py-1.5 rounded-xl bg-[#003893] hover:bg-[#002d75] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadGeneratedImageAsSvg(lightboxImage)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>SVG</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-950">
              <img
                src={lightboxImage.svgDataUrl}
                alt={lightboxImage.title}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] w-auto max-w-full rounded-xl shadow-2xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
