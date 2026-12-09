import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { storage } from '../firebase/config';
import { apiUrl, formatStaticBackendHint } from '../utils/api';

export interface ImageCompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  maxBytes?: number;
  initialQuality?: number;
  minQuality?: number;
}

export interface UploadMediaOptions {
  imagePreset?: 'avatar' | 'cover' | 'general';
  compression?: ImageCompressionOptions;
  timeoutMs?: number;
}

const IMAGE_PRESETS: Record<'avatar' | 'cover' | 'general', Required<ImageCompressionOptions>> = {
  avatar: {
    maxWidth: 400,
    maxHeight: 400,
    maxBytes: 95_000, // ~95 KB base64 string -> ultra fast & Firestore-safe
    initialQuality: 0.85,
    minQuality: 0.45,
  },
  cover: {
    maxWidth: 1280,
    maxHeight: 540,
    maxBytes: 190_000, // ~190 KB base64 string -> crisp HD banner & Firestore-safe
    initialQuality: 0.84,
    minQuality: 0.45,
  },
  general: {
    maxWidth: 1280,
    maxHeight: 1280,
    maxBytes: 340_000, // ~340 KB base64 string -> safely under Firestore's 1 MB limit
    initialQuality: 0.82,
    minQuality: 0.45,
  },
};

// Cache whether Firebase Storage is unreachable/unconfigured in this browser session
// so subsequent image uploads don't wait on a doomed network retry.
let storageKnownUnavailable = false;

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file as data URL.'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read file.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image file.'));
    img.src = src;
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Resizes and compresses an image File/Blob on an offscreen HTML5 canvas
 * so it is crisp, fast-loading, and guaranteed to stay safely within
 * Firestore's 1 MB document limit even when stored as a Data URL fallback.
 */
