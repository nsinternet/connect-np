import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  updateDoc,
  query,
  orderBy,
  onSnapshot,
  arrayUnion,
  arrayRemove,
  increment,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { Post, Comment } from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';

// Subscribe to feed posts
export function subscribeToPosts(
  onUpdate: (posts: Post[]) => void,
  onError?: (err: Error) => void
) {
  const postsRef = collection(db, 'posts');
  const q = query(postsRef, orderBy('createdAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const posts: Post[] = [];
      snapshot.forEach((docSnap) => {
        posts.push({ ...(docSnap.data() as Post), id: docSnap.id });
      });
      onUpdate(posts);
    },
    (err) => {
      console.error('Error fetching posts:', err);
      if (onError) onError(err);
      try {
        handleFirestoreError(err, OperationType.LIST, 'posts');
      } catch (handled) {
        console.warn('Posts subscription diagnostic:', handled);
      }
    }
  );
}

// Create a feed post
export async function createPost(params: {
  authorId: string;
  authorName: string;
  authorPhotoURL?: string;
  caption: string;
  mediaUrls?: string[];
  mediaType?: 'image' | 'video' | 'text';
  hashtags?: string[];
}): Promise<string> {
  const { authorId, authorName, authorPhotoURL, caption, mediaUrls, mediaType, hashtags } = params;
  const postId = doc(collection(db, 'posts')).id;
  const now = new Date().toISOString();

  // Extract hashtags from caption if not provided
  const extractedHashtags = hashtags || (caption.match(/#[a-zA-Z0-9_]+/g)?.map((t) => t.toLowerCase()) || []);

  const newPost: Post = {
    id: postId,
    authorId,
    authorName,
    authorPhotoURL: authorPhotoURL || '',
    caption,
    mediaUrls: mediaUrls || [],
    mediaType: mediaType || 'text',
    hashtags: extractedHashtags,
    likesCount: 0,
    likedBy: [],
    commentsCount: 0,
    savedBy: [],
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'posts', postId), newPost);
    return postId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `posts/${postId}`);
    throw err;
  }
}

// Toggle like on post
export async function toggleLikePost(
  postId: string,
  userId: string,
  isCurrentlyLiked: boolean
): Promise<void> {
  const postRef = doc(db, 'posts', postId);
  try {
    await updateDoc(postRef, {
      likedBy: isCurrentlyLiked ? arrayRemove(userId) : arrayUnion(userId),
      likesCount: increment(isCurrentlyLiked ? -1 : 1),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

// Toggle bookmark/save post
export async function toggleSavePost(
  postId: string,
  userId: string,
  isCurrentlySaved: boolean
): Promise<void> {
  const postRef = doc(db, 'posts', postId);
  try {
    await updateDoc(postRef, {
      savedBy: isCurrentlySaved ? arrayRemove(userId) : arrayUnion(userId),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

// Delete post
export async function deletePost(postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'posts', postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
  }
}

// Subscribe to comments on a post
export function subscribeToPostComments(
  postId: string,
  onUpdate: (comments: Comment[]) => void
) {
  const commentsRef = collection(db, 'posts', postId, 'comments');
  const q = query(commentsRef, orderBy('createdAt', 'asc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const comments: Comment[] = [];
      snapshot.forEach((docSnap) => {
        comments.push({ ...(docSnap.data() as Comment), id: docSnap.id });
      });
      onUpdate(comments);
    },
    (err) => {
      console.error('Error fetching comments:', err);
      try {
        handleFirestoreError(err, OperationType.LIST, `posts/${postId}/comments`);
      } catch (handled) {
        console.warn('Comments subscription diagnostic:', handled);
      }
    }
  );
}

// Add comment to a post
export async function addComment(params: {
  postId: string;
  authorId: string;
  authorName: string;
  authorPhotoURL?: string;
  content: string;
  parentId?: string;
}): Promise<string> {
  const { postId, authorId, authorName, authorPhotoURL, content, parentId } = params;
  const commentId = doc(collection(db, 'posts', postId, 'comments')).id;
  const now = new Date().toISOString();

  const newComment: Comment = {
    id: commentId,
    postId,
    authorId,
    authorName,
    authorPhotoURL: authorPhotoURL || '',
    content,
    parentId: parentId || '',
    likesCount: 0,
    createdAt: now,
  };

  try {
    await setDoc(doc(db, 'posts', postId, 'comments', commentId), newComment);
    // Increment post comment count
    await updateDoc(doc(db, 'posts', postId), {
      commentsCount: increment(1),
      updatedAt: now,
    });
    return commentId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `posts/${postId}/comments/${commentId}`);
    throw err;
  }
}
