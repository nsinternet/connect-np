import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';
import { NepalNewsResponse, NewsPost } from '../types';

export const NEPAL_NEWS_TOPICS = [
  'Top Stories',
  'Politics & Policy',
  'Economy & NEPSE',
  'Tech & Startups',
  'Sports & Cricket',
  'Tourism & Heritage',
  'Weather & Highways',
  'Culture & Lifestyle',
] as const;

export const DEFAULT_NEWS_TOPICS: string[] = [
  'Top Stories',
  'Economy & NEPSE',
  'Tech & Startups',
  'Sports & Cricket',
];

export const NEPAL_CITIES = [
  'All Nepal',
  'Kathmandu',
  'Pokhara',
  'Lalitpur',
  'Bhaktapur',
  'Biratnagar',
  'Chitwan',
  'Butwal',
  'Birgunj',
  'Dharan',
  'Nepalgunj',
  'Dhangadhi',
] as const;

export interface FetchNepalNewsParams {
  topics?: string[];
  city?: string;
  query?: string;
  language?: 'en' | 'np';
  forceRefresh?: boolean;
  signal?: AbortSignal;
}

export async function fetchNepalNews(
  params: FetchNepalNewsParams
): Promise<NepalNewsResponse> {
  const response = await fetch('/api/news/nepal', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    signal: params.signal,
    body: JSON.stringify({
      topics: params.topics,
      city: params.city,
      query: params.query,
      language: params.language || 'en',
      forceRefresh: Boolean(params.forceRefresh),
    }),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errMessage =
      (data && typeof data.error === 'string' && data.error) ||
      `Unable to load Nepal news (HTTP ${response.status}).`;
    throw new Error(errMessage);
  }

  return data as NepalNewsResponse;
}

export async function saveUserNewsPreferences(
  userId: string,
  prefs: { newsTopics: string[]; newsCity: string }
): Promise<void> {
  const cleanTopics = Array.from(
    new Set(prefs.newsTopics.map((t) => t.trim()).filter(Boolean))
  ).slice(0, 12);

  const cleanCity = (prefs.newsCity || 'All Nepal').trim().slice(0, 60);

  try {
    await updateDoc(doc(db, 'users', userId), {
      newsTopics: cleanTopics.length > 0 ? cleanTopics : DEFAULT_NEWS_TOPICS,
      newsCity: cleanCity || 'All Nepal',
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    throw err;
  }
}

export function subscribeToNewsPosts(
  onUpdate: (posts: NewsPost[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'news_posts'),
    where('isPublished', '==', true)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const posts = snapshot.docs
        .map((d) => d.data() as NewsPost)
        .sort((a, b) => {
          const timeA = Date.parse(a.createdAt || '') || 0;
          const timeB = Date.parse(b.createdAt || '') || 0;
          return timeB - timeA;
        });
      onUpdate(posts);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'news_posts');
      } catch (handledErr) {
        onError?.(handledErr);
      }
    }
  );
}

export interface CreateNewsPostInput {
  headline: string;
  content: string;
  category: string;
  location: string;
  language: 'np' | 'en';
  sourceName: string;
  sourceUrl?: string;
  imageUrl?: string;
  isBreaking: boolean;
  authorId: string;
  authorName: string;
  authorPhotoURL?: string;
}

export async function createNewsPost(input: CreateNewsPostInput): Promise<NewsPost> {
  const id = `news_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();

  const headline = input.headline.trim().slice(0, 200);
  const content = input.content.trim().slice(0, 4000);
  const category = (input.category.trim() || 'Top Stories').slice(0, 60);
  const location = (input.location.trim() || 'Nepal').slice(0, 80);
  const language: 'np' | 'en' = input.language === 'en' ? 'en' : 'np';
  const sourceName = (input.sourceName.trim() || input.authorName.trim() || 'Connect Nepal Reporter').slice(0, 100);
  const authorName = (input.authorName.trim() || 'Connect Nepal User').slice(0, 100);

  if (!headline) {
    throw new Error('Please enter a news headline.');
  }
  if (!content) {
    throw new Error('Please write the news story.');
  }

  const payload: NewsPost = {
    id,
    headline,
    content,
    category,
    location,
    language,
    sourceName,
    isBreaking: Boolean(input.isBreaking),
    authorId: input.authorId,
    authorName,
    likesCount: 0,
    likedBy: [],
    isPublished: true,
    createdAt: now,
    updatedAt: now,
  };

  const trimmedSourceUrl = input.sourceUrl?.trim();
  if (trimmedSourceUrl && /^https?:\/\//i.test(trimmedSourceUrl)) {
    payload.sourceUrl = trimmedSourceUrl.slice(0, 1000);
  }

  const trimmedImageUrl = input.imageUrl?.trim();
  if (trimmedImageUrl && trimmedImageUrl.length <= 350000) {
    payload.imageUrl = trimmedImageUrl;
  }

  const trimmedAvatar = input.authorPhotoURL?.trim();
  if (trimmedAvatar && trimmedAvatar.length <= 5000) {
    payload.authorPhotoURL = trimmedAvatar;
  }

  try {
    await setDoc(doc(db, 'news_posts', id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `news_posts/${id}`);
    throw err;
  }
}

export async function toggleNewsPostLike(
  post: NewsPost,
  userId: string
): Promise<void> {
  const currentLikedBy = Array.isArray(post.likedBy) ? post.likedBy : [];
  const alreadyLiked = currentLikedBy.includes(userId);
  const nextLikedBy = alreadyLiked
    ? currentLikedBy.filter((uid) => uid !== userId)
    : Array.from(new Set([...currentLikedBy, userId])).slice(0, 500);

  try {
    await updateDoc(doc(db, 'news_posts', post.id), {
      likedBy: nextLikedBy,
      likesCount: nextLikedBy.length,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `news_posts/${post.id}`);
    throw err;
  }
}

export async function deleteNewsPost(postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'news_posts', postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `news_posts/${postId}`);
    throw err;
  }
}

