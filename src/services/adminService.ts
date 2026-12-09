import {
  collection,
  doc,
  getDocs,
  updateDoc,
  deleteDoc,
  deleteField,
  query,
  limit,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { UserProfile, Report, Post } from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';

export interface AdminStats {
  totalUsers: number;
  totalPosts: number;
  totalChats: number;
  pendingReports: number;
}

// Fetch platform statistics
export async function getAdminPlatformStats(): Promise<AdminStats> {
  try {
    const [usersSnap, postsSnap, chatsSnap, reportsSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'posts')),
      getDocs(collection(db, 'chats')),
      getDocs(collection(db, 'reports')),
    ]);

    const pendingReportsCount = reportsSnap.docs.filter(
      (d) => d.data().status === 'pending'
    ).length;

    return {
      totalUsers: usersSnap.size,
      totalPosts: postsSnap.size,
      totalChats: chatsSnap.size,
      pendingReports: pendingReportsCount,
    };
  } catch (err) {
    console.error('Failed to get admin stats:', err);
    return { totalUsers: 0, totalPosts: 0, totalChats: 0, pendingReports: 0 };
  }
}

// Fetch all registered users for administration
export async function getAdminUsersList(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    const users: UserProfile[] = [];
    snap.forEach((d) => users.push(d.data() as UserProfile));
    return users;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
    return [];
  }
}

// Toggle user verification badge
export async function toggleUserVerification(uid: string, isVerified: boolean): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
      isVerified: !isVerified,
      verifiedBadgeType: !isVerified ? 'purple_tick' : deleteField(),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function toggleUserAdminRole(uid: string, currentRole: string): Promise<void> {
  const userRef = doc(db, 'users', uid);
  const newRole = currentRole === 'admin' ? 'user' : 'admin';
  try {
    const updatePayload: Record<string, any> = {
      role: newRole,
      updatedAt: new Date().toISOString(),
    };
    if (newRole === 'admin') {
      updatePayload.isVerified = true;
      updatePayload.verifiedBadgeType = 'purple_tick';
      updatePayload.badgeTier = 'lifetime';
      updatePayload.badgeExpiresAt = 'permanent';
    }
    await updateDoc(userRef, updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// Fetch reports list
export async function getAdminReports(): Promise<Report[]> {
  try {
    const snap = await getDocs(collection(db, 'reports'));
    const reports: Report[] = [];
    snap.forEach((d) => reports.push({ ...(d.data() as Report), id: d.id }));
    reports.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return reports;
  } catch (err) {
    console.error('Failed to get reports:', err);
    return [];
  }
}

// Resolve or dismiss report
export async function updateReportStatus(
  reportId: string,
  status: 'resolved' | 'dismissed',
  resolutionNotes?: string
): Promise<void> {
  const reportRef = doc(db, 'reports', reportId);
  try {
    await updateDoc(reportRef, {
      status,
      resolutionNotes: resolutionNotes || '',
      resolvedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
  }
}

// Admin remove reported post
export async function removeReportedPost(postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'posts', postId));
  } catch (err) {
    console.error('Admin remove post error:', err);
  }
}
