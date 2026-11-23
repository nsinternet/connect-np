import { getMessaging, getToken, onMessage, isSupported, MessagePayload } from 'firebase/messaging';
import { doc, updateDoc, arrayUnion } from 'firebase/firestore';
import { app, db } from '../firebase/config';
import { NotificationSettings } from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  pushEnabled: true,
  messages: true,
  calls: true,
  stories: true,
};

export interface PushRegistrationResult {
  granted: boolean;
  token: string | null;
  mode: 'fcm' | 'sw-realtime' | 'denied' | 'unsupported';
  message: string;
}

export function isPushNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isPushNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

async function getMessagingServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return undefined;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js');
    if (existing) return existing;
    return await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' });
  } catch (err) {
    console.warn('FCM Service Worker registration note, falling back to default SW:', err);
    try {
      return await navigator.serviceWorker.ready;
    } catch {
      return undefined;
    }
  }
}

/**
 * Request Notification permission, register Firebase Cloud Messaging token,
 * and persist token + notification preferences to Firestore users/{userId}.
 */
export async function registerFcmPushNotifications(
  userId: string,
  existingSettings?: NotificationSettings
): Promise<PushRegistrationResult> {
  if (!isPushNotificationSupported()) {
    return {
      granted: false,
      token: null,
      mode: 'unsupported',
      message: 'This browser does not support desktop/mobile push notifications.',
    };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    await updateNotificationSettings(userId, {
      ...(existingSettings || DEFAULT_NOTIFICATION_SETTINGS),
      pushEnabled: false,
    });
    return {
      granted: false,
      token: null,
      mode: 'denied',
      message: 'Notification permission was blocked. Enable notifications in your browser settings.',
    };
  }

  const swReg = await getMessagingServiceWorkerRegistration();
  let fcmToken: string | null = null;

  try {
    const fcmSupported = await isSupported();
    if (fcmSupported) {
      const messaging = getMessaging(app);
      const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;
      const tokenOptions: { serviceWorkerRegistration?: ServiceWorkerRegistration; vapidKey?: string } = {};
      if (swReg) tokenOptions.serviceWorkerRegistration = swReg;
      if (vapidKey && vapidKey.trim()) tokenOptions.vapidKey = vapidKey.trim();

      fcmToken = await getToken(messaging, tokenOptions);
    }
  } catch (err) {
    // Gracefully fall back to real-time Service Worker OS notifications if VAPID key is not yet set
    console.info('FCM token registration note (real-time SW background push active):', err);
  }

  const nextSettings: NotificationSettings = {
    ...(existingSettings || DEFAULT_NOTIFICATION_SETTINGS),
    pushEnabled: true,
  };

  try {
    const userRef = doc(db, 'users', userId);
    const updatePayload: Record<string, any> = {
      notificationSettings: nextSettings,
      updatedAt: new Date().toISOString(),
    };
    if (fcmToken) {
      updatePayload.fcmToken = fcmToken;
      updatePayload.fcmTokens = arrayUnion(fcmToken);
    }
    await updateDoc(userRef, updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
  }

  if (fcmToken) {
    return {
      granted: true,
      token: fcmToken,
      mode: 'fcm',
      message: 'Firebase Cloud Messaging push notifications are active on this device.',
    };
  }

  return {
    granted: true,
    token: null,
    mode: 'sw-realtime',
    message: 'Real-time background notifications are active via Service Worker.',
  };
}

/**
 * Save user notification category preferences to Firestore.
 */
export async function updateNotificationSettings(
  userId: string,
  settings: NotificationSettings
): Promise<void> {
  const userRef = doc(db, 'users', userId);
  try {
    await updateDoc(userRef, {
      notificationSettings: settings,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
  }
}

/**
 * Subscribe to foreground Firebase Cloud Messaging messages.
 */
export function subscribeToForegroundFcmMessages(
  onPayload: (payload: MessagePayload) => void
): () => void {
  let unsubscribeFn: (() => void) | null = null;
  let cancelled = false;

  isSupported()
    .then((supported) => {
      if (!supported || cancelled) return;
      const messaging = getMessaging(app);
      unsubscribeFn = onMessage(messaging, (payload) => {
        onPayload(payload);
      });
    })
    .catch((err) => {
      console.info('FCM foreground listener unavailable:', err);
    });

  return () => {
    cancelled = true;
    if (unsubscribeFn) {
      unsubscribeFn();
    }
  };
}

/**
 * Dispatch an OS-level background notification via the active Service Worker
 * (or standard Notification API fallback) when the app is hidden/unfocused.
 */
export async function dispatchBackgroundNotification(options: {
  title: string;
  body: string;
  icon?: string;
  tag?: string;
  requireInteraction?: boolean;
  vibrate?: number[];
  data?: Record<string, any>;
}): Promise<boolean> {
  if (!isPushNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const notifOptions: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body: options.body,
    icon: options.icon || '/icon-192.svg',
    badge: '/icon-192.svg',
    tag: options.tag || `connect-nepal-${Date.now()}`,
    requireInteraction: Boolean(options.requireInteraction),
    renotify: true,
    vibrate: options.vibrate || [120, 60, 120],
    data: options.data || { url: '/' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg =
        (await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js')) ||
        (await navigator.serviceWorker.getRegistration('/sw.js')) ||
        (await navigator.serviceWorker.ready);

      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(options.title, notifOptions);
        return true;
      }
    }
  } catch (err) {
    console.warn('ServiceWorker showNotification fallback:', err);
  }

  try {
    const n = new Notification(options.title, notifOptions);
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch (err) {
    console.warn('Browser Notification dispatch failed:', err);
    return false;
  }
}

/**
 * Send a test OS notification to verify push alerts work on this device.
 */
export async function sendTestPushNotification(displayName: string): Promise<boolean> {
  return dispatchBackgroundNotification({
    title: 'CONNECT NEPAL · Push Alerts Active',
    body: `Namaste ${displayName}! You will receive real-time alerts for new messages and incoming calls.`,
    tag: 'connect-nepal-test',
    data: { type: 'message', url: '/' },
  });
}
