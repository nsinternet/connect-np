import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { CalendarEvent } from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';

export function subscribeToPersonalCalendarEvents(
  userId: string,
  callback: (events: CalendarEvent[]) => void
): () => void {
  const q = query(collection(db, 'calendar_events'), where('userId', '==', userId));

  return onSnapshot(
    q,
    (snap) => {
      const items: CalendarEvent[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as CalendarEvent;
        items.push({ ...data, id: docSnap.id });
      });
      items.sort((a, b) => a.adDate.localeCompare(b.adDate));
      callback(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'calendar_events');
      } catch (handled) {
        console.warn('Calendar events diagnostic:', handled);
      }
    }
  );
}

export async function createPersonalCalendarEvent(params: {
  userId: string;
  bsYear: number;
  bsMonth: number;
  bsDay: number;
  adDate: string;
  title: string;
  description?: string;
  category: CalendarEvent['category'];
  reminderTime?: string;
}): Promise<string> {
  const eventRef = doc(collection(db, 'calendar_events'));
  const now = new Date().toISOString();

  const payload: CalendarEvent = {
    id: eventRef.id,
    userId: params.userId,
    bsYear: params.bsYear,
    bsMonth: params.bsMonth,
    bsDay: params.bsDay,
    adDate: params.adDate,
    title: params.title.trim().slice(0, 140),
    description: (params.description || '').trim().slice(0, 500),
    category: params.category,
    reminderTime: (params.reminderTime || '').trim().slice(0, 20),
    createdAt: now,
  };

  try {
    await setDoc(eventRef, payload);
    return eventRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `calendar_events/${eventRef.id}`);
    throw err;
  }
}

export async function deletePersonalCalendarEvent(eventId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'calendar_events', eventId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `calendar_events/${eventId}`);
    throw err;
  }
}
