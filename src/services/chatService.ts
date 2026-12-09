import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  arrayUnion,
  arrayRemove,
  runTransaction,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { Chat, Message, UserProfile } from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';

// Subscribe to user's active chats in real time
export function subscribeToUserChats(
  userId: string,
  onUpdate: (chats: Chat[]) => void,
  onError?: (err: Error) => void
) {
  const chatsRef = collection(db, 'chats');
  const q = query(chatsRef, where('participantIds', 'array-contains', userId));

  return onSnapshot(
    q,
    async (snapshot) => {
      const chats: Chat[] = [];
      const userCache = new Map<string, UserProfile>();

      for (const docSnap of snapshot.docs) {
        const chatData = docSnap.data() as Chat;
        chatData.id = docSnap.id;

        // Populate participant profiles
        const participantProfiles: UserProfile[] = [];
        for (const pId of chatData.participantIds) {
          if (userCache.has(pId)) {
            participantProfiles.push(userCache.get(pId)!);
          } else {
            try {
              const uSnap = await getDoc(doc(db, 'users', pId));
              if (uSnap.exists()) {
                const uData = uSnap.data() as UserProfile;
                userCache.set(pId, uData);
                participantProfiles.push(uData);
              }
            } catch (e) {
              // Ignore single user fetch error
            }
          }
        }
        chatData.participants = participantProfiles;
        chats.push(chatData);
      }

      // Sort chats by lastMessageTimestamp descending
      chats.sort((a, b) => {
        const timeA = a.lastMessageTimestamp || a.updatedAt || a.createdAt;
        const timeB = b.lastMessageTimestamp || b.updatedAt || b.createdAt;
        return new Date(timeB).getTime() - new Date(timeA).getTime();
      });

      onUpdate(chats);
    },
    (err) => {
      console.error('Error fetching chats:', err);
      if (onError) onError(err);
      try {
        handleFirestoreError(err, OperationType.LIST, 'chats');
      } catch (handled) {
        console.warn('Chats subscription diagnostic:', handled);
      }
    }
  );
}

// Subscribe to messages within a conversation in real time
export function subscribeToMessages(
  chatId: string,
  onUpdate: (messages: Message[]) => void,
  onError?: (err: Error) => void
) {
  const messagesRef = collection(db, 'chats', chatId, 'messages');
  const q = query(messagesRef, orderBy('createdAt', 'asc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const messages: Message[] = [];
      snapshot.forEach((docSnap) => {
        messages.push({
          ...(docSnap.data() as Message),
          id: docSnap.id,
        });
      });
      onUpdate(messages);
    },
    (err) => {
      console.error('Error fetching messages for chat:', chatId, err);
      if (onError) onError(err);
      try {
        handleFirestoreError(err, OperationType.LIST, `chats/${chatId}/messages`);
      } catch (handled) {
        console.warn('Messages subscription diagnostic:', handled);
      }
    }
  );
}

// Find existing 1-on-1 direct chat or create a new one
export async function getOrCreateDirectChat(
  currentUserId: string,
  targetUserId: string
): Promise<string> {
  const chatsRef = collection(db, 'chats');
  const q = query(
    chatsRef,
    where('type', '==', 'direct'),
    where('participantIds', 'array-contains', currentUserId)
  );

  try {
    const snap = await getDocs(q);
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as Chat;
      if (data.participantIds.includes(targetUserId)) {
        return docSnap.id;
      }
    }

    // Create new direct chat
    const newChatId = doc(collection(db, 'chats')).id;
    const now = new Date().toISOString();
    const newChat: Chat = {
      id: newChatId,
      type: 'direct',
      participantIds: [currentUserId, targetUserId],
      createdBy: currentUserId,
      archivedFor: [],
      mutedFor: [],
      createdAt: now,
      updatedAt: now,
    };

    await setDoc(doc(db, 'chats', newChatId), newChat);
    return newChatId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'chats');
    throw err;
  }
}

