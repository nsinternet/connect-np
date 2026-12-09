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
  NepalProvince,
  RadioPreferences,
  RadioStation,
  UserProfile,
} from '../types';

import {
  CURATED_INDIA_FALLBACK_STATIONS,
  CURATED_NEPAL_FALLBACK_STATIONS,
  CURATED_WORLD_FALLBACK_STATIONS,
} from '../data/nepalRadioFallback';
import { apiUrl, isJsonResponse } from '../utils/api';

export type RadioDirectoryScope = 'nepal' | 'world' | 'india';

const RADIO_BROWSER_MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];

function inferProvinceClient(name: string, state: string, tags: string): NepalProvince {
  const text = `${name} ${state} ${tags}`.toLowerCase();
  if (/kathmandu|lalitpur|bhaktapur|patan|bagmati|chitwan|bharatpur|hetauda|makwanpur|kavre|banepa|dhulikhel|sindhupalchok|nuwakot|dhading|rasuwa|dolakha|ramechhap|sindhuli|ujyaalo|kantipur|image|hits fm|kalika|synergy|sagarmatha|classic fm|radio audio|times fm|nepal fm|capital fm|radio nepal/.test(text)) {
    return 'Bagmati';
  }
  if (/pokhara|gandaki|kaski|tanahun|syangja|gorkha|lamjung|baglung|parbat|myagdi|mustang|manang|nawalpur|annapurna|machhapuchhre|fe?wa|himchuli/.test(text)) {
    return 'Gandaki';
  }
  if (/biratnagar|koshi|jhapa|birtamod|damak|dharan|itahari|sunsari|morang|ilam|dhankuta|saptakoshi|bhojpur|taplejung|panchthar|okhaldhunga|solukhumbu|udayapur|khotang|terhathum|sankhuwasabha|mechi/.test(text)) {
    return 'Koshi';
  }
  if (/birgunj|janakpur|madhesh|parsa|bara|rautahat|sarlahi|mahottari|dhanusha|siraha|saptari|rajbiraj|mithila|narayani/.test(text)) {
    return 'Madhesh';
  }
  if (/butwal|lumbini|bhairahawa|rupandehi|palpa|tansen|dang|ghorahi|tulsipur|nepalgunj|banke|bardiya|kapilvastu|gulmi|arghakhanchi|pyuthan|rolpa|rukum|bheri|rapti/.test(text)) {
    return 'Lumbini';
  }
  if (/surkhet|karnali|jumla|kalikot|dailekh|jajarkot|salyan|dolpa|mugu|humla|birendranagar|rara/.test(text)) {
    return 'Karnali';
  }
  if (/dhangadhi|kailali|mahendranagar|kanchanpur|dadeldhura|doti|achham|baitadi|bajhang|bajura|darchula|sudurpashchim|seti|mahakali|tikapur/.test(text)) {
    return 'Sudurpashchim';
  }
  return 'National';
}

function extractFrequencyClient(name: string): string | undefined {
  const match = name.match(/\b((?:8[7-9]|9\d|10[0-8])(?:\.\d)?)\s*(?:mhz|fm)?\b/i);
  return match && match[1] ? `${match[1]} MHz` : undefined;
}

function sanitizeHttp(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : undefined;
}

