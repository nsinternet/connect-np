import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  X,
  Maximize2,
  Send,
  Square,
  Globe,
  Zap,
  Brain,
  Copy,
  Check,
  Plus,
  Loader2,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  AiChatMessage,
  AiChatSource,
  AiSpeedMode,
} from '../../types';
import {
  buildSessionTitle,
  createAiChatSession,
  streamAiChatReply,
  updateAiChatSession,
} from '../../services/aiChatService';
import { AiThinkingBox, FormattedAiMessage } from './AiMarkdown';

interface AiSidePanelProps {
  isOpen: boolean;
  onClose: () => void;
  onExpandFullView: () => void;
}

const SIDE_QUICK_PROMPTS = [
  'नेपालको आजको मौसम र मुख्य अपडेट कसरी हेर्ने?',
  'Summarize Lok Sewa key topics in 5 bullet points',
  'Write a fast, polite reply in Nepali & English',
];

export const AiSidePanel: React.FC<AiSidePanelProps> = ({
  isOpen,
  onClose,
  onExpandFullView,
}) => {
  const { currentUser, userProfile } = useAuth();

  const [speed, setSpeed] = useState<AiSpeedMode>('fast');
  const [useWebSearch, setUseWebSearch] = useState(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [messages, isStreaming]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  if (!isOpen) return null;

  const handleStop = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
  };

  const handleNewSideChat = () => {
    if (isStreaming) handleStop();
    setSessionId(null);
    setMessages([]);
    setErrorMsg(null);
  };

  const handleSend = async (overrideText?: string) => {
    if (!currentUser || isStreaming) return;
    const text = (overrideText ?? input).trim();
    if (!text) return;

    const nowIso = new Date().toISOString();
    const userMsg: AiChatMessage = {
      id: `su_${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: nowIso,
    };
    const assistantId = `sa_${Date.now()}`;
    const placeholder: AiChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      thinking: '',
      createdAt: nowIso,
    };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, placeholder]);
    if (!overrideText) setInput('');
    setErrorMsg(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    let accText = '';
    let accThinking = '';
    let accSources: AiChatSource[] = [];

    try {
      const res = await streamAiChatReply({
        messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        mode: 'general',
        provider: 'auto',
        speed,
        useWebSearch,
        userName: userProfile?.fullName || undefined,
        signal: controller.signal,
        onThinking: (chunk) => {
          accThinking += chunk;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, thinking: accThinking } : m
            )
          );
        },
        onDelta: (chunk) => {
          accText += chunk;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: accText } : m
            )
          );
        },
        onSources: (sources) => {
          accSources = sources;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, sources } : m))
          );
        },
      });

      const finalAssistant: AiChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: res.fullText || accText || 'No reply received.',
        ...(res.thinking || accThinking ? { thinking: res.thinking || accThinking } : {}),
        ...(typeof res.latencyMs === 'number' ? { latencyMs: res.latencyMs } : {}),
        ...(res.sources.length > 0 || accSources.length > 0
          ? { sources: res.sources.length > 0 ? res.sources : accSources }
          : {}),
        createdAt: new Date().toISOString(),
      };

      const finalList = [...nextHistory, finalAssistant];
      setMessages(finalList);

      if (sessionId) {
        updateAiChatSession(sessionId, { messages: finalList }).catch(() => {});
      } else {
        createAiChatSession({
          userId: currentUser.uid,
          title: buildSessionTitle(text),
          mode: 'general',
          messages: finalList,
        })
          .then((created) => setSessionId(created.id))
          .catch(() => {});
      }
    } catch (err: unknown) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (!isAbort) {
        setErrorMsg(err instanceof Error ? err.message : 'AI request failed.');
        setMessages((prev) =>
          prev.filter((m) => !(m.id === assistantId && !m.content.trim()))
        );
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const panelBody = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0E1320] text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="shrink-0 px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#003893] to-[#DC143C] text-white flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold truncate">Connect Nepal AI</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              Fast Reply · AI Thinking
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleNewSideChat}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="New Side Chat"
            aria-label="New side chat"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onExpandFullView}
            className="p-1.5 rounded-lg text-slate-500 hover:text-[#003893] dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="Expand to Full AI Chat"
            aria-label="Expand to full AI chat"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
            title="Close AI Side Panel"
            aria-label="Close AI side panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Compact Fast / Thinking & Web Search Bar */}
      <div className="shrink-0 px-3 py-2 border-b border-slate-200/70 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0B101B]">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 bg-white dark:bg-[#151C2E] border border-slate-200 dark:border-slate-700/80 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setSpeed('fast')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                speed === 'fast'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Zap className="w-3 h-3" />
              <span>Fast</span>
            </button>
            <button
              type="button"
              onClick={() => setSpeed('thinking')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                speed === 'thinking'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Brain className="w-3 h-3" />
              <span>Thinking</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setUseWebSearch((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border cursor-pointer ${
              useWebSearch
                ? 'bg-[#003893] border-[#003893] text-white'
                : 'bg-white dark:bg-[#151C2E] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Globe className="w-3 h-3" />
            <span>Web</span>
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {messages.length === 0 ? (
          <div className="py-4 space-y-3">
            <div className="text-center px-2">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                Instant Side AI — Always Ready
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Ask anything while browsing News, Live TV, Radio, or E-Library.
              </p>
            </div>
            <div className="space-y-1.5">
              {SIDE_QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  className="w-full p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#131A2B] hover:border-[#003893]/50 text-left text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const isLast = idx === messages.length - 1;
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[92%] ${
                    isUser
                      ? 'rounded-2xl rounded-tr-sm px-3 py-2 bg-[#003893] text-white text-[13px]'
                      : 'rounded-2xl rounded-tl-sm px-3 py-2.5 bg-slate-50 dark:bg-[#131A2B] border border-slate-200/80 dark:border-slate-800 w-full'
                  }`}
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap break-words leading-snug">
                      {msg.content}
                    </p>
                  ) : (
                    <div>
                      {(typeof msg.latencyMs === 'number' || (msg.content && !(isStreaming && isLast))) && (
                        <div className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 mb-1.5 flex items-center justify-between gap-2">
                          <span className="truncate">
                            Connect Nepal AI
                            {typeof msg.latencyMs === 'number'
                              ? ` · ${(msg.latencyMs / 1000).toFixed(1)}s`
                              : ''}
                          </span>
                          {msg.content && !(isStreaming && isLast) && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(msg.content).catch(() => {});
                                setCopiedId(msg.id);
                                setTimeout(() => setCopiedId(null), 1500);
                              }}
                              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              title="Copy reply"
                            >
                              {copiedId === msg.id ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      )}

                      {msg.thinking && (
                        <AiThinkingBox
                          thinking={msg.thinking}
                          isActive={isStreaming && isLast && !msg.content}
                        />
                      )}

                      {!msg.content && isStreaming && isLast ? (
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 py-1">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#003893] dark:text-blue-400" />
                          <span>
                            {speed === 'thinking' ? 'Thinking...' : 'Replying fast...'}
                          </span>
                        </div>
                      ) : (
                        <FormattedAiMessage content={msg.content} compact />
                      )}

                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap gap-1">
                          {msg.sources.slice(0, 3).map((s) => (
                            <a
                              key={s.url}
                              href={s.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-slate-800 text-[10px] font-semibold text-[#003893] dark:text-blue-300 max-w-[160px]"
                            >
                              <span className="truncate">{s.domain || s.title}</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Inline Error */}
      {errorMsg && (
        <div className="shrink-0 px-3 pb-2">
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-700 dark:text-rose-300 flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span className="break-words">{errorMsg}</span>
          </div>
        </div>
      )}

      {/* Composer */}
      <div className="shrink-0 p-2.5 border-t border-slate-200/80 dark:border-slate-800">
        <div className="flex items-end gap-1.5 bg-slate-100 dark:bg-[#151C2E] border border-slate-200 dark:border-slate-700 rounded-xl p-1.5">
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Ask AI fast..."
            disabled={isStreaming}
            className="flex-1 max-h-24 min-h-[36px] py-1.5 px-2 bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none resize-none"
          />
          {isStreaming ? (
            <button
              type="button"
              onClick={handleStop}
              className="min-h-[36px] min-w-[36px] rounded-lg bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Stop response"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!input.trim()}
              onClick={() => handleSend()}
              className="min-h-[36px] min-w-[36px] rounded-lg bg-gradient-to-r from-[#003893] to-[#DC143C] disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Send side message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Docked Right Side Panel */}
      <aside className="hidden xl:flex flex-col w-[360px] shrink-0 border-l border-slate-200/80 dark:border-slate-800/90 h-[calc(100vh-4rem)] sticky top-16">
        {panelBody}
      </aside>

      {/* Mobile / Tablet Slide-Over Side Panel */}
      <div className="xl:hidden fixed inset-0 z-50 flex justify-end">
        <div
          className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
          onClick={onClose}
        />
        <div className="relative w-full max-w-[380px] h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 z-10">
          {panelBody}
        </div>
      </div>
    </>
  );
};
