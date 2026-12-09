import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import {
  CreatorTransaction,
  PaymentGateway,
  PayoutRequest,
  UserProfile,
} from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';

export interface CreatorGiftOption {
  id: string;
  label: string;
  labelNp: string;
  amountNPR: number;
  tagline: string;
}

export const CREATOR_GIFT_OPTIONS: CreatorGiftOption[] = [
  { id: 'chiya', label: 'Masala Chiya', labelNp: 'चिया', amountNPR: 50, tagline: 'Quick appreciation' },
  { id: 'momo', label: 'Momo Plate', labelNp: 'मःमः', amountNPR: 150, tagline: 'Fan favorite tip' },
  { id: 'topi', label: 'Dhaka Topi', labelNp: 'ढाका टोपी', amountNPR: 350, tagline: 'Cultural honor' },
  { id: 'everest', label: 'Everest Star', labelNp: 'सगरमाथा स्टार', amountNPR: 500, tagline: 'Highlight supporter' },
  { id: 'khukuri', label: 'Golden Crest', labelNp: 'स्वर्ण सम्मान', amountNPR: 1000, tagline: 'Super creator backer' },
  { id: 'crown', label: 'Himalayan Patron', labelNp: 'हिमालय संरक्षक', amountNPR: 2500, tagline: 'Top patron gift' },
];

export interface BoostPackage {
  id: string;
  label: string;
  amountNPR: number;
  durationDays: number;
  estimatedReach: string;
}

export const POST_BOOST_PACKAGES: BoostPackage[] = [
  { id: 'boost_1d', label: '24-Hour Spotlight', amountNPR: 99, durationDays: 1, estimatedReach: '1,200 – 2,500 people' },
  { id: 'boost_3d', label: '3-Day Growth Boost', amountNPR: 299, durationDays: 3, estimatedReach: '4,500 – 9,000 people' },
  { id: 'boost_7d', label: '7-Day Nationwide Feature', amountNPR: 799, durationDays: 7, estimatedReach: '15,000 – 30,000 people' },
];

export interface CreatorLedgerSnapshot {
  received: CreatorTransaction[];
  sent: CreatorTransaction[];
  all: CreatorTransaction[];
  totalEarnedNPR: number;
  adEarnedNPR: number;
  tipEarnedNPR: number;
  totalSentNPR: number;
}

function safePhoto(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  return url.length <= 4200 ? url : '';
}

function generateNepalTxnId(gateway: PaymentGateway): string {
  const prefix = gateway === 'esewa' ? 'ESW' : gateway === 'khalti' ? 'KHL' : 'MBK';
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export function subscribeToCreatorTransactions(
  userId: string,
  callback: (snapshot: CreatorLedgerSnapshot) => void
): () => void {
  const colRef = collection(db, 'creator_transactions');
  const receivedMap = new Map<string, CreatorTransaction>();
  const sentMap = new Map<string, CreatorTransaction>();

  const emit = () => {
    const received = Array.from(receivedMap.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const sent = Array.from(sentMap.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const merged = new Map<string, CreatorTransaction>();
    received.forEach((t) => merged.set(t.id, t));
    sent.forEach((t) => merged.set(t.id, t));
    const all = Array.from(merged.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const tipEarnedNPR = received
      .filter((t) => t.type === 'tip' || t.type === 'creator_bonus')
      .reduce((sum, t) => sum + (Number(t.amountNPR) || 0), 0);

    const adEarnedNPR = received
      .filter((t) => t.type === 'ad_reward')
      .reduce((sum, t) => sum + (Number(t.amountNPR) || 0), 0);

    const totalEarnedNPR = tipEarnedNPR + adEarnedNPR;

    const totalSentNPR = sent
      .filter((t) => t.type === 'tip' || t.type === 'post_boost' || t.type === 'ad_campaign')
      .reduce((sum, t) => sum + (Number(t.amountNPR) || 0), 0);

    callback({
      received,
      sent,
      all,
      totalEarnedNPR,
      adEarnedNPR,
      tipEarnedNPR,
      totalSentNPR,
    });
  };

  const unsubReceived = onSnapshot(
    query(colRef, where('toUserId', '==', userId)),
    (snap) => {
      receivedMap.clear();
      snap.forEach((d) => {
        const data = d.data() as CreatorTransaction;
        receivedMap.set(d.id, { ...data, id: d.id });
      });
      emit();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'creator_transactions');
      } catch (handled) {
        console.warn('Creator received transactions diagnostic:', handled);
      }
    }
  );

  const unsubSent = onSnapshot(
    query(colRef, where('fromUserId', '==', userId)),
    (snap) => {
      sentMap.clear();
      snap.forEach((d) => {
        const data = d.data() as CreatorTransaction;
        sentMap.set(d.id, { ...data, id: d.id });
      });
      emit();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'creator_transactions');
      } catch (handled) {
        console.warn('Creator sent transactions diagnostic:', handled);
      }
    }
  );

  return () => {
    unsubReceived();
    unsubSent();
  };
}

