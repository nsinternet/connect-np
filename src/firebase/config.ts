import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  type Auth,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import defaultFirebaseConfig from '../../firebase-applet-config.json';

function envOrDefault(envKey: string, fallback: string): string {
  const envVal = (import.meta.env as Record<string, string | undefined>)[envKey];
  return typeof envVal === 'string' && envVal.trim().length > 0
    ? envVal.trim()
    : fallback;
}

export function resolveFirebaseConfig() {
  return {
    ...defaultFirebaseConfig,
    apiKey: envOrDefault('VITE_FIREBASE_API_KEY', defaultFirebaseConfig.apiKey),
    authDomain: envOrDefault('VITE_FIREBASE_AUTH_DOMAIN', defaultFirebaseConfig.authDomain),
    projectId: envOrDefault('VITE_FIREBASE_PROJECT_ID', defaultFirebaseConfig.projectId),
    storageBucket: envOrDefault('VITE_FIREBASE_STORAGE_BUCKET', defaultFirebaseConfig.storageBucket),
    messagingSenderId: envOrDefault(
      'VITE_FIREBASE_MESSAGING_SENDER_ID',
      defaultFirebaseConfig.messagingSenderId
    ),
    appId: envOrDefault('VITE_FIREBASE_APP_ID', defaultFirebaseConfig.appId),
    firestoreDatabaseId: envOrDefault(
      'VITE_FIREBASE_DATABASE_ID',
      defaultFirebaseConfig.firestoreDatabaseId
    ),
  };
}

export const resolvedFirebaseConfig = resolveFirebaseConfig();

// Initialize Firebase
export const app = !getApps().length ? initializeApp(resolvedFirebaseConfig) : getApp();

// Initialize Auth with IndexedDB/Local persistence so sign-in survives partitioned or cleared sessionStorage
let resolvedAuth: Auth;
if (typeof window !== 'undefined') {
  try {
    resolvedAuth = initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    // Already initialized (e.g. during hot reload)
    resolvedAuth = getAuth(app);
  }
} else {
  resolvedAuth = getAuth(app);
}

// CRITICAL: Initialize Firestore with custom databaseId from configuration
export const db = getFirestore(app, resolvedFirebaseConfig.firestoreDatabaseId);
export const auth = resolvedAuth;
export const storage = getStorage(app);

// Connection test as required by Firebase integration guidelines
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase client is offline or initializing.');
      return false;
    }
    // Document might not exist, but network reached Firestore
    return true;
  }
}
