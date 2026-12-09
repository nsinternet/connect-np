import {
  AiGeneratedImage,
  AiImageAspectRatio,
  AiImageStyle,
} from '../types';

export interface AiImageStyleOption {
  id: AiImageStyle;
  label: string;
  shortDesc: string;
  swatch: string;
}

export const AI_IMAGE_STYLES: AiImageStyleOption[] = [
  {
    id: 'illustration',
    label: 'Illustration',
    shortDesc: 'Rich layered editorial art',
    swatch: 'from-blue-600 to-indigo-600',
  },
  {
    id: 'nepali_heritage',
    label: 'Nepali Heritage',
    shortDesc: 'Himalayan motifs & golden warmth',
    swatch: 'from-[#003893] to-[#DC143C]',
  },
  {
    id: 'cinematic_poster',
    label: 'Cinematic Poster',
    shortDesc: 'Bold lighting & dramatic framing',
    swatch: 'from-rose-600 to-amber-500',
  },
  {
    id: 'minimal_logo',
    label: 'Minimal Logo',
    shortDesc: 'Clean geometric brand emblem',
    swatch: 'from-slate-800 to-slate-600',
  },
  {
    id: 'isometric_3d',
    label: '3D Isometric',
    shortDesc: 'Dimensional diorama & depth',
    swatch: 'from-emerald-600 to-teal-500',
  },
  {
    id: 'watercolor',
    label: 'Watercolor',
    shortDesc: 'Soft glowing painterly washes',
    swatch: 'from-sky-500 to-pink-500',
  },
  {
    id: 'neon_cyberpunk',
    label: 'Neon Night',
    shortDesc: 'Vibrant midnight glow & reflections',
    swatch: 'from-fuchsia-600 to-cyan-500',
  },
  {
    id: 'infographic',
    label: 'Infographic',
    shortDesc: 'Structured icons & visual diagram',
    swatch: 'from-violet-600 to-blue-500',
  },
];

export const AI_IMAGE_RATIOS: Array<{
  id: AiImageAspectRatio;
  label: string;
  hint: string;
}> = [
  { id: '1:1', label: '1:1', hint: 'Square' },
  { id: '16:9', label: '16:9', hint: 'Wide' },
  { id: '9:16', label: '9:16', hint: 'Story' },
  { id: '4:3', label: '4:3', hint: 'Card' },
  { id: '3:4', label: '3:4', hint: 'Portrait' },
];

export const AI_IMAGE_STARTER_PROMPTS: Array<{
  title: string;
  prompt: string;
  style: AiImageStyle;
  aspectRatio: AiImageAspectRatio;
}> = [
  {
    title: 'Machhapuchhre & Fewa Sunrise',
    prompt:
      'Golden sunrise over Machhapuchhre snow peak reflected on calm Fewa Lake in Pokhara with wooden boats and fluttering prayer flags',
    style: 'nepali_heritage',
    aspectRatio: '16:9',
  },
  {
    title: 'Kathmandu Neon Night',
    prompt:
      'Futuristic Kathmandu Durbar Square pagoda glowing under rain-kissed crimson and cyan neon lights with mist and lantern reflections',
    style: 'neon_cyberpunk',
    aspectRatio: '16:9',
  },
  {
    title: 'Himalayan Coffee Brand Logo',
    prompt:
      'Minimalist modern emblem logo combining a snow mountain peak and a steaming coffee cup in royal blue, crimson, and warm gold',
    style: 'minimal_logo',
    aspectRatio: '1:1',
  },
  {
    title: 'Dashain Festival Greeting Card',
    prompt:
      'Festive Nepali Dashain greeting poster featuring glowing marigold garlands, bamboo swing (Linge Ping), kites in the autumn sky, and Himalayan horizon',
    style: 'cinematic_poster',
    aspectRatio: '3:4',
  },
  {
    title: 'Everest Base Camp Isometric',
    prompt:
      'Cozy 3D isometric miniature diorama of Everest Base Camp with bright yellow expedition tents, prayer flags, yak trail, and snow ridges',
    style: 'isometric_3d',
    aspectRatio: '4:3',
  },
  {
    title: 'Rara Lake Watercolor',
    prompt:
      'Peaceful watercolor painting of deep sapphire Rara Lake surrounded by alpine pine forests and misty snow mountains at dawn',
    style: 'watercolor',
    aspectRatio: '4:3',
  },
];

import { apiUrl, formatStaticBackendHint, isJsonResponse } from '../utils/api';

