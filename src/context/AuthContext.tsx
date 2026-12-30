import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  sendPasswordResetEmail,
  deleteUser,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { UserProfile } from '../types';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';

interface AuthContextType {
  currentUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  loading: boolean;
  profileSyncError: string | null;
  authError: { code?: string; message: string } | null;
  clearAuthError: () => void;
  retryProfileSync: () => Promise<void>;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  signUpWithEmail: (email: string, pass: string, fullName: string, username: string, phone?: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfileData: (data: Partial<UserProfile>) => Promise<void>;
  deleteUserAccount: () => Promise<void>;
  setUserStatus: (status: 'online' | 'offline' | 'away') => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const ADMIN_EMAIL = 'dipakchaudhary.com.np@gmail.com';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileSyncError, setProfileSyncError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<{ code?: string; message: string } | null>(null);

  const clearAuthError = () => setAuthError(null);

  // Holds signup fields during createUserWithEmailAndPassword so onAuthStateChanged
  // does not race and overwrite the chosen name/username/phone with random defaults.
  const pendingSignUpRef = useRef<{
    fullName: string;
    username: string;
    phoneNumber: string;
    photoURL: string;
  } | null>(null);

  const buildNewUserProfile = (
    user: FirebaseUser,
    override?: {
      fullName?: string;
      username?: string;
      phoneNumber?: string;
      photoURL?: string;
    }
  ): UserProfile => {
    const emailLower = (user.email || '').toLowerCase();
    const isAdminUser = Boolean(emailLower === ADMIN_EMAIL);
    const rawUsername =
      override?.username ||
      (user.email ? user.email.split('@')[0] : 'nepaluser') +
        Math.floor(1000 + Math.random() * 9000);
    const cleanUsername =
      rawUsername.toLowerCase().replace(/[^a-z0-9_.]/g, '') ||
      `user${Math.floor(10000 + Math.random() * 90000)}`;
    const now = new Date().toISOString();

    const profile: UserProfile = {
      uid: user.uid,
      fullName: override?.fullName || user.displayName || cleanUsername,
      username: cleanUsername,
      email: user.email || '',
      phoneNumber: override?.phoneNumber || user.phoneNumber || '',
      photoURL:
        override?.photoURL ||
        user.photoURL ||
        `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanUsername)}`,
      coverURL:
        'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1200&auto=format&fit=crop&q=80',
      bio: isAdminUser
        ? 'CONNECT NEPAL Administrator & Verified Member'
        : 'Hey there! I am using CONNECT NEPAL.',
      location: 'Nepal',
      status: 'online',
      lastSeen: now,
      followersCount: 0,
      followingCount: 0,
      isVerified: isAdminUser,
      role: isAdminUser ? 'admin' : 'user',
      blockedUserIds: [],
      createdAt: now,
      updatedAt: now,
    };

    if (isAdminUser) {
      profile.verifiedBadgeType = 'purple_tick';
      profile.badgeTier = 'lifetime';
      profile.badgeExpiresAt = 'permanent';
    }

    return profile;
  };

  // Sync user profile document in Firestore
  const syncUserProfile = async (user: FirebaseUser) => {
    const userDocRef = doc(db, 'users', user.uid);
    try {
      const snap = await getDoc(userDocRef);
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        const isAdminUser = Boolean(
          (user.email || '').toLowerCase() === ADMIN_EMAIL || data.role === 'admin'
        );

        // Ensure admin always has permanent Purple Tick verification without paying
        if (isAdminUser) {
          const needsAdminUpdate =
            data.role !== 'admin' ||
            !data.isVerified ||
            data.verifiedBadgeType !== 'purple_tick' ||
            data.badgeTier !== 'lifetime';

          if (needsAdminUpdate) {
            const adminPatch = {
              role: 'admin' as const,
              isVerified: true,
              verifiedBadgeType: 'purple_tick' as const,
              badgeTier: 'lifetime' as const,
              badgeExpiresAt: 'permanent',
              updatedAt: new Date().toISOString(),
            };
            await updateDoc(userDocRef, adminPatch);
            Object.assign(data, adminPatch);
          }
        }

        setUserProfile(data);
        // Update presence to online
        await updateDoc(userDocRef, {
          status: 'online',
          lastSeen: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } else {
        // Initial user registration in Firestore (respects pending signup form data if present)
        const pending = pendingSignUpRef.current;
        const newProfile = buildNewUserProfile(user, pending || undefined);
        await setDoc(userDocRef, newProfile, { merge: true });
        setUserProfile(newProfile);
      }
      setProfileSyncError(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    }
  };

  const retryProfileSync = async () => {
    if (!currentUser) return;
    setProfileSyncError(null);
    try {
      await syncUserProfile(currentUser);
    } catch (err) {
      console.error('Retry profile sync failed:', err);
      setProfileSyncError('Could not sync your profile right now. Please check your connection and try again.');
    }
  };

  useEffect(() => {
    let active = true;

    // Recover any pending redirect result if the user was redirected back from Google Auth
    getRedirectResult(auth)
      .then(async (result) => {
        if (!active) return;
        if (result?.user) {
          setAuthError(null);
          await syncUserProfile(result.user);
        }
      })
      .catch((err: any) => {
        if (!active) return;
        const code = err?.code as string | undefined;
        if (code === 'auth/no-auth-event' || code === 'auth/popup-closed-by-user') {
          return;
        }
        console.warn('Auth redirect check notice:', err);
        if (code === 'auth/missing-initial-state') {
          setAuthError({
            code,
            message:
              'Your browser cleared or isolated the sign-in session. Please tap "Continue with Google" again (or open this app directly in Chrome).',
          });
        } else if (err?.message) {
          setAuthError({ code, message: err.message });
        }
      });

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        setAuthError(null);
        try {
          await syncUserProfile(user);
        } catch (err) {
          console.error('Profile sync failed on auth state change:', err);
          setProfileSyncError('We had trouble loading your profile from the server. Some features may be limited until you retry.');
        } finally {
          setLoading(false);
        }
      } else {
        setUserProfile(null);
        setProfileSyncError(null);
        setLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Update presence status on page unload
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (currentUser) {
        const userDocRef = doc(db, 'users', currentUser.uid);
        updateDoc(userDocRef, {
          status: 'offline',
          lastSeen: new Date().toISOString(),
        }).catch(() => {});
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [currentUser]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    if (result.user) {
      await syncUserProfile(result.user);
    }
  };

  const signInWithEmail = async (email: string, pass: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
    if (cred.user) {
      await syncUserProfile(cred.user);
    }
  };

  const signUpWithEmail = async (
    email: string,
    pass: string,
    fullName: string,
    username: string,
    phone?: string
  ) => {
    const cleanEmail = email.trim();
    const cleanName = fullName.trim();
    const cleanUsername = username.toLowerCase().replace(/[^a-z0-9_.]/g, '');

    if (cleanUsername.length < 3) {
      throw new Error('Username must contain at least 3 letters or numbers (a-z, 0-9, _, .).');
    }

    const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanUsername)}`;

    // Store pending profile BEFORE calling Firebase Auth so onAuthStateChanged uses it
    pendingSignUpRef.current = {
      fullName: cleanName,
      username: cleanUsername,
      phoneNumber: (phone || '').trim(),
      photoURL: avatarUrl,
    };

    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, pass);
      const user = cred.user;

      // Sync displayName and photoURL onto the Firebase Auth user object
      try {
        await updateProfile(user, {
          displayName: cleanName,
          photoURL: avatarUrl,
        });
      } catch (profileErr) {
        console.warn('Auth displayName sync skipped:', profileErr);
      }

      const newProfile = buildNewUserProfile(user, pendingSignUpRef.current);
      await setDoc(doc(db, 'users', user.uid), newProfile, { merge: true });
      setUserProfile(newProfile);
    } finally {
      pendingSignUpRef.current = null;
    }
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const logout = async () => {
    if (currentUser) {
      try {
        await updateDoc(doc(db, 'users', currentUser.uid), {
          status: 'offline',
          lastSeen: new Date().toISOString(),
        });
      } catch (e) {
        // Continue logout even if status write fails
      }
    }
    await signOut(auth);
  };

  const updateProfileData = async (data: Partial<UserProfile>) => {
    if (!currentUser) {
      throw new Error('You must be signed in to update your profile.');
    }

    const userDocRef = doc(db, 'users', currentUser.uid);

    // Strip undefined values so Firestore updateDoc never rejects them
    const cleanedData: Partial<UserProfile> = {};
    (Object.keys(data) as Array<keyof UserProfile>).forEach((key) => {
      if (data[key] !== undefined) {
        (cleanedData as Record<string, unknown>)[key] = data[key];
      }
    });

    // Guard against Firestore's 1 MB total document size limit
    const nextPhoto = typeof cleanedData.photoURL === 'string'
      ? cleanedData.photoURL
      : userProfile?.photoURL || '';
    const nextCover = typeof cleanedData.coverURL === 'string'
      ? cleanedData.coverURL
      : userProfile?.coverURL || '';
    if (nextPhoto.length + nextCover.length > 850_000) {
      throw new Error('Selected profile/cover image is too large to save. Please try a smaller photo.');
    }

    const updatePayload = {
      ...cleanedData,
      updatedAt: new Date().toISOString(),
    };

    try {
      await updateDoc(userDocRef, updatePayload);
      setUserProfile((prev) => (prev ? { ...prev, ...updatePayload } : null));

      // Keep Firebase Auth profile synced when safe (never pass Data URLs to Auth updateProfile)
      const authPatch: { displayName?: string; photoURL?: string } = {};
      if (typeof cleanedData.fullName === 'string' && cleanedData.fullName.trim()) {
        authPatch.displayName = cleanedData.fullName.trim();
      }
      if (
        typeof cleanedData.photoURL === 'string' &&
        /^https?:\/\//i.test(cleanedData.photoURL) &&
        cleanedData.photoURL.length <= 1024
      ) {
        authPatch.photoURL = cleanedData.photoURL;
      }
      if (Object.keys(authPatch).length > 0) {
        try {
          await updateProfile(currentUser, authPatch);
        } catch (authErr) {
          console.warn('Non-fatal Auth profile sync skipped:', authErr);
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.uid}`);
    }
  };

  const setUserStatus = async (status: 'online' | 'offline' | 'away') => {
    if (!currentUser) return;
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        status,
        lastSeen: new Date().toISOString(),
      });
      setUserProfile((prev) => (prev ? { ...prev, status } : null));
    } catch (err) {
      console.error('Failed to update status', err);
    }
  };

  const deleteUserAccount = async () => {
    if (!currentUser) return;
    const uid = currentUser.uid;
    try {
      await updateDoc(doc(db, 'users', uid), {
        bio: '[Account Deleted]',
        status: 'offline',
      });
      await deleteUser(currentUser);
      setUserProfile(null);
      setCurrentUser(null);
    } catch (err) {
      console.error('Account deletion error', err);
      throw err;
    }
  };

  const isAdmin = Boolean(
    userProfile?.role === 'admin' ||
    (currentUser?.email || '').toLowerCase() === ADMIN_EMAIL
  );

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile,
        loading,
        profileSyncError,
        authError,
        clearAuthError,
        retryProfileSync,
        isAdmin,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        logout,
        updateProfileData,
        deleteUserAccount,
        setUserStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
