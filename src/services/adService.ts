import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  increment,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import {
  AdCampaign,
  CreatorTransaction,
  PaymentGateway,
  UserProfile,
} from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';
import adNepalTourismImg from '../assets/images/ad_nepal_tourism_1795147290250.jpg';
import adHimalayanCoffeeImg from '../assets/images/ad_himalayan_coffee_1795147290046.jpg';
import adNepalFintechImg from '../assets/images/ad_nepal_fintech_1795147290329.jpg';

export const DAILY_AD_REWARD_LIMIT = 6;

export const AD_CREATIVE_IMAGES: Record<AdCampaign['creativeTheme'], string> = {
  tourism: adNepalTourismImg,
  coffee: adHimalayanCoffeeImg,
  fintech: adNepalFintechImg,
  custom: adNepalFintechImg,
};

export function resolveAdImage(ad: Pick<AdCampaign, 'creativeTheme' | 'imageUrl'>): string {
  if (ad.imageUrl && ad.imageUrl.trim().length > 0) {
    return ad.imageUrl;
  }
  return AD_CREATIVE_IMAGES[ad.creativeTheme] || adNepalTourismImg;
}

export interface AdPackage {
  id: string;
  label: string;
  budgetNPR: number;
  estimatedImpressions: string;
  defaultRewardNPR: number;
}

export const AD_CAMPAIGN_PACKAGES: AdPackage[] = [
  {
    id: 'ad_starter',
    label: 'Local Reach Pack',
    budgetNPR: 250,
    estimatedImpressions: '3,000 – 5,000 views',
    defaultRewardNPR: 10,
  },
  {
    id: 'ad_growth',
    label: 'Valley Growth Pack',
    budgetNPR: 600,
    estimatedImpressions: '9,000 – 15,000 views',
    defaultRewardNPR: 15,
  },
  {
    id: 'ad_national',
    label: 'All-Nepal Prime Spotlight',
    budgetNPR: 1500,
    estimatedImpressions: '25,000 – 45,000 views',
    defaultRewardNPR: 25,
  },
];

// Built-in Nepal partner network ads so ads are live immediately across the app
export const PARTNER_AD_CAMPAIGNS: AdCampaign[] = [
  {
    id: 'partner-pokhara-escapes',
    ownerId: 'connect-nepal-network',
    advertiserName: 'Visit Pokhara & Annapurna Trails',
    headline: 'Weekend Sunrise Packages at Phewa Lake — Save 20%',
    description:
      'Discover curated boutique lakeside stays, boat tours, and guided Himalayan sunrise trips directly from Kathmandu & Pokhara.',
    ctaLabel: 'Explore Offer',
    targetUrl: '',
    placement: 'feed',
    creativeTheme: 'tourism',
    imageUrl: adNepalTourismImg,
    budgetNPR: 15000,
    rewardPerViewNPR: 15,
    impressionsCount: 4820,
    clicksCount: 392,
    status: 'active',
    paymentGateway: 'esewa',
    transactionId: 'NET-PKR-2083',
    isHousePartner: true,
    createdAt: '2026-04-15T06:00:00.000Z',
  },
  {
    id: 'partner-himalayan-roast',
    ownerId: 'connect-nepal-network',
    advertiserName: 'Ilam & Gulmi Organic Coffee Co.',
    headline: 'Single-Origin Nepali Arabica Delivered Fresh to Your Door',
    description:
      'High-altitude hand-picked beans roasted weekly in Patan. Pay effortlessly with eSewa or Khalti across Kathmandu Valley.',
    ctaLabel: 'View Roasts',
    targetUrl: '',
    placement: 'rewarded',
    creativeTheme: 'coffee',
    imageUrl: adHimalayanCoffeeImg,
    budgetNPR: 9500,
    rewardPerViewNPR: 20,
    impressionsCount: 3190,
    clicksCount: 284,
    status: 'active',
    paymentGateway: 'khalti',
    transactionId: 'NET-COF-2083',
    isHousePartner: true,
    createdAt: '2026-04-16T08:30:00.000Z',
  },
  {
    id: 'partner-nepal-pay-pro',
    ownerId: 'connect-nepal-network',
    advertiserName: 'Himal Digital SmartPay',
    headline: 'Zero-Fee Utility Bills, Mobile Top-Up & Instant Cashback',
    description:
      'Fast QR payments, NEA electricity bills, internet renewal, and instant creator payouts built for modern Nepal.',
    ctaLabel: 'Learn More',
    targetUrl: '',
    placement: 'banner',
    creativeTheme: 'fintech',
    imageUrl: adNepalFintechImg,
    budgetNPR: 22000,
    rewardPerViewNPR: 15,
    impressionsCount: 6410,
    clicksCount: 518,
    status: 'active',
    paymentGateway: 'mobile_banking',
    transactionId: 'NET-FIN-2083',
    isHousePartner: true,
    createdAt: '2026-04-17T10:00:00.000Z',
  },
];

