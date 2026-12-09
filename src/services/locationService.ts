import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';
import { createNotification } from './notificationService';
import { LiveLocationShare, UserProfile } from '../types';

export const SHARE_DURATIONS = [
  { id: '15m', label: '15 min', minutes: 15 },
  { id: '1h', label: '1 hour', minutes: 60 },
  { id: '8h', label: '8 hours', minutes: 480 },
  { id: '24h', label: '24 hours', minutes: 1440 },
] as const;

export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '';
  if (meters < 1000) {
    return `${Math.round(meters)} m away`;
  }
  return `${(meters / 1000).toFixed(meters < 10000 ? 2 : 1)} km away`;
}

export function formatLocationUpdatedAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ago`;
}

export function isLocationShareExpired(share: LiveLocationShare): boolean {
  if (!share.expiresAt) return false;
  const exp = new Date(share.expiresAt).getTime();
  return Number.isFinite(exp) && exp <= Date.now();
}

export async function publishLiveLocation(params: {
  user: UserProfile;
  lat: number;
  lng: number;
  accuracy?: number | null;
  speed?: number | null;
  heading?: number | null;
  sharedWithIds: string[];
  statusNote?: string;
  durationMinutes: number;
  startedAt?: string;
}): Promise<void> {
  const safeSharedIds = Array.from(
    new Set(
      params.sharedWithIds
        .filter((uid) => typeof uid === 'string' && uid.trim().length > 0 && uid !== params.user.uid)
        .map((uid) => uid.trim())
    )
  ).slice(0, 50);

  const nowIso = new Date().toISOString();
  const expiresAt = new Date(
    Date.now() + Math.max(5, Math.min(1440, params.durationMinutes)) * 60 * 1000
  ).toISOString();

  const clampedLat = Math.max(-90, Math.min(90, Number(params.lat)));
  const clampedLng = Math.max(-180, Math.min(180, Number(params.lng)));

  const payload: LiveLocationShare = {
    userId: params.user.uid,
    userName: (params.user.fullName || params.user.username || 'Member').slice(0, 100),
    username: (params.user.username || params.user.uid.slice(0, 12)).slice(0, 50),
    lat: clampedLat,
    lng: clampedLng,
    isSharing: true,
    sharedWithIds: safeSharedIds,
    expiresAt,
    startedAt: params.startedAt || nowIso,
    updatedAt: nowIso,
  };

  if (params.user.photoURL && params.user.photoURL.length <= 5000) {
    payload.userPhotoURL = params.user.photoURL;
  }
  if (typeof params.accuracy === 'number' && Number.isFinite(params.accuracy) && params.accuracy >= 0) {
    payload.accuracy = Math.min(100000, Math.round(params.accuracy));
  }
  if (typeof params.speed === 'number' && Number.isFinite(params.speed) && params.speed >= 0) {
    payload.speed = Math.min(500, Number(params.speed.toFixed(2)));
  }
  if (typeof params.heading === 'number' && Number.isFinite(params.heading) && params.heading >= 0 && params.heading <= 360) {
    payload.heading = Math.round(params.heading);
  }
  if (params.statusNote && params.statusNote.trim()) {
    payload.statusNote = params.statusNote.trim().slice(0, 120);
  }

  try {
    await setDoc(doc(db, 'live_locations', params.user.uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `live_locations/${params.user.uid}`);
    throw err;
  }
}

export async function stopLiveLocation(userId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'live_locations', userId), {
      isSharing: false,
      sharedWithIds: [],
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `live_locations/${userId}`);
    throw err;
  }
}

export async function notifyLocationShared(
  sender: UserProfile,
  recipientIds: string[],
  statusNote?: string
): Promise<void> {
  const uniqueIds = Array.from(new Set(recipientIds)).filter((id) => id && id !== sender.uid);
  await Promise.allSettled(
    uniqueIds.map((uid) =>
      createNotification({
        userId: uid,
        senderId: sender.uid,
        senderName: sender.fullName || sender.username,
        senderPhotoURL: sender.photoURL,
        type: 'message',
        title: `${sender.fullName || sender.username} shared their live location`,
        body: statusNote?.trim()
          ? `"${statusNote.trim()}" — Tap to track live on CONNECT NEPAL Map.`
          : 'Tap to track their real-time GPS location on Live Map.',
        link: '/location',
      })
    )
  );
}

export async function requestFriendLocationShare(
  requester: UserProfile,
  targetUserId: string
): Promise<void> {
  if (!targetUserId || targetUserId === requester.uid) return;
  await createNotification({
    userId: targetUserId,
    senderId: requester.uid,
    senderName: requester.fullName || requester.username,
    senderPhotoURL: requester.photoURL,
    type: 'message',
    title: `${requester.fullName || requester.username} requested your live location`,
    body: 'Open Live Map if you choose to share your real-time GPS location with them.',
    link: '/location',
  });
}

export function subscribeToMyLiveLocation(
  userId: string,
  callback: (share: LiveLocationShare | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'live_locations', userId),
    (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      callback(snap.data() as LiveLocationShare);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `live_locations/${userId}`);
      } catch (handled) {
        console.warn('My live location subscription diagnostic:', handled);
      }
    }
  );
}

export function subscribeToSharedWithMeLocations(
  userId: string,
  callback: (shares: LiveLocationShare[]) => void
): () => void {
  const q = query(
    collection(db, 'live_locations'),
    where('isSharing', '==', true),
    where('sharedWithIds', 'array-contains', userId)
  );

  return onSnapshot(
    q,
    (snap) => {
      const items: LiveLocationShare[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as LiveLocationShare;
        if (data.userId !== userId && data.isSharing && !isLocationShareExpired(data)) {
          items.push(data);
        }
      });
      items.sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      callback(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'live_locations');
      } catch (handled) {
        console.warn('Shared live locations subscription diagnostic:', handled);
      }
    }
  );
}
