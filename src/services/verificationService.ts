import {
  collection,
  doc,
  setDoc,
  updateDoc,
  getDocs,
  query,
  where,
  orderBy,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { VerificationOrder, BadgeTier, PaymentGateway, UserProfile } from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';

export interface BuyBadgePayload {
  user: UserProfile;
  tier: BadgeTier;
  gateway: PaymentGateway;
  gatewayAccountOrPhone: string;
  bankName?: string;
  transactionRef?: string;
}

// Nepali pricing in NPR (रू)
export const VERIFICATION_TIERS: Record<
  BadgeTier,
  {
    name: string;
    amountNPR: number;
    billingPeriod: string;
    description: string;
    daysValid: number | null; // null = lifetime
    popular?: boolean;
    savingsBadge?: string;
  }
> = {
  monthly: {
    name: 'Monthly Pro',
    amountNPR: 199,
    billingPeriod: '/ month',
    description: 'Get verified with the exclusive Purple Tick for 30 days',
    daysValid: 30,
  },
  yearly: {
    name: 'Annual VIP',
    amountNPR: 1499,
    billingPeriod: '/ year',
    description: 'Full year of Purple Tick verification with priority support',
    daysValid: 365,
    popular: true,
    savingsBadge: 'Save 37%',
  },
  lifetime: {
    name: 'Lifetime Founder',
    amountNPR: 2999,
    billingPeriod: 'one-time',
    description: 'Permanent Purple Tick badge for life with VIP styling and privileges',
    daysValid: null,
    savingsBadge: 'Best Value',
  },
};

export const NEPALI_GATEWAYS: Record<
  PaymentGateway,
  {
    name: string;
    nepaliName: string;
    tagline: string;
    brandColor: string;
    bgGradient: string;
    iconSvg: string;
    merchantId: string;
    merchantName: string;
  }
> = {
  esewa: {
    name: 'eSewa',
    nepaliName: 'ईसेवा वालेट',
    tagline: "Nepal's #1 Digital Wallet",
    brandColor: '#60bb46',
    bgGradient: 'from-emerald-600 to-green-700',
    iconSvg: 'esewa',
    merchantId: 'CONNECTNEPAL_ESEWA_9801234567',
    merchantName: 'CONNECT NEPAL Pvt. Ltd.',
  },
  khalti: {
    name: 'Khalti',
    nepaliName: 'खल्ती डिजिटल वालेट',
    tagline: 'Simple, Fast & Secure Payments',
    brandColor: '#5c2d91',
    bgGradient: 'from-purple-700 to-indigo-800',
    iconSvg: 'khalti',
    merchantId: 'CONNECTNEPAL_KHALTI_9851000000',
    merchantName: 'CONNECT NEPAL Technologies',
  },
  mobile_banking: {
    name: 'Mobile Banking / Fonepay',
    nepaliName: 'मोबाइल बैंकिङ / फोनपे',
    tagline: 'All Major Nepali Commercial Banks',
    brandColor: '#dc2626',
    bgGradient: 'from-red-600 via-rose-600 to-amber-600',
    iconSvg: 'bank',
    merchantId: 'FONEPAY-MERCHANT-883921',
    merchantName: 'CONNECT NEPAL (Global IME / NIC Asia / Nabil)',
  },
};

export const MAJOR_NEPALI_BANKS = [
  'Global IME Bank',
  'NIC Asia Bank',
  'Nabil Bank',
  'Himalayan Bank',
  'Rastriya Banijya Bank',
  'Sanima Bank',
  'Siddhartha Bank',
  'Prabhu Bank',
  'Nepal Investment Mega Bank',
  'Everest Bank',
  'Kumari Bank',
  'Standard Chartered Bank Nepal',
  'Laxmi Sunrise Bank',
  'Citizens Bank International',
  'Prime Commercial Bank',
  'Machhapuchchhre Bank',
  'Agricultural Development Bank',
];

/**
 * Purchases the Purple Tick verification badge using a Nepali payment gateway in NPR.
 */
export async function purchasePurpleTickBadge(payload: BuyBadgePayload): Promise<VerificationOrder> {
  const { user, tier, gateway, gatewayAccountOrPhone, bankName, transactionRef } = payload;
  const tierConfig = VERIFICATION_TIERS[tier];
  const now = new Date();
  const orderId = 'vo_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);

  // Generate authentic transaction reference ID
  const prefix =
    gateway === 'esewa' ? 'ESW-NP' : gateway === 'khalti' ? 'KHL-NP' : 'FONEPAY-NP';
  const finalTxnId =
    transactionRef && transactionRef.trim()
      ? transactionRef.trim()
      : `${prefix}-${Math.floor(100000 + Math.random() * 900000)}-${now.getFullYear()}`;

  // Calculate expiration
  let expiresAt: string | undefined = undefined;
  if (tierConfig.daysValid) {
    const expDate = new Date(now.getTime() + tierConfig.daysValid * 24 * 60 * 60 * 1000);
    expiresAt = expDate.toISOString();
  }

  const orderData: VerificationOrder = {
    id: orderId,
    userId: user.uid,
    userName: user.fullName || user.username,
    userEmail: user.email,
    badgeType: 'purple_tick',
    badgeTier: tier,
    amountNPR: tierConfig.amountNPR,
    currency: 'NPR',
    paymentGateway: gateway,
    gatewayAccountOrPhone: gatewayAccountOrPhone.trim(),
    bankName: gateway === 'mobile_banking' ? bankName : undefined,
    transactionId: finalTxnId,
    status: 'completed',
    purchasedAt: now.toISOString(),
    expiresAt,
  };

  try {
    // 1. Record the order in verification_orders
    const orderDocRef = doc(db, 'verification_orders', orderId);
    await setDoc(orderDocRef, orderData);

    // 2. Update user's profile with purple tick verification
    const userDocRef = doc(db, 'users', user.uid);
    const userUpdatePayload = {
      isVerified: true,
      verifiedBadgeType: 'purple_tick',
      badgeTier: tier,
      badgePurchasedAt: now.toISOString(),
      badgeExpiresAt: expiresAt || 'permanent',
      verificationPaymentMethod: gateway,
      verificationTxnId: finalTxnId,
      updatedAt: now.toISOString(),
    };
    await updateDoc(userDocRef, userUpdatePayload);

    return orderData;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `verification_orders/${orderId}`);
    throw err;
  }
}