function generateAdTxnId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export function subscribeToActiveAds(
  callback: (ads: AdCampaign[]) => void
): () => void {
  const q = query(collection(db, 'ad_campaigns'), where('status', '==', 'active'));
  return onSnapshot(
    q,
    (snap) => {
      const liveAds: AdCampaign[] = [];
      snap.forEach((d) => {
        const data = d.data() as AdCampaign;
        liveAds.push({ ...data, id: d.id });
      });
      liveAds.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      callback([...liveAds, ...PARTNER_AD_CAMPAIGNS]);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'ad_campaigns');
      } catch (handled) {
        console.warn('Active ads diagnostic:', handled);
      }
      callback([...PARTNER_AD_CAMPAIGNS]);
    }
  );
}

export function subscribeToMyAdCampaigns(
  userId: string,
  callback: (ads: AdCampaign[]) => void
): () => void {
  const q = query(collection(db, 'ad_campaigns'), where('ownerId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const items: AdCampaign[] = [];
      snap.forEach((d) => {
        const data = d.data() as AdCampaign;
        items.push({ ...data, id: d.id });
      });
      items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      callback(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'ad_campaigns');
      } catch (handled) {
        console.warn('My ad campaigns diagnostic:', handled);
      }
    }
  );
}

export async function createAdCampaign(params: {
  user: UserProfile;
  advertiserName: string;
  headline: string;
  description: string;
  ctaLabel: string;
  targetUrl?: string;
  placement: AdCampaign['placement'];
  creativeTheme: AdCampaign['creativeTheme'];
  pkg: AdPackage;
  paymentGateway: PaymentGateway;
}): Promise<AdCampaign> {
  const adRef = doc(collection(db, 'ad_campaigns'));
  const txnRef = doc(collection(db, 'creator_transactions'));
  const now = new Date().toISOString();
  const gatewayPrefix =
    params.paymentGateway === 'esewa'
      ? 'ESW'
      : params.paymentGateway === 'khalti'
      ? 'KHL'
      : 'MBK';
  const transactionId = generateAdTxnId(gatewayPrefix);

  const campaign: AdCampaign = {
    id: adRef.id,
    ownerId: params.user.uid,
    advertiserName: params.advertiserName.trim().slice(0, 80),
    headline: params.headline.trim().slice(0, 120),
    description: params.description.trim().slice(0, 300),
    ctaLabel: (params.ctaLabel.trim() || 'Learn More').slice(0, 40),
    targetUrl: (params.targetUrl || '').trim().slice(0, 500),
    placement: params.placement,
    creativeTheme: params.creativeTheme,
    imageUrl: '',
    budgetNPR: params.pkg.budgetNPR,
    rewardPerViewNPR: params.pkg.defaultRewardNPR,
    impressionsCount: 0,
    clicksCount: 0,
    status: 'active',
    paymentGateway: params.paymentGateway,
    transactionId,
    createdAt: now,
    updatedAt: now,
  };

  const txn: CreatorTransaction = {
    id: txnRef.id,
    type: 'ad_campaign',
    fromUserId: params.user.uid,
    fromUserName: (params.user.fullName || params.user.username || 'Advertiser').slice(0, 100),
    toUserId: params.user.uid,
    toUserName: `CONNECT NEPAL Ads (${campaign.advertiserName})`.slice(0, 100),
    giftId: params.pkg.id,
    giftLabel: `${params.pkg.label} · ${params.placement}`,
    amountNPR: params.pkg.budgetNPR,
    currency: 'NPR',
    paymentGateway: params.paymentGateway,
    transactionId,
    message: campaign.headline.slice(0, 300),
    status: 'completed',
    createdAt: now,
  };

  try {
    await setDoc(adRef, campaign);
    await setDoc(txnRef, txn);
    return campaign;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `ad_campaigns/${adRef.id}`);
    throw err;
  }
}

