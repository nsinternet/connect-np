export const APP_VERSION = '2.0.0';
export const APP_VERSION_CODE = 20;

export interface AppVersionManifest {
  version: string;
  versionCode?: number;
  title?: string;
  releaseNotes?: string[];
  apkUrl?: string;
  forceUpdate?: boolean;
  updatedAt?: string;
}

/**
 * Compares two semver strings (e.g. "2.1.0" vs "2.0.0").
 * Returns true if remoteVersion is strictly newer than localVersion.
 */
export function isNewerVersion(remoteVersion: string, localVersion: string): boolean {
  const parse = (v: string) =>
    (v || '')
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => {
        const n = parseInt(part, 10);
        return Number.isFinite(n) && n >= 0 ? n : 0;
      });

  const remote = parse(remoteVersion);
  const local = parse(localVersion);
  const maxLen = Math.max(remote.length, local.length, 3);

  for (let i = 0; i < maxLen; i++) {
    const r = remote[i] ?? 0;
    const l = local[i] ?? 0;
    if (r > l) return true;
    if (r < l) return false;
  }
  return false;
}

export function isUpdateManifestNewer(manifest: AppVersionManifest | null | undefined): boolean {
  if (!manifest || typeof manifest !== 'object') return false;
  if (typeof manifest.versionCode === 'number' && manifest.versionCode > APP_VERSION_CODE) {
    return true;
  }
  if (typeof manifest.version === 'string' && isNewerVersion(manifest.version, APP_VERSION)) {
    return true;
  }
  return false;
}

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  };
  if (typeof win.Capacitor?.isNativePlatform === 'function') {
    return win.Capacitor.isNativePlatform() && win.Capacitor.getPlatform?.() === 'android';
  }
  return false;
}
