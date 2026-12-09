import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';
import {
  TvCategory,
  TvChannel,
  TvPreferences,
  TvStreamType,
} from '../types';

export const TV_CATEGORIES: readonly TvCategory[] = [
  'News',
  'General',
  'Entertainment',
  'Sports',
  'Business',
  'Music',
  'Documentary',
  'Spiritual',
  'Kids',
] as const;

export function detectTvStreamType(url: string): TvStreamType {
  const lower = url.trim().toLowerCase();
  if (
    lower.includes('youtube.com/') ||
    lower.includes('youtu.be/') ||
    lower.includes('youtube-nocookie.com/')
  ) {
    return 'youtube';
  }
  if (lower.includes('.m3u8') || lower.includes('/hls/') || lower.includes('playlist.m3u')) {
    return 'hls';
  }
  if (lower.includes('.mp4') || lower.includes('.webm') || lower.includes('.ogg')) {
    return 'video';
  }
  return 'hls';
}

export function extractYouTubeEmbedUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      if (id) {
        return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&modestbranding=1`;
      }
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname.startsWith('/embed/')) {
        const id = parsed.pathname.replace('/embed/', '').split('/')[0];
        if (id) {
          return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&modestbranding=1`;
        }
      }
      if (parsed.pathname.startsWith('/live/')) {
        const id = parsed.pathname.replace('/live/', '').split('/')[0];
        if (id) {
          return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&modestbranding=1`;
        }
      }
      const v = parsed.searchParams.get('v');
      if (v) {
        return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v)}?autoplay=1&rel=0&modestbranding=1`;
      }
      const channelParam = parsed.searchParams.get('channel');
      if (parsed.pathname === '/embed/live_stream' && channelParam) {
        return `https://www.youtube-nocookie.com/embed/live_stream?channel=${encodeURIComponent(channelParam)}&autoplay=1&rel=0`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

import { VERIFIED_TV_CHANNELS, parseIptvM3uClient } from '../data/tvFallback';
import { apiUrl, isJsonResponse } from '../utils/api';

export function buildProxiedTvStreamUrl(rawUrl: string): string {
  return apiUrl(`/api/tv/proxy?url=${encodeURIComponent(rawUrl.trim())}`);
}

export async function fetchLiveTvDirectory(signal?: AbortSignal): Promise<TvChannel[]> {
  try {
    const response = await fetch(apiUrl('/api/tv/channels'), { signal });
    if (response.ok && isJsonResponse(response)) {
      const data = (await response.json()) as { channels?: TvChannel[] };
      if (Array.isArray(data?.channels) && data.channels.length > 0) {
        return data.channels;
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
  }

  // Static-host fallback: merge verified curated streams + live iptv-org Nepal M3U directory
  const merged: TvChannel[] = [...VERIFIED_TV_CHANNELS];
  const seenUrls = new Set(merged.map((c) => c.streamUrl.toLowerCase()));
  const seenNames = new Set(
    merged.map((c) => c.name.toLowerCase().replace(/\s+sd|\s+hd/g, '').trim())
  );

  try {
    const iptvRes = await fetch('https://iptv-org.github.io/iptv/countries/np.m3u', {
      signal: signal || AbortSignal.timeout(6000),
    });
    if (iptvRes.ok) {
      const m3uText = await iptvRes.text();
      const discovered = parseIptvM3uClient(m3uText);
      for (const ch of discovered) {
        const normUrl = ch.streamUrl.toLowerCase();
        const normName = ch.name.toLowerCase().replace(/\s+sd|\s+hd/g, '').trim();
        if (seenUrls.has(normUrl) || seenNames.has(normName)) continue;
        seenUrls.add(normUrl);
        seenNames.add(normName);
        merged.push(ch);
      }
    }
  } catch {
    // Keep VERIFIED_TV_CHANNELS even if iptv-org fetch is offline
  }

  return merged;
}

export function subscribeToCommunityTvChannels(
  onUpdate: (channels: TvChannel[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'tv_channels'), where('isActive', '==', true));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({ ...(d.data() as TvChannel), isCommunity: true }))
        .sort((a, b) => {
          const tA = Date.parse(a.createdAt || '') || 0;
          const tB = Date.parse(b.createdAt || '') || 0;
          return tB - tA;
        });
      onUpdate(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'tv_channels');
      } catch (handledErr) {
        onError?.(handledErr);
      }
    }
  );
}