// Create a group chat with multiple members and notify invited participants
export async function createGroupChat(
  createdBy: string,
  name: string,
  participantIds: string[],
  description?: string,
  photoURL?: string,
  creatorName?: string,
  creatorPhotoURL?: string
): Promise<string> {
  const newChatId = doc(collection(db, 'chats')).id;
  const now = new Date().toISOString();
  const cleanName = name.trim().slice(0, 100);
  const cleanDescription = (description || '').trim().slice(0, 500);
  const allParticipants = Array.from(new Set([createdBy, ...participantIds])).slice(0, 100);
  const invitedMembers = allParticipants.filter((uid) => uid !== createdBy);

  const newGroup: Chat = {
    id: newChatId,
    type: 'group',
    name: cleanName,
    description: cleanDescription,
    photoURL: photoURL || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(cleanName)}`,
    participantIds: allParticipants,
    createdBy,
    adminIds: [createdBy],
    archivedFor: [],
    mutedFor: [],
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'chats', newChatId), newGroup);

    const actorLabel = creatorName?.trim() || 'Admin';
    const systemText =
      invitedMembers.length > 0
        ? `${actorLabel} created "${cleanName}" with ${allParticipants.length} members`
        : `${actorLabel} created "${cleanName}"`;

    // Add initial system message
    await sendMessage({
      chatId: newChatId,
      senderId: createdBy,
      senderName: actorLabel,
      senderPhotoURL: creatorPhotoURL || '',
      content: systemText,
      type: 'system',
    });

    // Notify invited members about the new group chat
    if (invitedMembers.length > 0) {
      try {
        await Promise.all(
          invitedMembers.map(async (memberUid) => {
            const notifRef = doc(collection(db, 'notifications'));
            await setDoc(notifRef, {
              id: notifRef.id,
              userId: memberUid,
              senderId: createdBy,
              senderName: actorLabel,
              senderPhotoURL: creatorPhotoURL || '',
              type: 'message',
              title: `Added to ${cleanName}`,
              body: `${actorLabel} added you to the group chat`,
              link: `/chat/${newChatId}`,
              isRead: false,
              createdAt: now,
            });
          })
        );
      } catch (notifErr) {
        console.warn('Group invite notification skipped:', notifErr);
      }
    }

    return newChatId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chats/${newChatId}`);
    throw err;
  }
}

// Send a message
export async function sendMessage(params: {
  chatId: string;
  senderId: string;
  senderName: string;
  senderPhotoURL?: string;
  content: string;
  type: 'text' | 'image' | 'video' | 'audio' | 'file' | 'system';
  mediaUrl?: string;
  fileName?: string;
  fileSize?: number;
  duration?: number;
  replyTo?: Message['replyTo'];
}): Promise<string> {
  const { chatId, senderId, senderName, senderPhotoURL, content, type, mediaUrl, fileName, fileSize, duration, replyTo } = params;
  const messageId = doc(collection(db, 'chats', chatId, 'messages')).id;
  const now = new Date().toISOString();

  const newMessage: Message = {
    id: messageId,
    chatId,
    senderId,
    senderName,
    senderPhotoURL: senderPhotoURL || '',
    content: content || '',
    type,
    mediaUrl: mediaUrl || '',
    fileName: fileName || '',
    fileSize: fileSize || 0,
    duration: duration || 0,
    replyTo: replyTo || null,
    reactions: {},
    readBy: [senderId],
    deliveredTo: [senderId],
    isRead: false,
    isEdited: false,
    isDeleted: false,
    isPinned: false,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'chats', chatId, 'messages', messageId), newMessage);

    // Update parent chat's lastMessage metadata
    const previewText =
      type === 'text'
        ? content
        : type === 'audio'
        ? `🎤 Voice message${duration ? ` (${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, '0')})` : ''}`
        : type === 'image'
        ? '📷 Photo'
        : type === 'video'
        ? '🎬 Video'
        : type === 'file'
        ? `📎 ${fileName || 'Document'}`
        : content;

    const chatRef = doc(db, 'chats', chatId);
    await updateDoc(chatRef, {
      lastMessage: {
        text: previewText,
        senderId,
        senderName,
        timestamp: now,
        type,
        isRead: false,
        readBy: [senderId],
      },
      lastMessageTimestamp: now,
      updatedAt: now,
    });

    // Trigger real-time push notifications for other non-muted participants
    if (type !== 'system') {
      try {
        const chatSnap = await getDoc(chatRef);
        if (chatSnap.exists()) {
          const chatData = chatSnap.data() as Chat;
          const mutedSet = new Set(chatData.mutedFor || []);
          const recipients = (chatData.participantIds || []).filter(
            (uid) => uid !== senderId && !mutedSet.has(uid)
          );

          const notifTitle =
            chatData.type === 'group' && chatData.name
              ? `${senderName} in ${chatData.name}`
              : senderName;
          const notifBody =
            previewText.length > 140 ? `${previewText.slice(0, 137)}...` : previewText;

          await Promise.all(
            recipients.map(async (recipientId) => {
              const notifRef = doc(collection(db, 'notifications'));
              await setDoc(notifRef, {
                id: notifRef.id,
                userId: recipientId,
                senderId,
                senderName,
                senderPhotoURL: senderPhotoURL || '',
                type: 'message',
                title: notifTitle,
                body: notifBody,
                link: `/chat/${chatId}`,
                isRead: false,
                createdAt: now,
              });
            })
          );
        }
      } catch (notifErr) {
        // Non-blocking notification dispatch
        console.warn('Message notification dispatch skipped:', notifErr);
      }
    }

    return messageId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `chats/${chatId}/messages/${messageId}`);
    throw err;
  }
}

