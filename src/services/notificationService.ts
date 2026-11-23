import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  getDocs,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { NotificationItem } from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';

// Create a notification document
export async function createNotification(input: {
  userId: string;
  senderId?: string;
  senderName?: string;
  senderPhotoURL?: string;
  type: NotificationItem['type'];
  title: string;
  body: string;
  link?: string;
}): Promise<void> {
  const notifRef = doc(collection(db, 'notifications'));
  const payload: NotificationItem = {
    id: notifRef.id,
    userId: input.userId,
    type: input.type,
    title: input.title.slice(0, 200),
    body: input.body.slice(0, 500),
    isRead: false,
    createdAt: new Date().toISOString(),
    ...(input.senderId ? { senderId: input.senderId } : {}),
    ...(input.senderName ? { senderName: input.senderName.slice(0, 100) } : {}),
    ...(input.senderPhotoURL && input.senderPhotoURL.length <= 5000
      ? { senderPhotoURL: input.senderPhotoURL }
      : {}),
    ...(input.link ? { link: input.link } : {}),
  };

  try {
    await setDoc(notifRef, payload);
  } catch (err) {
    console.warn('Create notification error:', err);
  }
}

// Subscribe to user notifications in real time
export function subscribeToNotifications(
  userId: string,
  onUpdate: (notifications: NotificationItem[]) => void
) {
  const notifRef = collection(db, 'notifications');
  const q = query(
    notifRef,
    where('userId', '==', userId),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: NotificationItem[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ ...(docSnap.data() as NotificationItem), id: docSnap.id });
      });
      onUpdate(items);
    },
    (err) => {
      console.warn('Notification subscription error:', err);
      // Fallback without orderBy if composite index needed
      const fallbackQuery = query(notifRef, where('userId', '==', userId));
      return onSnapshot(fallbackQuery, (snap) => {
        const fallbackItems: NotificationItem[] = [];
        snap.forEach((d) => fallbackItems.push({ ...(d.data() as NotificationItem), id: d.id }));
        fallbackItems.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        onUpdate(fallbackItems);
      });
    }
  );
}

// Mark notification as read
export async function markNotificationAsRead(id: string): Promise<void> {
  const ref = doc(db, 'notifications', id);
  try {
    await updateDoc(ref, { isRead: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

// Mark all as read
export async function markAllNotificationsAsRead(userId: string): Promise<void> {
  const notifRef = collection(db, 'notifications');
  const q = query(notifRef, where('userId', '==', userId), where('isRead', '==', false));
  try {
    const snap = await getDocs(q);
    const updates = snap.docs.map((d) => updateDoc(d.ref, { isRead: true }));
    await Promise.all(updates);
  } catch (err) {
    console.error('Mark all notifications error:', err);
  }
}

// Delete notification
export async function deleteNotification(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `notifications/${id}`);
  }
}
