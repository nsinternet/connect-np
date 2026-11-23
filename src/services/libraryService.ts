import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';
import {
  LibraryBook,
  LibraryBookCategory,
  LibraryBookChapter,
  LibraryCoverStyle,
  LibraryProgress,
  UserProfile,
} from '../types';

export function estimateReadMinutes(chapters: LibraryBookChapter[]): number {
  const words = chapters.reduce((sum, ch) => {
    const text = `${ch.title} ${ch.content}`.trim();
    if (!text) return sum;
    return sum + text.split(/\s+/).length;
  }, 0);
  return Math.max(1, Math.min(1200, Math.ceil(words / 180)));
}

function sanitizeIdPart(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
}

export function buildProgressDocId(userId: string, bookId: string): string {
  return `${sanitizeIdPart(userId)}_${sanitizeIdPart(bookId)}`.slice(0, 128);
}

/**
 * Subscribe to all published community books (plus current user's own books) in real time.
 */
export function subscribeToLibraryBooks(
  onUpdate: (books: LibraryBook[]) => void
): () => void {
  const q = query(
    collection(db, 'library_books'),
    where('isPublished', '==', true)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: LibraryBook[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as LibraryBook;
        items.push({ ...data, id: docSnap.id });
      });
      items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onUpdate(items);
    },
    (err) => {
      console.warn('Library books subscription error:', err);
      onUpdate([]);
    }
  );
}

/**
 * Subscribe to the current user's private bookmarks, chapter progress, and personal notes.
 */
export function subscribeToMyLibraryProgress(
  userId: string,
  onUpdate: (progressMap: Record<string, LibraryProgress>) => void
): () => void {
  const q = query(
    collection(db, 'library_progress'),
    where('userId', '==', userId)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, LibraryProgress> = {};
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as LibraryProgress;
        map[data.bookId] = { ...data, id: docSnap.id };
      });
      onUpdate(map);
    },
    (err) => {
      console.warn('Library progress subscription error:', err);
      onUpdate({});
    }
  );
}

/**
 * Publish a new book / study note to the community E-Library.
 */
export async function publishLibraryBook(params: {
  uploader: UserProfile;
  title: string;
  subtitle?: string;
  authorName: string;
  category: LibraryBookCategory;
  language: 'English' | 'Nepali' | 'Bilingual';
  description: string;
  coverStyle: LibraryCoverStyle;
  coverImageUrl?: string;
  resourceUrl?: string;
  chapters: LibraryBookChapter[];
}): Promise<string> {
  const bookRef = doc(collection(db, 'library_books'));
  const now = new Date().toISOString();

  const cleanChapters = params.chapters
    .map((ch, idx) => ({
      title: (ch.title || `Chapter ${idx + 1}`).trim().slice(0, 140),
      content: ch.content.trim().slice(0, 20000),
    }))
    .filter((ch) => ch.content.length > 0)
    .slice(0, 30);

  if (cleanChapters.length === 0) {
    throw new Error('Please add at least one chapter with content.');
  }

  const payload: Record<string, unknown> = {
    id: bookRef.id,
    title: params.title.trim().slice(0, 160),
    authorName: (params.authorName.trim() || params.uploader.fullName || 'Community Author').slice(0, 100),
    uploaderId: params.uploader.uid,
    uploaderName: (params.uploader.fullName || params.uploader.username || 'Member').slice(0, 100),
    category: params.category,
    language: params.language,
    description: params.description.trim().slice(0, 1200),
    coverStyle: params.coverStyle,
    chapters: cleanChapters,
    readTimeMinutes: estimateReadMinutes(cleanChapters),
    readsCount: 0,
    likesCount: 0,
    likedBy: [],
    isPublished: true,
    createdAt: now,
    updatedAt: now,
  };

  if (params.subtitle?.trim()) {
    payload.subtitle = params.subtitle.trim().slice(0, 220);
  }
  if (params.coverImageUrl?.trim() && params.coverImageUrl.trim().length <= 5000) {
    payload.coverImageUrl = params.coverImageUrl.trim();
  }
  if (params.resourceUrl?.trim() && params.resourceUrl.trim().length <= 1000) {
    payload.resourceUrl = params.resourceUrl.trim();
  }

  try {
    await setDoc(bookRef, payload);
    return bookRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `library_books/${bookRef.id}`);
    throw err;
  }
}