export async function generateAiImage(params: {
  prompt: string;
  style: AiImageStyle;
  aspectRatio: AiImageAspectRatio;
  variationNote?: string;
  signal?: AbortSignal;
}): Promise<AiGeneratedImage> {
  const response = await fetch(apiUrl('/api/ai/generate-image'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: params.prompt,
      style: params.style,
      aspectRatio: params.aspectRatio,
      variationNote: params.variationNote || undefined,
    }),
    signal: params.signal,
  });

  if (!response.ok) {
    if (response.status === 404 || response.status === 405) {
      throw new Error(formatStaticBackendHint('AI Image Generator'));
    }
    let errMsg = `Image generation failed (${response.status})`;
    if (isJsonResponse(response)) {
      try {
        const errJson = (await response.json()) as { error?: string };
        if (errJson?.error) errMsg = errJson.error;
      } catch {
        // ignore parse errors
      }
    }
    throw new Error(errMsg);
  }

  if (!isJsonResponse(response)) {
    throw new Error(formatStaticBackendHint('AI Image Generator'));
  }

  const data = (await response.json()) as {
    title: string;
    caption: string;
    svgDataUrl: string;
    width: number;
    height: number;
    aspectRatio: AiImageAspectRatio;
    style: AiImageStyle;
    latencyMs?: number;
  };

  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    prompt: params.prompt,
    title: data.title,
    caption: data.caption,
    style: data.style || params.style,
    aspectRatio: data.aspectRatio || params.aspectRatio,
    width: data.width || 1024,
    height: data.height || 1024,
    svgDataUrl: data.svgDataUrl,
    createdAt: new Date().toISOString(),
    latencyMs: data.latencyMs,
  };
}

export async function enhanceAiImagePrompt(
  prompt: string,
  style: AiImageStyle
): Promise<string> {
  const response = await fetch(apiUrl('/api/ai/enhance-image-prompt'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, style }),
  });

  if (!response.ok) {
    if (response.status === 404 || response.status === 405) {
      throw new Error(formatStaticBackendHint('Prompt Enhancer'));
    }
    let errMsg = 'Could not enhance prompt right now.';
    if (isJsonResponse(response)) {
      try {
        const errJson = (await response.json()) as { error?: string };
        if (errJson?.error) errMsg = errJson.error;
      } catch {
        // ignore
      }
    }
    throw new Error(errMsg);
  }

  if (!isJsonResponse(response)) {
    throw new Error(formatStaticBackendHint('Prompt Enhancer'));
  }

  const data = (await response.json()) as { enhancedPrompt?: string };
  return data.enhancedPrompt || prompt;
}

function safeFileSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'connect-nepal-ai-art';
}

export async function downloadGeneratedImageAsPng(
  item: AiGeneratedImage,
  scale = 2
): Promise<void> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image for PNG export.'));
    el.src = item.svgDataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = Math.min(2560, Math.round((item.width || 1024) * scale));
  canvas.height = Math.min(2560, Math.round((item.height || 1024) * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable for PNG export.');

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) throw new Error('Failed to generate PNG file.');

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeFileSlug(item.title)}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadGeneratedImageAsSvg(item: AiGeneratedImage): void {
  const anchor = document.createElement('a');
  anchor.href = item.svgDataUrl;
  anchor.download = `${safeFileSlug(item.title)}.svg`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

const GALLERY_STORAGE_PREFIX = 'connect_nepal_ai_images_v1_';
const MAX_SAVED_IMAGES = 24;

export function loadSavedAiImages(userId: string): AiGeneratedImage[] {
  if (typeof window === 'undefined' || !userId) return [];
  try {
    const raw = window.localStorage.getItem(`${GALLERY_STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AiGeneratedImage =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.svgDataUrl === 'string' &&
        item.svgDataUrl.startsWith('data:image/svg+xml;base64,')
    );
  } catch {
    return [];
  }
}

function persistGallerySafe(userId: string, items: AiGeneratedImage[]): AiGeneratedImage[] {
  if (typeof window === 'undefined' || !userId) return items;
  let list = items.slice(0, MAX_SAVED_IMAGES);
  while (list.length > 0) {
    try {
      window.localStorage.setItem(
        `${GALLERY_STORAGE_PREFIX}${userId}`,
        JSON.stringify(list)
      );
      return list;
    } catch {
      // Trim oldest item if localStorage quota is tight
      list = list.slice(0, list.length - 1);
    }
  }
  return [];
}

export function saveAiImageToGallery(
  userId: string,
  item: AiGeneratedImage
): AiGeneratedImage[] {
  const existing = loadSavedAiImages(userId).filter((x) => x.id !== item.id);
  return persistGallerySafe(userId, [item, ...existing]);
}

export function deleteAiImageFromGallery(
  userId: string,
  imageId: string
): AiGeneratedImage[] {
  const remaining = loadSavedAiImages(userId).filter((x) => x.id !== imageId);
  return persistGallerySafe(userId, remaining);
}

export function clearAiImageGallery(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.removeItem(`${GALLERY_STORAGE_PREFIX}${userId}`);
  } catch {
    // ignore
  }
}
