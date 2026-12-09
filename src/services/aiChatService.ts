import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';
import {
  AiChatMessage,
  AiChatMode,
  AiChatSession,
  AiChatSource,
  AiProviderId,
  AiProviderStatus,
  AiSpeedMode,
} from '../types';

const AI_SESSIONS_COLLECTION = 'ai_chat_sessions';
const MAX_STORED_MESSAGES = 80;

export interface AiImageAttachmentPayload {
  mimeType: string;
  data: string; // raw base64 without data: prefix
}

export interface AiStreamMeta {
  provider: string;
  providerName: string;
  model: string;
  speed: AiSpeedMode;
}

export interface StreamAiChatOptions {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  mode: AiChatMode;
  provider: AiProviderId;
  speed: AiSpeedMode;
  useWebSearch: boolean;
  userName?: string;
  image?: AiImageAttachmentPayload | null;
  signal?: AbortSignal;
  onMeta?: (meta: AiStreamMeta) => void;
  onThinking?: (thinkingChunk: string) => void;
  onDelta: (textChunk: string) => void;
  onSources?: (sources: AiChatSource[]) => void;
}

import { apiUrl, formatStaticBackendHint, isJsonResponse } from '../utils/api';

export async function fetchAiProviders(): Promise<AiProviderStatus[]> {
  try {
    const resp = await fetch(apiUrl('/api/ai/providers'));
    if (!resp.ok || !isJsonResponse(resp)) return [];
    const data = (await resp.json()) as { providers?: AiProviderStatus[] };
    return Array.isArray(data?.providers) ? data.providers : [];
  } catch {
    return [];
  }
}

export async function streamAiChatReply(options: StreamAiChatOptions): Promise<{
  fullText: string;
  thinking: string;
  sources: AiChatSource[];
  meta: AiStreamMeta | null;
  latencyMs?: number;
}> {
  const response = await fetch(apiUrl('/api/ai/chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: options.messages,
      mode: options.mode,
      provider: options.provider,
      speed: options.speed,
      useWebSearch: options.useWebSearch,
      userName: options.userName,
      image: options.image || undefined,
    }),
    signal: options.signal,
  });

  if (!response.ok) {
    if (response.status === 404 || response.status === 405) {
      throw new Error(formatStaticBackendHint('Connect Nepal AI'));
    }
    let errorMessage = `AI request failed (${response.status})`;
    if (isJsonResponse(response)) {
      try {
        const errJson = (await response.json()) as { error?: string };
        if (errJson?.error) errorMessage = errJson.error;
      } catch {
        // ignore JSON parse failure
      }
    }
    throw new Error(errorMessage);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html') && !contentType.includes('event-stream')) {
    throw new Error(formatStaticBackendHint('Connect Nepal AI'));
  }

  if (!response.body) {
    throw new Error('Streaming response is not available in this browser.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';
  let thinking = '';
  let sources: AiChatSource[] = [];
  let meta: AiStreamMeta | null = null;
  let latencyMs: number | undefined;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';

    for (const part of parts) {
      const lines = part.split('\n');
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr) continue;

        let evt: {
          type?: string;
          text?: string;
          sources?: AiChatSource[];
          message?: string;
          provider?: string;
          providerName?: string;
          model?: string;
          speed?: AiSpeedMode;
          latencyMs?: number;
        };
        try {
          evt = JSON.parse(jsonStr);
        } catch {
          continue;
        }

        if (evt.type === 'meta' && evt.providerName) {
          meta = {
            provider: evt.provider || 'gemini',
            providerName: evt.providerName,
            model: evt.model || '',
            speed: evt.speed || options.speed,
          };
          options.onMeta?.(meta);
        } else if (evt.type === 'thinking' && typeof evt.text === 'string') {
          thinking += evt.text;
          options.onThinking?.(evt.text);
        } else if (evt.type === 'delta' && typeof evt.text === 'string') {
          fullText += evt.text;
          options.onDelta(evt.text);
        } else if (evt.type === 'sources' && Array.isArray(evt.sources)) {
          sources = evt.sources;
          options.onSources?.(sources);
        } else if (evt.type === 'done' && typeof evt.latencyMs === 'number') {
          latencyMs = evt.latencyMs;
        } else if (evt.type === 'error') {
          throw new Error(evt.message || 'AI response interrupted.');
        }
      }
    }
  }

  return { fullText, thinking, sources, meta, latencyMs };
}