async function fetchRadioBrowserDirectClient(params: {
  scope: RadioDirectoryScope;
  queryText?: string;
  tag?: string;
}): Promise<RadioStation[]> {
  const q = params.queryText?.trim().slice(0, 80) || '';
  const tag = params.tag?.trim().toLowerCase().slice(0, 40) || '';

  let apiPath = '/json/stations/bycountrycodeexact/NP?hidebroken=true&order=votes&reverse=true&limit=250';
  if (q) {
    const countryFilter = params.scope === 'nepal' ? '&countrycode=NP' : '';
    apiPath = `/json/stations/search?name=${encodeURIComponent(q)}${countryFilter}&hidebroken=true&order=votes&reverse=true&limit=100`;
  } else if (params.scope === 'india') {
    apiPath = '/json/stations/bycountrycodeexact/IN?hidebroken=true&order=votes&reverse=true&limit=100';
  } else if (params.scope === 'world' && tag) {
    apiPath = `/json/stations/bytag/${encodeURIComponent(tag)}?hidebroken=true&order=clickcount&reverse=true&limit=90`;
  } else if (params.scope === 'world') {
    apiPath = '/json/stations/topclick/120?hidebroken=true';
  }

  let rawList: unknown[] = [];
  for (const mirror of RADIO_BROWSER_MIRRORS) {
    try {
      const resp = await fetch(`${mirror}${apiPath}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) continue;
      const parsed = await resp.json();
      if (Array.isArray(parsed) && parsed.length > 0) {
        rawList = parsed;
        break;
      }
    } catch {
      // Try next mirror
    }
  }

  const seenUrls = new Set<string>();
  const normalized: RadioStation[] = [];
  const isHttpsPage =
    typeof window !== 'undefined' && window.location.protocol === 'https:';

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const rawUrl = String(r.url_resolved || r.url || '').trim();
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) continue;
    if (Number(r.hls) === 1 || /\.m3u8(\?|$)/i.test(rawUrl)) continue;
    // Prefer HTTPS streams directly when running on HTTPS without backend proxy
    if (isHttpsPage && rawUrl.startsWith('http://')) continue;
    if (seenUrls.has(rawUrl)) continue;
    seenUrls.add(rawUrl);

    const name = String(r.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    if (!name) continue;
    const countryCode = String(
      r.countrycode || (params.scope === 'nepal' ? 'NP' : 'INT')
    )
      .toUpperCase()
      .slice(0, 6);
    const country = String(
      r.country || (countryCode === 'NP' ? 'Nepal' : 'International')
    ).slice(0, 60);
    const state = String(r.state || '').trim().slice(0, 80);
    const tags = String(r.tags || '').trim();
    const firstTag = tags
      .split(',')
      .map((t) => t.trim())
      .find((t) => t.length > 0 && t.length <= 28);

    const province: NepalProvince =
      countryCode === 'NP' ? inferProvinceClient(name, state, tags) : 'International';

    normalized.push({
      id: `rb_${String(r.stationuuid || normalized.length)}`,
      name,
      streamUrl: rawUrl,
      frequency: extractFrequencyClient(name),
      province,
      city: state || (countryCode === 'NP' ? province : country),
      country,
      countryCode,
      genre: firstTag
        ? firstTag.charAt(0).toUpperCase() + firstTag.slice(1)
        : countryCode === 'NP'
        ? 'Nepali FM'
        : 'Live Radio',
      language:
        String(r.language || (countryCode === 'NP' ? 'Nepali' : ''))
          .split(',')[0]
          .trim()
          .slice(0, 40) || undefined,
      codec: String(r.codec || 'MP3').toUpperCase().slice(0, 16),
      bitrate: Number(r.bitrate) > 0 ? Number(r.bitrate) : undefined,
      favicon: sanitizeHttp(r.favicon),
      homepage: sanitizeHttp(r.homepage),
      votes: Number(r.votes) || 0,
    });
  }

  return normalized;
}

export async function fetchRadioDirectory(params: {
  scope: RadioDirectoryScope;
  queryText?: string;
  tag?: string;
}): Promise<RadioStation[]> {
  const qs = new URLSearchParams();
  qs.set('scope', params.scope);
  if (params.queryText?.trim()) {
    qs.set('q', params.queryText.trim());
  }
  if (params.tag?.trim()) {
    qs.set('tag', params.tag.trim());
  }

  try {
    const resp = await fetch(apiUrl(`/api/radio/stations?${qs.toString()}`));
    if (resp.ok && isJsonResponse(resp)) {
      const data = (await resp.json()) as { stations?: RadioStation[] };
      if (Array.isArray(data.stations) && data.stations.length > 0) {
        return data.stations;
      }
    }
  } catch {
    // Static host or offline backend — fall back to direct browser Radio Browser API
  }

  const directStations = await fetchRadioBrowserDirectClient(params);
  if (directStations.length > 0) {
    return directStations;
  }

  if (params.queryText?.trim()) {
    const q = params.queryText.trim().toLowerCase();
    const pool = [
      ...CURATED_NEPAL_FALLBACK_STATIONS,
      ...CURATED_INDIA_FALLBACK_STATIONS,
      ...CURATED_WORLD_FALLBACK_STATIONS,
    ];
    return pool.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.genre.toLowerCase().includes(q) ||
        s.country.toLowerCase().includes(q)
    );
  }

  if (params.scope === 'india') return CURATED_INDIA_FALLBACK_STATIONS;
  if (params.scope === 'world') return CURATED_WORLD_FALLBACK_STATIONS;
  return CURATED_NEPAL_FALLBACK_STATIONS;
}

/**
 * Returns the safest playback URL for the browser.
 * Any non-HTTPS stream on an HTTPS page automatically routes through our server proxy
 * when available so Mixed-Content browser restrictions never block Nepali FM streams.
 */
export function resolvePlaybackUrl(streamUrl: string, forceProxy = false): string {
  const trimmed = streamUrl.trim();
  const isPageHttps =
    typeof window !== 'undefined' && window.location.protocol === 'https:';
  const needsProxy = forceProxy || (isPageHttps && trimmed.startsWith('http://'));
  if (needsProxy) {
    return apiUrl(`/api/radio/stream?url=${encodeURIComponent(trimmed)}`);
  }
  return trimmed;
}

/**
 * Subscribe to user's private favorite and recently played radio stations.
 */
export function subscribeToMyRadioPreferences(
  userId: string,
  onUpdate: (prefs: RadioPreferences) => void
): () => void {
  const ref = doc(db, 'radio_preferences', userId);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as RadioPreferences;
        onUpdate({
          userId: data.userId || userId,
          favoriteStationIds: Array.isArray(data.favoriteStationIds)
            ? data.favoriteStationIds
            : [],
          recentStationIds: Array.isArray(data.recentStationIds)
            ? data.recentStationIds
            : [],
          updatedAt: data.updatedAt || new Date().toISOString(),
        });
      } else {
        onUpdate({
          userId,
          favoriteStationIds: [],
          recentStationIds: [],
          updatedAt: new Date().toISOString(),
        });
      }
    },
    (err) => {
      console.warn('Radio preferences subscription error:', err);
    }
  );
}

/**
 * Persist user's favorite and recently played station IDs in Firestore.
 */
export async function saveMyRadioPreferences(
  userId: string,
  favoriteStationIds: string[],
  recentStationIds: string[]
): Promise<void> {
  const safeFavs = Array.from(
    new Set(favoriteStationIds.filter((id) => typeof id === 'string' && id.trim().length > 0))
  ).slice(0, 100);
  const safeRecents = Array.from(
    new Set(recentStationIds.filter((id) => typeof id === 'string' && id.trim().length > 0))
  ).slice(0, 30);

  const payload: RadioPreferences = {
    userId,
    favoriteStationIds: safeFavs,
    recentStationIds: safeRecents,
    updatedAt: new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'radio_preferences', userId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `radio_preferences/${userId}`);
  }
}

/**
 * Subscribe to community-submitted custom FM / online radio stations.
 */
export function subscribeToCommunityRadioStations(
  onUpdate: (stations: RadioStation[]) => void
): () => void {
  const q = query(
    collection(db, 'radio_stations'),
    where('isActive', '==', true)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: RadioStation[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        list.push({
          id: docSnap.id,
          name: String(d.name || ''),
          streamUrl: String(d.streamUrl || ''),
          frequency: typeof d.frequency === 'string' ? d.frequency : undefined,
          province: (d.province as NepalProvince) || 'National',
          city: typeof d.city === 'string' ? d.city : undefined,
          country: String(d.country || 'Nepal'),
          countryCode: String(d.countryCode || 'NP'),
          genre: String(d.genre || 'Nepali FM'),
          language: typeof d.language === 'string' ? d.language : undefined,
          isCommunity: true,
          uploaderId: typeof d.uploaderId === 'string' ? d.uploaderId : undefined,
          uploaderName: typeof d.uploaderName === 'string' ? d.uploaderName : undefined,
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : undefined,
        });
      });
      list.sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      onUpdate(list);
    },
    (err) => {
      console.warn('Community radio stations subscription error:', err);
      onUpdate([]);
    }
  );
}

/**
 * Add a custom local FM or online radio station to Firestore.
 */
export async function addCommunityRadioStation(params: {
  uploader: UserProfile;
  name: string;
  streamUrl: string;
  frequency?: string;
  province: NepalProvince;
  city?: string;
  genre: string;
  language?: string;
}): Promise<RadioStation> {
  const trimmedUrl = params.streamUrl.trim();
  if (!/^https?:\/\//i.test(trimmedUrl)) {
    throw new Error('Stream URL must start with https:// or http://');
  }

  const ref = doc(collection(db, 'radio_stations'));
  const now = new Date().toISOString();
  const isNepal = params.province !== 'International';

  const payload: Record<string, unknown> = {
    id: ref.id,
    name: params.name.trim().slice(0, 120),
    streamUrl: trimmedUrl.slice(0, 1000),
    province: params.province,
    country: isNepal ? 'Nepal' : 'International',
    countryCode: isNepal ? 'NP' : 'INT',
    genre: (params.genre.trim() || 'Nepali FM').slice(0, 60),
    uploaderId: params.uploader.uid,
    uploaderName: (params.uploader.fullName || params.uploader.username || 'Member').slice(0, 100),
    isActive: true,
    createdAt: now,
  };

  if (params.frequency?.trim()) {
    payload.frequency = params.frequency.trim().slice(0, 30);
  }
  if (params.city?.trim()) {
    payload.city = params.city.trim().slice(0, 80);
  }
  if (params.language?.trim()) {
    payload.language = params.language.trim().slice(0, 40);
  }

  try {
    await setDoc(ref, payload);
    return {
      ...(payload as unknown as RadioStation),
      isCommunity: true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `radio_stations/${ref.id}`);
    throw err;
  }
}

export async function deleteCommunityRadioStation(stationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'radio_stations', stationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `radio_stations/${stationId}`);
    throw err;
  }
}