/**
 * Delete a community book (owner or admin only).
 */
export async function deleteLibraryBook(bookId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'library_books', bookId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `library_books/${bookId}`);
    throw err;
  }
}

/**
 * Increment readsCount by 1 for a Firestore-stored community book.
 */
export async function recordBookRead(book: LibraryBook): Promise<void> {
  if (book.isCurated) return;
  try {
    await updateDoc(doc(db, 'library_books', book.id), {
      readsCount: (book.readsCount || 0) + 1,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Could not increment book read count:', err);
  }
}

/**
 * Toggle like on a Firestore-stored community book.
 */
export async function toggleBookLike(book: LibraryBook, userId: string): Promise<void> {
  if (book.isCurated) return;
  const currentLikes = Array.isArray(book.likedBy) ? book.likedBy : [];
  const hasLiked = currentLikes.includes(userId);
  const nextLikedBy = hasLiked
    ? currentLikes.filter((uid) => uid !== userId)
    : Array.from(new Set([...currentLikes, userId])).slice(0, 500);

  try {
    await updateDoc(doc(db, 'library_books', book.id), {
      likedBy: nextLikedBy,
      likesCount: nextLikedBy.length,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `library_books/${book.id}`);
    throw err;
  }
}

/**
 * Save or update private reading progress, bookmark status, or personal study note.
 */
export async function upsertLibraryProgress(params: {
  userId: string;
  bookId: string;
  bookTitle: string;
  currentChapterIndex?: number;
  progressPercent?: number;
  isBookmarked?: boolean;
  personalNote?: string;
}): Promise<void> {
  const progressId = buildProgressDocId(params.userId, params.bookId);
  const ref = doc(db, 'library_progress', progressId);
  const now = new Date().toISOString();

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existing = existingSnap.data() as LibraryProgress;
      const updatePayload: Record<string, unknown> = {
        bookTitle: params.bookTitle.slice(0, 160),
        currentChapterIndex:
          typeof params.currentChapterIndex === 'number'
            ? Math.max(0, Math.min(100, params.currentChapterIndex))
            : existing.currentChapterIndex,
        progressPercent:
          typeof params.progressPercent === 'number'
            ? Math.max(0, Math.min(100, Math.round(params.progressPercent)))
            : existing.progressPercent,
        isBookmarked:
          typeof params.isBookmarked === 'boolean'
            ? params.isBookmarked
            : existing.isBookmarked,
        lastReadAt: now,
        updatedAt: now,
      };
      if (typeof params.personalNote === 'string') {
        updatePayload.personalNote = params.personalNote.slice(0, 2000);
      } else if (existing.personalNote !== undefined) {
        updatePayload.personalNote = existing.personalNote;
      }
      await updateDoc(ref, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        id: progressId,
        userId: params.userId,
        bookId: params.bookId.slice(0, 128),
        bookTitle: params.bookTitle.slice(0, 160),
        currentChapterIndex: Math.max(0, Math.min(100, params.currentChapterIndex ?? 0)),
        progressPercent: Math.max(0, Math.min(100, Math.round(params.progressPercent ?? 0))),
        isBookmarked: Boolean(params.isBookmarked),
        lastReadAt: now,
        createdAt: now,
        updatedAt: now,
      };
      if (typeof params.personalNote === 'string' && params.personalNote.length > 0) {
        createPayload.personalNote = params.personalNote.slice(0, 2000);
      }
      await setDoc(ref, createPayload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `library_progress/${progressId}`);
    throw err;
  }
}
