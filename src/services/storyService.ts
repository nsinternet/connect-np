import {
  collection,
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  updateDoc,
  query,
  orderBy,
  onSnapshot,
  arrayUnion,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { Story } from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';

// Subscribe to active stories
export function subscribeToStories(
  onUpdate: (stories: Story[]) => void,
  onError?: (err: Error) => void
) {
  const storiesRef = collection(db, 'stories');
  const q = query(storiesRef, orderBy('createdAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const now = new Date().toISOString();
      const stories: Story[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Story;
        // Client-side 24h expiration filter
        if (data.expiresAt > now) {
          stories.push({ ...data, id: docSnap.id });
        }
      });
      onUpdate(stories);
    },
    (err) => {
      console.error('Error fetching stories:', err);
      if (onError) onError(err);
      try {
        handleFirestoreError(err, OperationType.LIST, 'stories');
      } catch (handled) {
        console.warn('Stories subscription diagnostic:', handled);
      }
    }
  );
}

// Subscribe to a single story in real time (for live reactions & viewer count in StoryViewer)
export function subscribeToStory(
  storyId: string,
  onUpdate: (story: Story | null) => void
) {
  const storyRef = doc(db, 'stories', storyId);
  return onSnapshot(
    storyRef,
    (docSnap) => {
      if (!docSnap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate({ ...(docSnap.data() as Story), id: docSnap.id });
    },
    (err) => {
      console.warn('Error subscribing to story:', storyId, err);
    }
  );
}

// Create a new story
export async function createStory(params: {
  authorId: string;
  authorName: string;
  authorPhotoURL?: string;
  type: 'image' | 'video' | 'text';
  mediaUrl?: string;
  textContent?: string;
  backgroundColor?: string;
  caption?: string;
}): Promise<string> {
  const { authorId, authorName, authorPhotoURL, type, mediaUrl, textContent, backgroundColor, caption } = params;
  const storyId = doc(collection(db, 'stories')).id;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

  const newStory: Story = {
    id: storyId,
    authorId,
    authorName,
    authorPhotoURL: authorPhotoURL || '',
    type,
    mediaUrl: mediaUrl || '',
    textContent: textContent || '',
    backgroundColor: backgroundColor || '#3b82f6',
    caption: caption || '',
    viewers: [authorId],
    reactions: {},
    expiresAt,
    createdAt: now.toISOString(),
  };

  try {
    await setDoc(doc(db, 'stories', storyId), newStory);
    return storyId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `stories/${storyId}`);
    throw err;
  }
}

// Mark story as viewed by current user
export async function markStoryViewed(storyId: string, userId: string): Promise<void> {
  const storyRef = doc(db, 'stories', storyId);
  try {
    await updateDoc(storyRef, {
      viewers: arrayUnion(userId),
    });
  } catch (err) {
    // Non-blocking view tracking
  }
}

// Toggle quick emoji reaction on a story and notify author
export async function reactToStory(
  storyId: string,
  userId: string,
  emoji: string,
  meta?: {
    reactorName?: string;
    reactorPhotoURL?: string;
    storyAuthorId?: string;
  }
): Promise<{ added: boolean; reactions: { [emoji: string]: string[] } }> {
  const storyRef = doc(db, 'stories', storyId);
  try {
    const snap = await getDoc(storyRef);
    if (!snap.exists()) {
      return { added: false, reactions: {} };
    }

    const storyData = snap.data() as Story;
    const reactions: { [emoji: string]: string[] } = { ...(storyData.reactions || {}) };
    const currentList = reactions[emoji] || [];
    let added = false;

    if (currentList.includes(userId)) {
      const updatedList = currentList.filter((id) => id !== userId);
      if (updatedList.length === 0) {
        delete reactions[emoji];
      } else {
        reactions[emoji] = updatedList;
      }
    } else {
      reactions[emoji] = [...currentList, userId];
      added = true;
    }

    await updateDoc(storyRef, { reactions });

    // Notify story author when someone else adds a reaction
    const authorId = meta?.storyAuthorId || storyData.authorId;
    if (added && authorId && authorId !== userId) {
      try {
        const notifRef = doc(collection(db, 'notifications'));
        await setDoc(notifRef, {
          id: notifRef.id,
          userId: authorId,
          senderId: userId,
          senderName: meta?.reactorName || 'Someone',
          senderPhotoURL: meta?.reactorPhotoURL || '',
          type: 'story_reaction',
          title: 'Story Reaction',
          body: `${meta?.reactorName || 'Someone'} reacted ${emoji} to your story`,
          link: `/stories/${storyId}`,
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      } catch (notifErr) {
        // Non-blocking notification
      }
    }

    return { added, reactions };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `stories/${storyId}`);
    return { added: false, reactions: {} };
  }
}

// Delete story
export async function deleteStory(storyId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stories', storyId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `stories/${storyId}`);
  }
}
