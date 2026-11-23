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

// Follow / Unfollow a user
export async function toggleFollowUser(
  currentUserId: string,
  targetUserId: string,
  isFollowing: boolean
): Promise<void> {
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

    // If following, trigger notification
    if (!isFollowing) {
      const currentSnap = await getDoc(currentUserRef);
      const curData = currentSnap.data() as UserProfile;
      await setDoc(doc(collection(db, 'notifications')), {
        id: doc(collection(db, 'notifications')).id,
        userId: targetUserId,
        senderId: currentUserId,
        senderName: curData.fullName || curData.username,
        senderPhotoURL: curData.photoURL || '',
        type: 'follower',
        title: 'New Follower',
        body: `${curData.fullName || curData.username} started following you.`,
        link: `/profile/${currentUserId}`,
        isRead: false,
        createdAt: new Date().toISOString(),
      });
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

  const newRequest: FriendRequest = {
    id: reqId,
    fromUserId: currentUser.uid,
    fromUserName: currentUser.fullName || currentUser.username,
    fromUserPhoto: currentUser.photoURL || '',
    toUserId: targetUserId,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'friend_requests', reqId), newRequest);

    // Notify receiver
    await setDoc(doc(collection(db, 'notifications')), {
      id: doc(collection(db, 'notifications')).id,
      userId: targetUserId,
      senderId: currentUser.uid,
      senderName: currentUser.fullName || currentUser.username,
      senderPhotoURL: currentUser.photoURL || '',
      type: 'friend_request',
      title: 'Friend Request',
      body: `${currentUser.fullName || currentUser.username} sent you a connection request.`,
      link: '/friends',
      isRead: false,
      createdAt: now,
    });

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
