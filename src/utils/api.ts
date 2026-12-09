import { resolveFirebaseConfig } from '../firebase/config';

const RAW_API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || ''
)
  .trim()
  .replace(/\/+$/, '');

/**
 * Returns the optional configured backend origin (e.g. https://api.example.com).
 * Empty string means same-origin requests (/api/...).
 */
export function getApiBaseUrl(): string {
  return RAW_API_BASE_URL;
}

/**
 * Resolves a backend API path such as `/api/ai/chat` against optional VITE_API_BASE_URL.
 */
export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!RAW_API_BASE_URL) {
    return normalizedPath;
  }
  return `${RAW_API_BASE_URL}${normalizedPath}`;
}

/**
 * Resolves stored media URLs cleanly so relative `/api/media/...` URLs also work when
 * the static frontend points to a separate Node API server via VITE_API_BASE_URL.
 */
export function resolveMediaUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/') && RAW_API_BASE_URL) {
    return `${RAW_API_BASE_URL}${trimmed}`;
  }
  return trimmed;
}

/**
 * Checks whether a fetch Response actually returned JSON rather than a static host's
 * fallback index.html (200 text/html) or 404/405 page.
 */
export function isJsonResponse(resp: Response): boolean {
  const ct = (resp.headers.get('content-type') || '').toLowerCase();
  return ct.includes('application/json') || ct.includes('+json');
}

export function formatStaticBackendHint(featureName: string): string {
  const currentHost =
    typeof window !== 'undefined' ? window.location.hostname : 'this domain';
  const firebaseProject = resolveFirebaseConfig().projectId;
  return `${featureName} needs the Connect Nepal Node backend server. Currently "${currentHost}" is serving static files without /api routes (project: ${firebaseProject}). Deploy with \`npm start\` or set VITE_API_BASE_URL to your backend URL.`;
}
