import {
  collection,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { FriendRequest, UserProfile } from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';

export type FriendRelationshipStatus =
  | 'self'
  | 'none'
  | 'outgoing_pending'
  | 'incoming_pending'
  | 'friends';

export interface FriendRelationshipState {
  status: FriendRelationshipStatus;
  request: FriendRequest | null;
}

export interface FriendRequestsSnapshot {
  all: FriendRequest[];
  incomingPending: FriendRequest[];
  outgoingPending: FriendRequest[];
  accepted: FriendRequest[];
}

const MAX_STORED_PHOTO_LENGTH = 4500;

function safePhotoUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  return url.length <= MAX_STORED_PHOTO_LENGTH ? url : '';
}

function safeStr(value: string | undefined, maxLen: number): string {
  if (!value || typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

/**
 * Deterministic pair ID so two users cannot create conflicting duplicate requests.
 * Matches Firestore rule regex `^[a-zA-Z0-9_\-]+$` and <= 128 chars.
 */
export function getFriendPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_').slice(0, 128);
}

/**
 * Resolve the relationship status between currentUserId and targetUserId
 * from a live list of friend requests involving currentUserId.
 */
export function getRelationshipState(
  currentUserId: string | undefined,
  targetUserId: string,
  requests: FriendRequest[]
): FriendRelationshipState {
  if (!currentUserId) return { status: 'none', request: null };
  if (currentUserId === targetUserId) return { status: 'self', request: null };

  const matching = requests.filter(
    (r) =>
      (r.fromUserId === currentUserId && r.toUserId === targetUserId) ||
      (r.fromUserId === targetUserId && r.toUserId === currentUserId)
  );

  if (matching.length === 0) return { status: 'none', request: null };

  // Prefer accepted over pending if legacy duplicate exists
  const accepted = matching.find((r) => r.status === 'accepted');
  if (accepted) return { status: 'friends', request: accepted };

  const pending = matching.find((r) => r.status === 'pending');
  if (pending) {
    return {
      status: pending.fromUserId === currentUserId ? 'outgoing_pending' : 'incoming_pending',
      request: pending,
    };
  }

  return { status: 'none', request: null };
}

/**
 * Subscribe in real time to all friend requests where the current user is either sender or receiver.
 * Uses two separate equality queries to satisfy Firestore rules and avoid composite indexes.
 */
export function subscribeToFriendRequests(
  userId: string,
  callback: (snapshot: FriendRequestsSnapshot) => void
): () => void {
  const colRef = collection(db, 'friend_requests');
  const sentMap = new Map<string, FriendRequest>();
  const receivedMap = new Map<string, FriendRequest>();

  const emit = () => {
    const merged = new Map<string, FriendRequest>();
    sentMap.forEach((v, k) => merged.set(k, v));
    receivedMap.forEach((v, k) => merged.set(k, v));

    const all = Array.from(merged.values()).sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
    );

    const incomingPending = all.filter((r) => r.status === 'pending' && r.toUserId === userId);
    const outgoingPending = all.filter((r) => r.status === 'pending' && r.fromUserId === userId);
    const accepted = all.filter((r) => r.status === 'accepted');

    callback({ all, incomingPending, outgoingPending, accepted });
  };

  const unsubSent = onSnapshot(
    query(colRef, where('fromUserId', '==', userId)),
    (snap) => {
      sentMap.clear();
      snap.forEach((d) => {
        const data = d.data() as FriendRequest;
        sentMap.set(d.id, { ...data, id: d.id });
      });
      emit();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'friend_requests');
      } catch (handled) {
        console.warn('Sent friend requests diagnostic:', handled);
      }
    }
  );

  const unsubReceived = onSnapshot(
    query(colRef, where('toUserId', '==', userId)),
    (snap) => {
      receivedMap.clear();
      snap.forEach((d) => {
        const data = d.data() as FriendRequest;
        receivedMap.set(d.id, { ...data, id: d.id });
      });
      emit();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'friend_requests');
      } catch (handled) {
        console.warn('Received friend requests diagnostic:', handled);
      }
    }
  );

  return () => {
    unsubSent();
    unsubReceived();
  };
}

/**
 * Send a friend request to another user.
 * If the target user already sent us a pending request, automatically accepts it!
 */
