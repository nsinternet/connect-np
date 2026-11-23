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

export type RadioDirectoryScope = 'nepal' | 'world' | 'india';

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

  const resp = await fetch(`/api/radio/stations?${qs.toString()}`);
  if (!resp.ok) {
    throw new Error('Could not load live radio stations.');
  }
  const data = (await resp.json()) as { stations?: RadioStation[] };
  return Array.isArray(data.stations) ? data.stations : [];
}

/**
 * Returns the safest playback URL for the browser.
 * Any non-HTTPS stream on an HTTPS page automatically routes through our server proxy
 * so Mixed-Content browser restrictions never block Nepali FM streams.
 */
export function resolvePlaybackUrl(streamUrl: string, forceProxy = false): string {
  const trimmed = streamUrl.trim();
  const isPageHttps =
    typeof window !== 'undefined' && window.location.protocol === 'https:';
  const needsProxy = forceProxy || (isPageHttps && trimmed.startsWith('http://'));
  if (needsProxy) {
    return `/api/radio/stream?url=${encodeURIComponent(trimmed)}`;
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