/**
 * Grants complimentary Purple Tick verification to an administrator without payment
 */
export async function grantAdminPurpleTick(user: UserProfile): Promise<VerificationOrder> {
  const orderId = 'vo_admin_' + Date.now();
  const now = new Date();
  const orderData: VerificationOrder = {
    id: orderId,
    userId: user.uid,
    userName: user.fullName || user.username,
    userEmail: user.email,
    badgeType: 'purple_tick',
    badgeTier: 'lifetime',
    amountNPR: 0,
    currency: 'NPR',
    paymentGateway: 'mobile_banking',
    gatewayAccountOrPhone: 'ADMIN_FREE_ACCESS',
    transactionId: `ADMIN-VIP-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    status: 'completed',
    purchasedAt: now.toISOString(),
    expiresAt: 'permanent',
  };

  try {
    const orderDocRef = doc(db, 'verification_orders', orderId);
    await setDoc(orderDocRef, orderData);

    const userDocRef = doc(db, 'users', user.uid);
    await updateDoc(userDocRef, {
      isVerified: true,
      verifiedBadgeType: 'purple_tick',
      badgeTier: 'lifetime',
      badgePurchasedAt: now.toISOString(),
      badgeExpiresAt: 'permanent',
      verificationPaymentMethod: 'mobile_banking',
      verificationTxnId: orderData.transactionId,
      updatedAt: now.toISOString(),
    });

    return orderData;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `verification_orders/${orderId}`);
    throw err;
  }
}

/**
 * Fetch all verification orders for the active user
 */
export async function getUserVerificationOrders(userId: string): Promise<VerificationOrder[]> {
  try {
    const q = query(
      collection(db, 'verification_orders'),
      where('userId', '==', userId),
      orderBy('purchasedAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VerificationOrder);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `verification_orders for user ${userId}`);
    return [];
  }
}