export async function sendFriendRequestToUser(
  currentUser: UserProfile,
  targetUser: UserProfile
): Promise<{ status: 'pending' | 'accepted'; requestId: string }> {
  if (currentUser.uid === targetUser.uid) {
    throw new Error('You cannot send a friend request to yourself.');
  }

  const pairId = getFriendPairId(currentUser.uid, targetUser.uid);
  const reqRef = doc(db, 'friend_requests', pairId);
  const now = new Date().toISOString();

  try {
    const existingSnap = await getDoc(reqRef);
    if (existingSnap.exists()) {
      const existing = existingSnap.data() as FriendRequest;
      if (existing.status === 'accepted') {
        return { status: 'accepted', requestId: pairId };
      }
      // If the other user already requested us, accept immediately!
      if (existing.status === 'pending' && existing.toUserId === currentUser.uid) {
        await acceptFriendRequest(existing, currentUser);
        return { status: 'accepted', requestId: pairId };
      }
      // If we already sent a pending request, nothing to duplicate
      if (existing.status === 'pending' && existing.fromUserId === currentUser.uid) {
        return { status: 'pending', requestId: pairId };
      }
      // If previously rejected, remove stale doc before creating fresh request
      await deleteDoc(reqRef);
    }

    const payload: FriendRequest = {
      id: pairId,
      fromUserId: currentUser.uid,
      fromUserName: safeStr(currentUser.fullName || currentUser.username || 'User', 100),
      fromUserUsername: safeStr(currentUser.username, 50),
      fromUserPhoto: safePhotoUrl(currentUser.photoURL),
      toUserId: targetUser.uid,
      toUserName: safeStr(targetUser.fullName || targetUser.username || 'User', 100),
      toUserUsername: safeStr(targetUser.username, 50),
      toUserPhoto: safePhotoUrl(targetUser.photoURL),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    await setDoc(reqRef, payload);

    // Send live notification to recipient (non-fatal)
    try {
      const notifRef = doc(collection(db, 'notifications'));
      await setDoc(notifRef, {
        id: notifRef.id,
        userId: targetUser.uid,
        senderId: currentUser.uid,
        senderName: safeStr(currentUser.fullName || currentUser.username, 100),
        senderPhotoURL: safePhotoUrl(currentUser.photoURL),
        type: 'friend_request',
        title: 'New Friend Request',
        body: `${currentUser.fullName || currentUser.username} sent you a friend request.`,
        link: '/friends',
        isRead: false,
        createdAt: now,
      });
    } catch (notifErr) {
      console.warn('Friend request notification failed:', notifErr);
    }

    return { status: 'pending', requestId: pairId };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `friend_requests/${pairId}`);
    throw err;
  }
}

/**
 * Accept an incoming friend request and notify the requester.
 */
export async function acceptFriendRequest(
  request: FriendRequest,
  currentUser: UserProfile
): Promise<void> {
  const reqRef = doc(db, 'friend_requests', request.id);
  const now = new Date().toISOString();

  try {
    await updateDoc(reqRef, {
      status: 'accepted',
      updatedAt: now,
    });

    // Notify original requester (non-fatal)
    try {
      const notifRef = doc(collection(db, 'notifications'));
      await setDoc(notifRef, {
        id: notifRef.id,
        userId: request.fromUserId,
        senderId: currentUser.uid,
        senderName: safeStr(currentUser.fullName || currentUser.username, 100),
        senderPhotoURL: safePhotoUrl(currentUser.photoURL),
        type: 'friend_request',
        title: 'Friend Request Accepted',
        body: `${currentUser.fullName || currentUser.username} accepted your friend request!`,
        link: `/profile/${currentUser.uid}`,
        isRead: false,
        createdAt: now,
      });
    } catch (notifErr) {
      console.warn('Friend acceptance notification failed:', notifErr);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friend_requests/${request.id}`);
    throw err;
  }
}

/**
 * Decline an incoming friend request (deletes the pending doc so either side can re-request later).
 */
export async function declineFriendRequest(requestId: string): Promise<void> {
  const reqRef = doc(db, 'friend_requests', requestId);
  try {
    await deleteDoc(reqRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friend_requests/${requestId}`);
    throw err;
  }
}

/**
 * Cancel an outgoing pending friend request.
 */
export async function cancelFriendRequest(requestId: string): Promise<void> {
  const reqRef = doc(db, 'friend_requests', requestId);
  try {
    await deleteDoc(reqRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friend_requests/${requestId}`);
    throw err;
  }
}

/**
 * Remove an existing friend connection.
 */
export async function unfriendUser(requestId: string): Promise<void> {
  const reqRef = doc(db, 'friend_requests', requestId);
  try {
    await deleteDoc(reqRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friend_requests/${requestId}`);
    throw err;
  }
}