export interface AddTvChannelInput {
  name: string;
  streamUrl: string;
  streamType?: TvStreamType;
  category: TvCategory;
  country: string;
  countryCode: string;
  language?: string;
  quality?: string;
  logoUrl?: string;
  description?: string;
  uploaderId: string;
  uploaderName: string;
}

export async function addCommunityTvChannel(
  input: AddTvChannelInput
): Promise<TvChannel> {
  const id = `tv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();

  const name = input.name.trim().slice(0, 120);
  const streamUrl = input.streamUrl.trim().slice(0, 1000);
  if (!name) throw new Error('Please enter a TV channel name.');
  if (!/^https?:\/\//i.test(streamUrl)) {
    throw new Error('Stream URL must start with https:// or http://');
  }

  const streamType: TvStreamType = input.streamType || detectTvStreamType(streamUrl);
  if (streamType === 'youtube' && !extractYouTubeEmbedUrl(streamUrl)) {
    throw new Error('Please enter a valid YouTube Live video or stream link.');
  }

  const country = (input.country.trim() || 'Nepal').slice(0, 60);
  const countryCode = (input.countryCode.trim().toUpperCase() || 'NP').slice(0, 10);
  const uploaderName = (input.uploaderName.trim() || 'Connect Nepal User').slice(0, 100);

  const docPayload: Record<string, unknown> = {
    id,
    name,
    streamUrl,
    streamType,
    category: input.category,
    country,
    countryCode,
    uploaderId: input.uploaderId,
    uploaderName,
    isActive: true,
    createdAt: now,
  };

  if (input.language?.trim()) {
    docPayload.language = input.language.trim().slice(0, 40);
  }
  if (input.quality?.trim()) {
    docPayload.quality = input.quality.trim().slice(0, 20);
  }
  if (input.logoUrl?.trim() && /^https?:\/\//i.test(input.logoUrl.trim())) {
    docPayload.logoUrl = input.logoUrl.trim().slice(0, 1000);
  }
  if (input.description?.trim()) {
    docPayload.description = input.description.trim().slice(0, 240);
  }

  try {
    await setDoc(doc(db, 'tv_channels', id), docPayload);
    return { ...(docPayload as unknown as TvChannel), isCommunity: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `tv_channels/${id}`);
    throw err;
  }
}

export async function deleteCommunityTvChannel(channelId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tv_channels', channelId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `tv_channels/${channelId}`);
    throw err;
  }
}

export function subscribeToTvPreferences(
  userId: string,
  onUpdate: (prefs: TvPreferences) => void
): () => void {
  const ref = doc(db, 'tv_preferences', userId);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as TvPreferences;
        onUpdate({
          userId,
          favoriteChannelIds: Array.isArray(data.favoriteChannelIds)
            ? data.favoriteChannelIds
            : [],
          recentChannelIds: Array.isArray(data.recentChannelIds)
            ? data.recentChannelIds
            : [],
          updatedAt: data.updatedAt || new Date().toISOString(),
        });
      } else {
        onUpdate({
          userId,
          favoriteChannelIds: [],
          recentChannelIds: [],
          updatedAt: new Date().toISOString(),
        });
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `tv_preferences/${userId}`);
      } catch {
        // Non-blocking fallback
      }
    }
  );
}

export async function saveTvPreferences(
  userId: string,
  favoriteChannelIds: string[],
  recentChannelIds: string[]
): Promise<void> {
  const cleanFavs = Array.from(
    new Set(favoriteChannelIds.map((id) => String(id).trim()).filter(Boolean))
  ).slice(0, 100);
  const cleanRecents = Array.from(
    new Set(recentChannelIds.map((id) => String(id).trim()).filter(Boolean))
  ).slice(0, 30);

  const payload: TvPreferences = {
    userId,
    favoriteChannelIds: cleanFavs,
    recentChannelIds: cleanRecents,
    updatedAt: new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'tv_preferences', userId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `tv_preferences/${userId}`);
    throw err;
  }
}