// Toggle message emoji reaction atomically in Firestore
export async function toggleMessageReaction(
  chatId: string,
  messageId: string,
  userId: string,
  emoji: string
): Promise<void> {
  const cleanEmoji = emoji.trim();
  if (!cleanEmoji || !chatId || !messageId || !userId) return;

  const msgRef = doc(db, 'chats', chatId, 'messages', messageId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(msgRef);
      if (!snap.exists()) return;

      const msg = snap.data() as Message;
      if (msg.isDeleted) return;

      const existingReactions = msg.reactions || {};
      const nextReactions: Record<string, string[]> = {};

      for (const [key, uids] of Object.entries(existingReactions)) {
        if (Array.isArray(uids) && uids.length > 0) {
          nextReactions[key] = [...uids];
        }
      }

      const currentList = nextReactions[cleanEmoji] || [];
      if (currentList.includes(userId)) {
        const updatedList = currentList.filter((id) => id !== userId);
        if (updatedList.length === 0) {
          delete nextReactions[cleanEmoji];
        } else {
          nextReactions[cleanEmoji] = updatedList;
        }
      } else {
        // Guard against unbounded distinct emoji keys on a single message
        if (!nextReactions[cleanEmoji] && Object.keys(nextReactions).length >= 30) {
          return;
        }
        nextReactions[cleanEmoji] = [...currentList, userId];
      }

      tx.update(msgRef, { reactions: nextReactions });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chats/${chatId}/messages/${messageId}`);
    throw err;
  }
}

// Edit a message
export async function editMessage(
  chatId: string,
  messageId: string,
  newContent: string
): Promise<void> {
  const msgRef = doc(db, 'chats', chatId, 'messages', messageId);
  try {
    await updateDoc(msgRef, {
      content: newContent,
      isEdited: true,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chats/${chatId}/messages/${messageId}`);
  }
}