export async function compressImageFile(
  file: File | Blob,
  options?: ImageCompressionOptions
): Promise<{ dataUrl: string; blob: Blob }> {
  const maxWidth = options?.maxWidth ?? IMAGE_PRESETS.general.maxWidth;
  const maxHeight = options?.maxHeight ?? IMAGE_PRESETS.general.maxHeight;
  const maxBytes = options?.maxBytes ?? IMAGE_PRESETS.general.maxBytes;
  const initialQuality = options?.initialQuality ?? IMAGE_PRESETS.general.initialQuality;
  const minQuality = options?.minQuality ?? IMAGE_PRESETS.general.minQuality;

  // If it's an SVG or already tiny non-raster image, handle gracefully
  const fileType = (file.type || '').toLowerCase();
  if (fileType === 'image/svg+xml') {
    const rawDataUrl = await readBlobAsDataUrl(file);
    if (rawDataUrl.length <= maxBytes) {
      return { dataUrl: rawDataUrl, blob: file };
    }
  }

  let objectUrl: string | null = null;
  let sourceWidth = 0;
  let sourceHeight = 0;
  let drawable: CanvasImageSource | null = null;
  let closeBitmap: (() => void) | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        sourceWidth = bitmap.width;
        sourceHeight = bitmap.height;
        drawable = bitmap;
        closeBitmap = () => bitmap.close();
      } catch {
        // Fallback to HTMLImageElement below
      }
    }

    if (!drawable) {
      objectUrl = URL.createObjectURL(file);
      const img = await loadImageElement(objectUrl);
      sourceWidth = img.naturalWidth || img.width;
      sourceHeight = img.naturalHeight || img.height;
      drawable = img;
    }

    if (!sourceWidth || !sourceHeight) {
      throw new Error('Selected image has invalid dimensions.');
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for image processing.');
    }

    // Calculate initial fitted dimensions preserving aspect ratio
    const fitScale = Math.min(1, maxWidth / sourceWidth, maxHeight / sourceHeight);
    let targetW = Math.max(1, Math.round(sourceWidth * fitScale));
    let targetH = Math.max(1, Math.round(sourceHeight * fitScale));

    // Try WebP first (smaller & sharper), fallback to JPEG if browser lacks WebP encoding
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 2;
    probeCanvas.height = 2;
    const supportsWebP = probeCanvas.toDataURL('image/webp').startsWith('data:image/webp');
    const outputMime = supportsWebP ? 'image/webp' : 'image/jpeg';

    let dataUrl = '';
    let scalePass = 0;

    while (scalePass < 4) {
      canvas.width = targetW;
      canvas.height = targetH;

      // Fill subtle neutral background when converting transparent PNGs to JPEG
      if (outputMime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
      } else {
        ctx.clearRect(0, 0, targetW, targetH);
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(drawable, 0, 0, targetW, targetH);

      let quality = initialQuality;
      dataUrl = canvas.toDataURL(outputMime, quality);

      while (dataUrl.length > maxBytes && quality > minQuality) {
        quality = Math.max(minQuality, Number((quality - 0.1).toFixed(2)));
        dataUrl = canvas.toDataURL(outputMime, quality);
      }

      if (dataUrl.length <= maxBytes) {
        break;
      }

      // Reduce dimensions by 25% and try again
      targetW = Math.max(64, Math.round(targetW * 0.75));
      targetH = Math.max(64, Math.round(targetH * 0.75));
      scalePass += 1;
    }

    const blob = dataUrlToBlob(dataUrl);
    return { dataUrl, blob };
  } finally {
    if (closeBitmap) closeBitmap();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

const VIDEO_EXT_REGEX = /\.(mp4|webm|mov|m4v|ogv|ogg|mkv|3gp|avi)(\?|#|$)/i;
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|bmp|avif|svg)(\?|#|$)/i;
const MAX_VIDEO_UPLOAD_BYTES = 55 * 1024 * 1024; // 55 MB

export function isImageFile(file: File | Blob): boolean {
  if (file.type && file.type.toLowerCase().startsWith('image/')) {
    return true;
  }
  if (file instanceof File && IMAGE_EXT_REGEX.test(file.name)) {
    return true;
  }
  return false;
}

export function isVideoFile(file: File | Blob): boolean {
  if (file.type && file.type.toLowerCase().startsWith('video/')) {
    return true;
  }
  if (file instanceof File && VIDEO_EXT_REGEX.test(file.name)) {
    return true;
  }
  return false;
}

export function isVideoUrl(url: string, fallbackMediaType?: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  if (lower.startsWith('data:video/')) return true;
  if (lower.startsWith('data:image/')) return false;
  if (lower.includes('/api/media/vid_')) return true;
  if (VIDEO_EXT_REGEX.test(lower)) return true;
  if (IMAGE_EXT_REGEX.test(lower)) return false;
  return fallbackMediaType === 'video';
}

function uploadBlobToAppServer(
  file: File | Blob,
  onProgress?: (progress: number) => void
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', apiUrl('/api/media/upload'), true);

    const fileName =
      file instanceof File && file.name
        ? file.name
        : isVideoFile(file)
        ? `video_${Date.now()}.mp4`
        : file.type?.startsWith('audio/')
        ? `audio_${Date.now()}.webm`
        : `media_${Date.now()}.bin`;

    xhr.setRequestHeader(
      'Content-Type',
      file.type || (isVideoFile(file) ? 'video/mp4' : 'application/octet-stream')
    );
    xhr.setRequestHeader('X-Media-Filename', encodeURIComponent(fileName));

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        const pct = Math.min(98, Math.max(5, Math.round((evt.loaded / evt.total) * 100)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as {
          url?: string;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.url) {
          if (onProgress) onProgress(100);
          resolve(parsed.url);
          return;
        }
        reject(new Error(parsed.error || `Media upload failed (${xhr.status}).`));
      } catch {
        reject(new Error(`Media upload failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading media. Please try again.'));
    };

    xhr.ontimeout = () => {
      reject(new Error('Media upload timed out. Please try a smaller file or better connection.'));
    };

    xhr.timeout = 180_000; // 3 minutes for larger HD videos
    xhr.send(file);
  });
}

export async function uploadMediaFile(
  path: string,
  file: File | Blob,
  onProgress?: (progress: number) => void,
  options?: UploadMediaOptions
): Promise<string> {
  const isImage = isImageFile(file);
  const isVideo = isVideoFile(file);
  const preset = options?.imagePreset ?? 'general';
  const compressionOpts = {
    ...IMAGE_PRESETS[preset],
    ...(options?.compression || {}),
  };

  // Videos & audio files MUST NOT be dumped as multi-MB base64 strings into Firestore (1 MB doc limit).
  // Upload to Express Range-streaming endpoint (/api/media/upload) or fall back to Firebase Storage.
  if (!isImage) {
    if (file.size > MAX_VIDEO_UPLOAD_BYTES) {
      throw new Error(
        `File is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum supported size is 55 MB.`
      );
    }
    if (onProgress) onProgress(5);
    try {
      return await uploadBlobToAppServer(file, onProgress);
    } catch (serverErr) {
      // On static-only hosts (/api returns 404/405), try Firebase Storage directly
      if (!storageKnownUnavailable) {
        try {
          const storageUrl = await new Promise<string>((resolve, reject) => {
            const storageRef = ref(storage, path);
            const task = uploadBytesResumable(storageRef, file);
            let settled = false;
            let sawProgress = false;
            const stallTimer = window.setTimeout(() => {
              if (!settled && !sawProgress) {
                settled = true;
                try {
                  task.cancel();
                } catch {
                  // ignore
                }
                reject(new Error('Storage stalled'));
              }
            }, options?.timeoutMs ?? 5000);
            task.on(
              'state_changed',
              (snap) => {
                if (snap.bytesTransferred > 0) sawProgress = true;
                if (onProgress && snap.totalBytes > 0) {
                  onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
                }
              },
              (err) => {
                window.clearTimeout(stallTimer);
                if (!settled) {
                  settled = true;
                  reject(err);
                }
              },
              async () => {
                window.clearTimeout(stallTimer);
                if (settled) return;
                settled = true;
                try {
                  resolve(await getDownloadURL(task.snapshot.ref));
                } catch (urlErr) {
                  reject(urlErr);
                }
              }
            );
          });
          if (onProgress) onProgress(100);
          return storageUrl;
        } catch {
          storageKnownUnavailable = true;
        }
      }

      // Only allow inline Data URL fallback for very small audio/video clips (< 500 KB)
      if (file.size <= 500_000) {
        if (onProgress) onProgress(100);
        return readBlobAsDataUrl(file);
      }

      const rawMsg = serverErr instanceof Error ? serverErr.message : '';
      if (rawMsg.includes('(404)') || rawMsg.includes('(405)')) {
        throw new Error(formatStaticBackendHint(isVideo ? 'Video upload' : 'Audio upload'));
      }
      throw serverErr instanceof Error
        ? serverErr
        : new Error(
            isVideo
              ? 'Could not upload video. Please try an MP4 or WebM video under 55 MB.'
              : 'Could not upload media file.'
          );
    }
  }

  let uploadBlob: File | Blob = file;
  let fallbackDataUrl: string | null = null;

  if (isImage) {
    if (onProgress) onProgress(15);
    try {
      const compressed = await compressImageFile(file, compressionOpts);
      uploadBlob = compressed.blob;
      fallbackDataUrl = compressed.dataUrl;
      if (onProgress) onProgress(40);
    } catch (compressErr) {
      console.warn('Image compression failed, trying direct read:', compressErr);
      const raw = await readBlobAsDataUrl(file);
      if (raw.length > 750_000) {
        throw new Error('Image could not be processed and is too large. Please try a JPG or PNG photo.');
      }
      fallbackDataUrl = raw;
    }
  }

  // If Storage already failed earlier in this session, return the compact data URL right away
  if (storageKnownUnavailable) {
    if (onProgress) onProgress(100);
    if (fallbackDataUrl) return fallbackDataUrl;
    return readBlobAsDataUrl(uploadBlob);
  }

  const timeoutMs = options?.timeoutMs ?? 4500;

  try {
    const storageRef = ref(storage, path);
    const uploadTask = uploadBytesResumable(storageRef, uploadBlob);

    return await new Promise<string>((resolve, reject) => {
      let settled = false;
      let sawRealProgress = false;

      const finishWithFallback = async (reason?: unknown) => {
        if (settled) return;
        settled = true;
        storageKnownUnavailable = true;
        if (reason) {
          console.warn('Firebase Storage unavailable, using compressed image fallback:', reason);
        }
        try {
          if (onProgress) onProgress(100);
          if (fallbackDataUrl) {
            resolve(fallbackDataUrl);
            return;
          }
          const dataUrl = await readBlobAsDataUrl(uploadBlob);
          resolve(dataUrl);
        } catch (fallbackErr) {
          reject(fallbackErr);
        }
      };

      const stallTimer = window.setTimeout(() => {
        if (!settled && !sawRealProgress) {
          try {
            uploadTask.cancel();
          } catch {
            // ignore cancel error
          }
          void finishWithFallback('Upload timed out (Storage bucket not configured or blocked by CORS)');
        }
      }, timeoutMs);

      const hardTimer = window.setTimeout(() => {
        if (!settled) {
          try {
            uploadTask.cancel();
          } catch {
            // ignore cancel error
          }
          void finishWithFallback('Upload exceeded maximum wait time');
        }
      }, timeoutMs * 2);

      const clearTimers = () => {
        window.clearTimeout(stallTimer);
        window.clearTimeout(hardTimer);
      };

      uploadTask.on(
        'state_changed',
        (snapshot) => {
          if (snapshot.bytesTransferred > 0) {
            sawRealProgress = true;
          }
          const pct = snapshot.totalBytes
            ? (snapshot.bytesTransferred / snapshot.totalBytes) * 100
            : 0;
          if (onProgress) {
            onProgress(isImage ? Math.max(40, Math.round(40 + pct * 0.6)) : Math.round(pct));
          }
        },
        (error) => {
          clearTimers();
          void finishWithFallback(error);
        },
        async () => {
          clearTimers();
          if (settled) return;
          try {
            const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
            settled = true;
            if (onProgress) onProgress(100);
            resolve(downloadUrl);
          } catch (urlError) {
            void finishWithFallback(urlError);
          }
        }
      );
    });
  } catch (error) {
    storageKnownUnavailable = true;
    if (onProgress) onProgress(100);
    if (fallbackDataUrl) return fallbackDataUrl;
    return readBlobAsDataUrl(uploadBlob);
  }
}

const MAX_INPUT_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB raw input limit

/**
 * Dedicated helper for uploading a user's profile picture ('avatar') or cover photo ('cover').
 * Validates file type & size, compresses to optimal dimensions, and returns a persistent URL.
 */
export async function uploadProfileImage(
  uid: string,
  kind: 'avatar' | 'cover',
  file: File,
  onProgress?: (progress: number) => void
): Promise<string> {
  if (!isImageFile(file)) {
    throw new Error('Please choose a valid image file (JPG, PNG, WebP, or GIF).');
  }
  if (file.size > MAX_INPUT_IMAGE_BYTES) {
    throw new Error('Selected image is over 15 MB. Please choose a smaller photo.');
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_') || `${kind}.jpg`;
  const path = `users/${uid}/${kind}_${Date.now()}_${safeName}`;

  const url = await uploadMediaFile(path, file, onProgress, {
    imagePreset: kind,
    timeoutMs: 4000,
  });

  if (!url) {
    throw new Error(`Could not process the selected ${kind === 'avatar' ? 'profile picture' : 'cover photo'}.`);
  }

  return url;
}