export async function sendCreatorTip(params: {
  fromUser: UserProfile;
  toUserId: string;
  toUserName: string;
  postId?: string;
  gift: CreatorGiftOption;
  paymentGateway: PaymentGateway;
  message?: string;
}): Promise<CreatorTransaction> {
  const txnRef = doc(collection(db, 'creator_transactions'));
  const now = new Date().toISOString();

  const payload: CreatorTransaction = {
    id: txnRef.id,
    type: 'tip',
    fromUserId: params.fromUser.uid,
    fromUserName: (params.fromUser.fullName || params.fromUser.username || 'Supporter').slice(0, 100),
    fromUserPhoto: safePhoto(params.fromUser.photoURL),
    toUserId: params.toUserId,
    toUserName: (params.toUserName || 'Creator').slice(0, 100),
    ...(params.postId ? { postId: params.postId } : {}),
    giftId: params.gift.id,
    giftLabel: params.gift.label,
    amountNPR: params.gift.amountNPR,
    currency: 'NPR',
    paymentGateway: params.paymentGateway,
    transactionId: generateNepalTxnId(params.paymentGateway),
    message: (params.message || '').trim().slice(0, 300),
    status: 'completed',
    createdAt: now,
  };

  try {
    await setDoc(txnRef, payload);

    // Notify creator (non-fatal)
    if (params.toUserId !== params.fromUser.uid) {
      try {
        const notifRef = doc(collection(db, 'notifications'));
        await setDoc(notifRef, {
          id: notifRef.id,
          userId: params.toUserId,
          senderId: params.fromUser.uid,
          senderName: payload.fromUserName,
          senderPhotoURL: payload.fromUserPhoto || '',
          type: 'like',
          title: `You received रू ${params.gift.amountNPR}!`,
          body: `${payload.fromUserName} sent you ${params.gift.label}${
            payload.message ? `: "${payload.message}"` : '.'
          }`,
          link: '/monetization',
          isRead: false,
          createdAt: now,
        });
      } catch (e) {
        console.warn('Tip notification skipped:', e);
      }
    }

    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `creator_transactions/${txnRef.id}`);
    throw err;
  }
}

export async function boostPostWithNPR(params: {
  user: UserProfile;
  postId: string;
  pkg: BoostPackage;
  paymentGateway: PaymentGateway;
}): Promise<CreatorTransaction> {
  const txnRef = doc(collection(db, 'creator_transactions'));
  const now = new Date();
  const boostedUntil = new Date(
    now.getTime() + params.pkg.durationDays * 24 * 60 * 60 * 1000
  ).toISOString();

  const payload: CreatorTransaction = {
    id: txnRef.id,
    type: 'post_boost',
    fromUserId: params.user.uid,
    fromUserName: (params.user.fullName || params.user.username || 'Creator').slice(0, 100),
    fromUserPhoto: safePhoto(params.user.photoURL),
    toUserId: params.user.uid,
    toUserName: 'CONNECT NEPAL Boost',
    postId: params.postId,
    giftId: params.pkg.id,
    giftLabel: params.pkg.label,
    amountNPR: params.pkg.amountNPR,
    currency: 'NPR',
    paymentGateway: params.paymentGateway,
    transactionId: generateNepalTxnId(params.paymentGateway),
    status: 'completed',
    createdAt: now.toISOString(),
  };

  try {
    await setDoc(txnRef, payload);
    await updateDoc(doc(db, 'posts', params.postId), {
      isBoosted: true,
      boostBudgetNPR: params.pkg.amountNPR,
      boostedUntil,
      updatedAt: now.toISOString(),
    });
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${params.postId}`);
    throw err;
  }
}

export function subscribeToPayoutRequests(
  userId: string,
  callback: (requests: PayoutRequest[]) => void
): () => void {
  const q = query(collection(db, 'payout_requests'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const items: PayoutRequest[] = [];
      snap.forEach((d) => {
        const data = d.data() as PayoutRequest;
        items.push({ ...data, id: d.id });
      });
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      callback(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'payout_requests');
      } catch (handled) {
        console.warn('Payout requests diagnostic:', handled);
      }
    }
  );
}

export async function createPayoutRequest(params: {
  user: UserProfile;
  amountNPR: number;
  paymentGateway: PaymentGateway;
  accountNumber: string;
  accountName: string;
}): Promise<string> {
  const payoutRef = doc(collection(db, 'payout_requests'));
  const now = new Date().toISOString();

  const payload: PayoutRequest = {
    id: payoutRef.id,
    userId: params.user.uid,
    userName: (params.user.fullName || params.user.username || 'Creator').slice(0, 100),
    amountNPR: Math.round(params.amountNPR),
    currency: 'NPR',
    paymentGateway: params.paymentGateway,
    accountNumber: params.accountNumber.trim().slice(0, 80),
    accountName: params.accountName.trim().slice(0, 100),
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(payoutRef, payload);
    return payoutRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `payout_requests/${payoutRef.id}`);
    throw err;
  }
}

export async function cancelPayoutRequest(payoutId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'payout_requests', payoutId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `payout_requests/${payoutId}`);
    throw err;
  }
}

export async function saveMonetizationSettings(
  userId: string,
  settings: {
    monetizationEnabled: boolean;
    adsEnabled?: boolean;
    monetizationTier: 'starter' | 'rising' | 'partner';
    payoutMethod?: PaymentGateway;
    payoutAccount?: string;
    payoutAccountName?: string;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', userId), {
      monetizationEnabled: settings.monetizationEnabled,
      ...(settings.adsEnabled !== undefined ? { adsEnabled: settings.adsEnabled } : {}),
      monetizationTier: settings.monetizationTier,
      ...(settings.payoutMethod ? { payoutMethod: settings.payoutMethod } : {}),
      ...(settings.payoutAccount !== undefined ? { payoutAccount: settings.payoutAccount.trim().slice(0, 80) } : {}),
      ...(settings.payoutAccountName !== undefined ? { payoutAccountName: settings.payoutAccountName.trim().slice(0, 100) } : {}),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    throw err;
  }
}