function sanitizeMessagesForFirestore(messages: AiChatMessage[]): AiChatMessage[] {
  const sliced = messages.slice(-MAX_STORED_MESSAGES);
  // Keep inline svgDataUrl on at most the 6 most recent generated image messages to keep Firestore docs compact
  const imageMsgIdsToKeepInline = new Set(
    sliced
      .filter((m) => m.generatedImage?.svgDataUrl)
      .slice(-6)
      .map((m) => m.id)
  );

  return sliced.map((m) => {
    const clean: AiChatMessage = {
      id: m.id.slice(0, 80),
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content.slice(0, 12000),
      createdAt: m.createdAt.slice(0, 40),
    };
    if (m.thinking) clean.thinking = m.thinking.slice(0, 4500);
    if (m.provider) clean.provider = m.provider.slice(0, 40);
    if (m.modelLabel) clean.modelLabel = m.modelLabel.slice(0, 80);
    if (typeof m.latencyMs === 'number' && m.latencyMs >= 0) {
      clean.latencyMs = Math.round(m.latencyMs);
    }
    if (m.hasImage) clean.hasImage = true;
    if (m.imageName) clean.imageName = m.imageName.slice(0, 120);
    if (m.sources && m.sources.length > 0) {
      clean.sources = m.sources.slice(0, 6).map((s) => ({
        title: s.title.slice(0, 120),
        url: s.url.slice(0, 500),
        domain: s.domain.slice(0, 100),
      }));
    }
    if (m.generatedImage && m.generatedImage.svgDataUrl) {
      const keepInline =
        imageMsgIdsToKeepInline.has(m.id) && m.generatedImage.svgDataUrl.length <= 48000;
      if (keepInline) {
        clean.generatedImage = {
          id: m.generatedImage.id.slice(0, 80),
          prompt: m.generatedImage.prompt.slice(0, 800),
          title: m.generatedImage.title.slice(0, 100),
          caption: m.generatedImage.caption.slice(0, 260),
          style: m.generatedImage.style,
          aspectRatio: m.generatedImage.aspectRatio,
          width: m.generatedImage.width,
          height: m.generatedImage.height,
          svgDataUrl: m.generatedImage.svgDataUrl,
          createdAt: m.generatedImage.createdAt.slice(0, 40),
          ...(typeof m.generatedImage.latencyMs === 'number'
            ? { latencyMs: Math.round(m.generatedImage.latencyMs) }
            : {}),
        };
      }
    }
    return clean;
  });
}

export function subscribeToMyAiChatSessions(
  userId: string,
  onUpdate: (sessions: AiChatSession[]) => void,
  onError?: (err: unknown) => void
) {
  const q = query(collection(db, AI_SESSIONS_COLLECTION), where('userId', '==', userId));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as AiChatSession)
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      onUpdate(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, AI_SESSIONS_COLLECTION);
      } catch (handled) {
        console.warn('AI chat sessions listener error:', handled);
        onError?.(handled);
      }
    }
  );
}

export function buildSessionTitle(firstPrompt: string): string {
  const cleaned = firstPrompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New AI Chat';
  return cleaned.length > 56 ? `${cleaned.slice(0, 56).trim()}…` : cleaned;
}

export async function createAiChatSession(params: {
  userId: string;
  title: string;
  mode: AiChatMode;
  messages: AiChatMessage[];
}): Promise<AiChatSession> {
  const id = `aichat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();
  const payload: AiChatSession = {
    id,
    userId: params.userId,
    title: params.title.trim().slice(0, 140) || 'New AI Chat',
    mode: params.mode,
    messages: sanitizeMessagesForFirestore(params.messages),
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, AI_SESSIONS_COLLECTION, id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${AI_SESSIONS_COLLECTION}/${id}`);
  }
}

export async function updateAiChatSession(
  sessionId: string,
  updates: {
    title?: string;
    mode?: AiChatMode;
    messages?: AiChatMessage[];
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  if (typeof updates.title === 'string' && updates.title.trim()) {
    payload.title = updates.title.trim().slice(0, 140);
  }
  if (updates.mode) {
    payload.mode = updates.mode;
  }
  if (updates.messages) {
    payload.messages = sanitizeMessagesForFirestore(updates.messages);
  }

  try {
    await updateDoc(doc(db, AI_SESSIONS_COLLECTION, sessionId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${AI_SESSIONS_COLLECTION}/${sessionId}`);
  }
}

export async function deleteAiChatSession(sessionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, AI_SESSIONS_COLLECTION, sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${AI_SESSIONS_COLLECTION}/${sessionId}`);
  }
}