// Delete message (soft delete)
export async function deleteMessage(chatId: string, messageId: string): Promise<void> {
  const msgRef = doc(db, 'chats', chatId, 'messages', messageId);
  try {
    await updateDoc(msgRef, {
      content: 'This message was deleted',
      isDeleted: true,
      type: 'text',
      mediaUrl: '',
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chats/${chatId}/messages/${messageId}`);
  }
}

// Pin / Unpin message
export async function togglePinMessage(chatId: string, messageId: string, isPinned: boolean): Promise<void> {
  const msgRef = doc(db, 'chats', chatId, 'messages', messageId);
  const chatRef = doc(db, 'chats', chatId);
  try {
    await updateDoc(msgRef, { isPinned: !isPinned });
    await updateDoc(chatRef, {
      pinnedMessageId: !isPinned ? messageId : '',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chats/${chatId}/messages/${messageId}`);
  }
}

// Mark specific incoming messages as seen in Firestore using batched writes (updates isRead, readAt, readBy)
export async function markMessagesAsRead(
  chatId: string,
  messageIds: string[],
  userId: string
): Promise<void> {
  if (!chatId || !userId || messageIds.length === 0) return;

  const uniqueIds = Array.from(new Set(messageIds));
  const now = new Date().toISOString();

  try {
    // Firestore batch limit is 500 operations; chunk safely at 400
    for (let i = 0; i < uniqueIds.length; i += 400) {
      const chunk = uniqueIds.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach((msgId) => {
        const msgRef = doc(db, 'chats', chatId, 'messages', msgId);
        batch.update(msgRef, {
          isRead: true,
          readAt: now,
          readBy: arrayUnion(userId),
          deliveredTo: arrayUnion(userId),
        });
      });
      await batch.commit();
    }

    // Sync parent chat's lastMessage seen status so the conversation list reflects double-check marks
    const chatRef = doc(db, 'chats', chatId);
    const chatSnap = await getDoc(chatRef);
    if (chatSnap.exists()) {
      const chatData = chatSnap.data() as Chat;
      const lastMsg = chatData.lastMessage;
      if (
        lastMsg &&
        lastMsg.senderId !== userId &&
        (!lastMsg.isRead || !lastMsg.readBy?.includes(userId))
      ) {
        const nextReadBy = Array.from(
          new Set([...(lastMsg.readBy || [lastMsg.senderId]), userId])
        );
        await updateDoc(chatRef, {
          lastMessage: {
            ...lastMsg,
            isRead: true,
            readBy: nextReadBy,
          },
        });
      }
    }
  } catch (err) {
    console.warn('Could not update seen status:', err);
  }
}

// Mark all unread incoming messages in chat as seen (updates isRead, readAt, readBy)
export async function markChatAsRead(chatId: string, userId: string): Promise<void> {
  if (!chatId || !userId) return;
  try {
    const q = query(
      collection(db, 'chats', chatId, 'messages'),
      orderBy('createdAt', 'asc')
    );
    const snap = await getDocs(q);
    const unreadIds = snap.docs
      .filter((docSnap) => {
        const data = docSnap.data() as Message;
        return (
          data.senderId !== userId &&
          data.type !== 'system' &&
          (!data.isRead || !data.readBy?.includes(userId))
        );
      })
      .map((docSnap) => docSnap.id);

    if (unreadIds.length === 0) return;
    await markMessagesAsRead(chatId, unreadIds, userId);
  } catch (err) {
    console.warn('Could not mark chat as read:', err);
  }
}

// Toggle mute chat
export async function toggleMuteChat(chatId: string, userId: string, isMuted: boolean): Promise<void> {
  const chatRef = doc(db, 'chats', chatId);
  try {
    await updateDoc(chatRef, {
      mutedFor: isMuted ? arrayRemove(userId) : arrayUnion(userId),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chats/${chatId}`);
  }
}

// Toggle archive chat
export async function toggleArchiveChat(chatId: string, userId: string, isArchived: boolean): Promise<void> {
  const chatRef = doc(db, 'chats', chatId);
  try {
    await updateDoc(chatRef, {
      archivedFor: isArchived ? arrayRemove(userId) : arrayUnion(userId),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chats/${chatId}`);
  }
}

// Manage group participants (single add/remove)
export async function updateGroupParticipants(
  chatId: string,
  action: 'add' | 'remove',
  targetUserId: string
): Promise<void> {
  const chatRef = doc(db, 'chats', chatId);
  try {
    await updateDoc(chatRef, {
      participantIds: action === 'add' ? arrayUnion(targetUserId) : arrayRemove(targetUserId),
      ...(action === 'remove' ? { adminIds: arrayRemove(targetUserId) } : {}),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chats/${chatId}`);
  }
}

// Add multiple members to an existing group chat with system message & notifications
export async function addGroupMembers(params: {
  chatId: string;
  groupName: string;
  actorId: string;
  actorName: string;
  actorPhotoURL?: string;
  membersToAdd: UserProfile[];
}): Promise<void> {
  const { chatId, groupName, actorId, actorName, actorPhotoURL, membersToAdd } = params;
  if (membersToAdd.length === 0) return;

  const chatRef = doc(db, 'chats', chatId);
  const now = new Date().toISOString();
  const memberIds = membersToAdd.map((m) => m.uid);

  try {
    await updateDoc(chatRef, {
      participantIds: arrayUnion(...memberIds),
      updatedAt: now,
    });

    const addedNames = membersToAdd
      .map((m) => m.fullName || m.username)
      .slice(0, 4)
      .join(', ');
    const suffix = membersToAdd.length > 4 ? ` and ${membersToAdd.length - 4} more` : '';

    await sendMessage({
      chatId,
      senderId: actorId,
      senderName: actorName,
      senderPhotoURL: actorPhotoURL || '',
      content: `${actorName} added ${addedNames}${suffix}`,
      type: 'system',
    });

    // Notify newly added members
    try {
      await Promise.all(
        memberIds.map(async (memberUid) => {
          const notifRef = doc(collection(db, 'notifications'));
          await setDoc(notifRef, {
            id: notifRef.id,
            userId: memberUid,
            senderId: actorId,
            senderName: actorName,
            senderPhotoURL: actorPhotoURL || '',
            type: 'message',
            title: `Added to ${groupName}`,
            body: `${actorName} added you to the group chat`,
            link: `/chat/${chatId}`,
            isRead: false,
            createdAt: now,
          });
        })
      );
    } catch {
      // Non-blocking notification
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chats/${chatId}`);
    throw err;
  }
}

// Remove a member from a group chat with a system message
export async function removeGroupMember(params: {
  chatId: string;
  actorId: string;
  actorName: string;
  targetUserId: string;
  targetUserName: string;
}): Promise<void> {
  const { chatId, actorId, actorName, targetUserId, targetUserName } = params;
  const chatRef = doc(db, 'chats', chatId);
  const now = new Date().toISOString();

  try {
    await updateDoc(chatRef, {
      participantIds: arrayRemove(targetUserId),
      adminIds: arrayRemove(targetUserId),
      updatedAt: now,
    });

    await sendMessage({
      chatId,
      senderId: actorId,
      senderName: actorName,
      content: `${actorName} removed ${targetUserName}`,
      type: 'system',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chats/${chatId}`);
    throw err;
  }
}

// Leave a group chat (posts system message before removing self from participantIds)
export async function leaveGroupChat(
  chatId: string,
  userId: string,
  userName: string
): Promise<void> {
  const chatRef = doc(db, 'chats', chatId);
  try {
    await sendMessage({
      chatId,
      senderId: userId,
      senderName: userName,
      content: `${userName} left the group`,
      type: 'system',
    });

    await updateDoc(chatRef, {
      participantIds: arrayRemove(userId),
      adminIds: arrayRemove(userId),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chats/${chatId}`);
    throw err;
  }
}

// Update group name, description, or avatar photo
export async function updateGroupDetails(params: {
  chatId: string;
  actorId: string;
  actorName: string;
  name?: string;
  description?: string;
  photoURL?: string;
}): Promise<void> {
  const { chatId, actorId, actorName, name, description, photoURL } = params;
  const chatRef = doc(db, 'chats', chatId);
  const updatePayload: Record<string, any> = {
    updatedAt: new Date().toISOString(),
  };

  if (typeof name === 'string' && name.trim()) {
    updatePayload.name = name.trim().slice(0, 100);
  }
  if (typeof description === 'string') {
    updatePayload.description = description.trim().slice(0, 500);
  }
  if (typeof photoURL === 'string' && photoURL.trim()) {
    updatePayload.photoURL = photoURL.trim().slice(0, 5000);
  }

  try {
    await updateDoc(chatRef, updatePayload);
    await sendMessage({
      chatId,
      senderId: actorId,
      senderName: actorName,
      content: updatePayload.name
        ? `${actorName} updated group info (${updatePayload.name})`
        : `${actorName} updated the group info`,
      type: 'system',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chats/${chatId}`);
    throw err;
  }
}

// Promote/demote group admin
export async function toggleGroupAdmin(
  chatId: string,
  targetUserId: string,
  isAdmin: boolean
): Promise<void> {
  const chatRef = doc(db, 'chats', chatId);
  try {
    await updateDoc(chatRef, {
      adminIds: isAdmin ? arrayRemove(targetUserId) : arrayUnion(targetUserId),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chats/${chatId}`);
  }
}
