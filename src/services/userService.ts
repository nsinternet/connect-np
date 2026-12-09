import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  query,
  where,
  limit,
  arrayUnion,
  arrayRemove,
  increment,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { UserProfile, FriendRequest, Report } from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';

// Search users by query string (matching username or fullName)
export async function searchUsers(searchTerm: string, limitCount = 20): Promise<UserProfile[]> {
  if (!searchTerm.trim()) return [];
  const cleanTerm = searchTerm.trim().toLowerCase();
  const usersRef = collection(db, 'users');

  try {
    const snap = await getDocs(query(usersRef, limit(60)));
    const results: UserProfile[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as UserProfile;
      if (
        data.username?.toLowerCase().includes(cleanTerm) ||
        data.fullName?.toLowerCase().includes(cleanTerm) ||
        data.email?.toLowerCase().includes(cleanTerm)
      ) {
        results.push(data);
      }
    });
    return results.slice(0, limitCount);
  } catch (err) {
    console.error('Search users error:', err);
    return [];
  }
}

// List available users for group member selection and contact discovery
export async function listAvailableUsers(limitCount = 60): Promise<UserProfile[]> {
  const usersRef = collection(db, 'users');
  try {
    const snap = await getDocs(query(usersRef, limit(limitCount)));
    const users: UserProfile[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as UserProfile;
      if (data.uid) {
        users.push(data);
      }
    });
    users.sort((a, b) => (a.fullName || a.username || '').localeCompare(b.fullName || b.username || ''));
    return users;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
    return [];
  }
}

// Get user profile by UID
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    return null;
  }
}

const MAX_STORED_PHOTO_LENGTH = 4200;

function safePhotoUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  return url.length <= MAX_STORED_PHOTO_LENGTH ? url : '';
}

function safeStr(value: string | undefined, maxLen: number): string {
  if (!value || typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

// Follow / Unfollow a user
export async function toggleFollowUser(
  currentUserId: string,
  targetUserId: string,
  isFollowing: boolean
): Promise<void> {
  if (!currentUserId || !targetUserId || currentUserId === targetUserId) return;
  const currentUserRef = doc(db, 'users', currentUserId);
  const targetUserRef = doc(db, 'users', targetUserId);

  try {
    // Update target's followersCount
    await updateDoc(targetUserRef, {
      followersCount: increment(isFollowing ? -1 : 1),
    });
    // Update current user's followingCount
    await updateDoc(currentUserRef, {
      followingCount: increment(isFollowing ? -1 : 1),
    });

    // If following, trigger notification (non-fatal)
    if (!isFollowing) {
      try {
        const currentSnap = await getDoc(currentUserRef);
        if (currentSnap.exists()) {
          const curData = currentSnap.data() as UserProfile;
          const notifRef = doc(collection(db, 'notifications'));
          const senderName = safeStr(curData.fullName || curData.username || 'Member', 100);
          await setDoc(notifRef, {
            id: notifRef.id,
            userId: targetUserId,
            senderId: currentUserId,
            senderName,
            senderPhotoURL: safePhotoUrl(curData.photoURL),
            type: 'follower',
            title: 'New Follower',
            body: `${senderName} started following you.`.slice(0, 480),
            link: `/profile/${currentUserId}`,
            isRead: false,
            createdAt: new Date().toISOString(),
          });
        }
      } catch (notifErr) {
        console.warn('Follow notification skipped:', notifErr);
      }
    }
  } catch (err) {
    console.error('Toggle follow error:', err);
  }
}

// Block / unblock a user
export async function toggleBlockUser(
  currentUserId: string,
  targetUserId: string,
  isBlocked: boolean
): Promise<void> {
  const currentUserRef = doc(db, 'users', currentUserId);
  try {
    await updateDoc(currentUserRef, {
      blockedUserIds: isBlocked ? arrayRemove(targetUserId) : arrayUnion(targetUserId),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${currentUserId}`);
  }
}

// Send a friend request
export async function sendFriendRequest(
  currentUser: UserProfile,
  targetUserId: string
): Promise<string> {
  const reqId = doc(collection(db, 'friend_requests')).id;
  const now = new Date().toISOString();
  const senderName = safeStr(currentUser.fullName || currentUser.username || 'Member', 100);
  const safePhoto = safePhotoUrl(currentUser.photoURL);

  const newRequest: FriendRequest = {
    id: reqId,
    fromUserId: currentUser.uid,
    fromUserName: senderName,
    fromUserPhoto: safePhoto,
    toUserId: targetUserId,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'friend_requests', reqId), newRequest);

    // Notify receiver (non-fatal)
    try {
      const notifRef = doc(collection(db, 'notifications'));
      await setDoc(notifRef, {
        id: notifRef.id,
        userId: targetUserId,
        senderId: currentUser.uid,
        senderName,
        senderPhotoURL: safePhoto,
        type: 'friend_request',
        title: 'Friend Request',
        body: `${senderName} sent you a connection request.`.slice(0, 480),
        link: '/friends',
        isRead: false,
        createdAt: now,
      });
    } catch (notifErr) {
      console.warn('Friend request notification skipped:', notifErr);
    }

    return reqId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `friend_requests/${reqId}`);
    throw err;
  }
}

// Respond to friend request (accept or reject)
export async function respondToFriendRequest(
  requestId: string,
  status: 'accepted' | 'rejected'
): Promise<void> {
  const reqRef = doc(db, 'friend_requests', requestId);
  try {
    await updateDoc(reqRef, {
      status,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friend_requests/${requestId}`);
  }
}

// Submit a moderation report
export async function submitReport(params: {
  reporterId: string;
  reporterName?: string;
  targetType: 'user' | 'post' | 'message';
  targetId: string;
  reason: string;
}): Promise<string> {
  const { reporterId, reporterName, targetType, targetId, reason } = params;
  const reportId = doc(collection(db, 'reports')).id;
  const now = new Date().toISOString();

  const newReport: Report = {
    id: reportId,
    reporterId,
    reporterName: reporterName || '',
    targetType,
    targetId,
    reason,
    status: 'pending',
    createdAt: now,
  };

  try {
    await setDoc(doc(db, 'reports', reportId), newReport);
    return reportId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
    throw err;
  }
}