export async function toggleAdCampaignStatus(
  adId: string,
  nextStatus: 'active' | 'paused'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'ad_campaigns', adId), {
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `ad_campaigns/${adId}`);
    throw err;
  }
}

export async function deleteAdCampaign(adId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ad_campaigns', adId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `ad_campaigns/${adId}`);
    throw err;
  }
}

const recordedImpressionsThisSession = new Set<string>();

export async function recordAdImpression(ad: AdCampaign): Promise<void> {
  if (ad.isHousePartner || recordedImpressionsThisSession.has(ad.id)) return;
  recordedImpressionsThisSession.add(ad.id);
  try {
    await updateDoc(doc(db, 'ad_campaigns', ad.id), {
      impressionsCount: increment(1),
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Non-fatal metric update
  }
}

export async function recordAdClick(ad: AdCampaign): Promise<void> {
  if (ad.isHousePartner) return;
  try {
    await updateDoc(doc(db, 'ad_campaigns', ad.id), {
      clicksCount: increment(1),
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Non-fatal metric update
  }
}

export async function claimAdWatchReward(params: {
  user: UserProfile;
  ad: AdCampaign;
}): Promise<CreatorTransaction> {
  const txnRef = doc(collection(db, 'creator_transactions'));
  const now = new Date().toISOString();
  const rewardAmount = Math.min(50, Math.max(5, Math.round(params.ad.rewardPerViewNPR || 10)));

  const payload: CreatorTransaction = {
    id: txnRef.id,
    type: 'ad_reward',
    fromUserId: params.user.uid,
    fromUserName: (params.user.fullName || params.user.username || 'Member').slice(0, 100),
    toUserId: params.user.uid,
    toUserName: (params.user.fullName || params.user.username || 'Member').slice(0, 100),
    giftId: params.ad.id.slice(0, 50),
    giftLabel: `Ad Reward · ${params.ad.advertiserName}`.slice(0, 80),
    amountNPR: rewardAmount,
    currency: 'NPR',
    paymentGateway: 'ad_network',
    transactionId: generateAdTxnId('ADN'),
    message: `Watched sponsored spotlight: ${params.ad.headline}`.slice(0, 300),
    status: 'completed',
    createdAt: now,
  };

  try {
    await setDoc(txnRef, payload);
    if (!params.ad.isHousePartner) {
      await recordAdClick(params.ad);
    }
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `creator_transactions/${txnRef.id}`);
    throw err;
  }
}

export function getTodayAdRewardStats(transactions: CreatorTransaction[]): {
  claimedTodayCount: number;
  claimedTodayNPR: number;
  claimedAdIdsToday: Set<string>;
  totalAdEarnedNPR: number;
  remainingToday: number;
} {
  const todayKey = new Date().toISOString().slice(0, 10);
  const adTxns = transactions.filter((t) => t.type === 'ad_reward');
  const todayTxns = adTxns.filter((t) => t.createdAt.slice(0, 10) === todayKey);

  const claimedAdIdsToday = new Set<string>();
  todayTxns.forEach((t) => {
    if (t.giftId) claimedAdIdsToday.add(t.giftId);
  });

  const claimedTodayNPR = todayTxns.reduce((sum, t) => sum + (Number(t.amountNPR) || 0), 0);
  const totalAdEarnedNPR = adTxns.reduce((sum, t) => sum + (Number(t.amountNPR) || 0), 0);

  return {
    claimedTodayCount: todayTxns.length,
    claimedTodayNPR,
    claimedAdIdsToday,
    totalAdEarnedNPR,
    remainingToday: Math.max(0, DAILY_AD_REWARD_LIMIT - todayTxns.length),
  };
}
