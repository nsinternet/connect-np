import {
  collection,
  doc,
  setDoc,
  updateDoc,
  query,
  where,
  onSnapshot,
  arrayUnion,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { CallSession } from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';

export const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
  ],
  iceCandidatePoolSize: 10,
};

const MAX_RINGING_AGE_MS = 2 * 60 * 1000; // Ignore stale abandoned ringing calls older than 2 minutes

// Listen for incoming ringing calls for the current user
export function subscribeToIncomingCalls(
  userId: string,
  onIncomingCall: (call: CallSession | null) => void
) {
  const callsRef = collection(db, 'calls');
  const q = query(
    callsRef,
    where('receiverId', '==', userId),
    where('status', '==', 'ringing')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onIncomingCall(null);
        return;
      }

      const now = Date.now();
      const ringingCalls: CallSession[] = [];
      snapshot.forEach((docSnap) => {
        const data = { ...(docSnap.data() as CallSession), id: docSnap.id };
        const createdMs = Date.parse(data.createdAt || '');
        if (!Number.isNaN(createdMs) && now - createdMs <= MAX_RINGING_AGE_MS) {
          ringingCalls.push(data);
        }
      });

      if (ringingCalls.length === 0) {
        onIncomingCall(null);
        return;
      }

      // Always deliver the most recent active ringing call
      ringingCalls.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onIncomingCall(ringingCalls[0]);
    },
    (err) => {
      console.warn('Error listening for incoming calls:', err);
    }
  );
}

// Subscribe to a specific call session document
export function subscribeToCallSession(
  callId: string,
  onUpdate: (call: CallSession | null) => void
) {
  const callRef = doc(db, 'calls', callId);
  return onSnapshot(
    callRef,
    (docSnap) => {
      if (!docSnap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate({ ...(docSnap.data() as CallSession), id: docSnap.id });
    },
    (err) => {
      console.warn('Call session subscription error:', err);
    }
  );
}

// Subscribe to user call history
export function subscribeToCallHistory(
  userId: string,
  onUpdate: (calls: CallSession[]) => void
) {
  const callsRef = collection(db, 'calls');
  const q = query(
    callsRef,
    where('participantIds', 'array-contains', userId)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const calls: CallSession[] = [];
      snapshot.forEach((docSnap) => {
        calls.push({ ...(docSnap.data() as CallSession), id: docSnap.id });
      });
      calls.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onUpdate(calls);
    },
    (err) => {
      console.warn('Call history subscription error:', err);
    }
  );
}

// Initiate an outgoing call session
export async function startCall(params: {
  callerId: string;
  callerName: string;
  callerPhotoURL?: string;
  receiverId: string;
  receiverName: string;
  receiverPhotoURL?: string;
  type: 'audio' | 'video';
  offer?: RTCSessionDescriptionInit;
}): Promise<string> {
  const { callerId, callerName, callerPhotoURL, receiverId, receiverName, receiverPhotoURL, type, offer } = params;
  const callId = doc(collection(db, 'calls')).id;
  const now = new Date().toISOString();

  const newCall: CallSession = {
    id: callId,
    callerId,
    callerName: callerName.slice(0, 100),
    callerPhotoURL: callerPhotoURL || '',
    receiverId,
    receiverName: receiverName.slice(0, 100),
    receiverPhotoURL: receiverPhotoURL || '',
    participantIds: [callerId, receiverId],
    type,
    status: 'ringing',
    offer: offer
      ? {
          type: offer.type,
          sdp: offer.sdp || '',
        }
      : null,
    iceCandidates: [],
    createdAt: now,
  };

  try {
    await setDoc(doc(db, 'calls', callId), newCall);

    // Create incoming call notification for receiver (non-fatal if notification fails)
    try {
      const notifRef = doc(collection(db, 'notifications'));
      await setDoc(notifRef, {
        id: notifRef.id,
        userId: receiverId,
        senderId: callerId,
        senderName: newCall.callerName,
        senderPhotoURL: callerPhotoURL || '',
        type: 'call',
        title: `Incoming ${type === 'video' ? 'Video' : 'Voice'} Call`,
        body: `${newCall.callerName} is calling you on CONNECT NEPAL`,
        link: `/call/${callId}`,
        isRead: false,
        createdAt: now,
      });
    } catch (notifErr) {
      console.warn('Call notification creation skipped:', notifErr);
    }

    return callId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `calls/${callId}`);
    throw err;
  }
}

// Update call offer SDP
export async function setCallOffer(
  callId: string,
  offer: RTCSessionDescriptionInit
): Promise<void> {
  const callRef = doc(db, 'calls', callId);
  try {
    await updateDoc(callRef, {
      offer: {
        type: offer.type,
        sdp: offer.sdp || '',
      },
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `calls/${callId}`);
  }
}

// Answer an incoming call
export async function answerCall(
  callId: string,
  answer: RTCSessionDescriptionInit
): Promise<void> {
  const callRef = doc(db, 'calls', callId);
  try {
    await updateDoc(callRef, {
      answer: {
        type: answer.type,
        sdp: answer.sdp || '',
      },
      status: 'accepted',
      startedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `calls/${callId}`);
  }
}

// Reject an incoming call
export async function rejectCall(callId: string): Promise<void> {
  const callRef = doc(db, 'calls', callId);
  try {
    await updateDoc(callRef, {
      status: 'rejected',
      endedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `calls/${callId}`);
  }
}

// End an ongoing call
export async function endCall(callId: string, durationSeconds?: number): Promise<void> {
  const callRef = doc(db, 'calls', callId);
  try {
    await updateDoc(callRef, {
      status: 'ended',
      endedAt: new Date().toISOString(),
      duration: durationSeconds || 0,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `calls/${callId}`);
  }
}

// Mark an unanswered call as missed and notify the receiver
export async function markCallMissed(params: {
  callId: string;
  callerId: string;
  callerName: string;
  callerPhotoURL?: string;
  receiverId: string;
  type: 'audio' | 'video';
}): Promise<void> {
  const { callId, callerId, callerName, callerPhotoURL, receiverId, type } = params;
  const callRef = doc(db, 'calls', callId);
  const now = new Date().toISOString();
  try {
    await updateDoc(callRef, {
      status: 'missed',
      endedAt: now,
      duration: 0,
    });

    try {
      const notifRef = doc(collection(db, 'notifications'));
      await setDoc(notifRef, {
        id: notifRef.id,
        userId: receiverId,
        senderId: callerId,
        senderName: callerName.slice(0, 100),
        senderPhotoURL: callerPhotoURL || '',
        type: 'missed_call',
        title: `Missed ${type === 'video' ? 'Video' : 'Voice'} Call`,
        body: `You missed a ${type === 'video' ? 'video' : 'voice'} call from ${callerName}`,
        link: `/call/${callId}`,
        isRead: false,
        createdAt: now,
      });
    } catch {
      // Non-fatal
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `calls/${callId}`);
  }
}

// Add tagged ICE candidate (coercing optional fields to null so Firestore arrayUnion never rejects undefined)
export async function addCallIceCandidate(
  callId: string,
  candidate: RTCIceCandidateInit,
  role: 'caller' | 'receiver'
): Promise<void> {
  if (!candidate.candidate) return;
  const callRef = doc(db, 'calls', callId);
  try {
    await updateDoc(callRef, {
      iceCandidates: arrayUnion({
        candidate: candidate.candidate,
        sdpMid: candidate.sdpMid ?? null,
        sdpMLineIndex: candidate.sdpMLineIndex ?? null,
        role,
      }),
    });
  } catch (err) {
    console.warn('ICE candidate write skipped:', err);
  }
}
