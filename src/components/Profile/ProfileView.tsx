import React, { useState, useEffect, useRef } from 'react';
import {
  Calendar,
  MapPin,
  Edit3,
  LogOut,
  Trash2,
  Bookmark,
  Grid,
  ShieldAlert,
  Bell,
  Lock,
  Phone,
  Camera,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  Users,
  UserPlus,
  UserCheck,
  UserX,
  UserMinus,
  Clock,
  MessageSquare,
  Video,
  Search,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { subscribeToPosts } from '../../services/postService';
import { uploadProfileImage } from '../../services/storageService';
import { getUserProfile } from '../../services/userService';
import {
  subscribeToFriendRequests,
  acceptFriendRequest,
  declineFriendRequest,
  cancelFriendRequest,
  unfriendUser,
  FriendRequestsSnapshot,
} from '../../services/friendService';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  getBrowserNotificationPermission,
  registerFcmPushNotifications,
  sendTestPushNotification,
  updateNotificationSettings,
} from '../../services/fcmService';
import { FriendRequest, NotificationSettings, Post, UserProfile } from '../../types';
import { PostCard } from '../Feed/PostCard';
import { EditProfileModal } from './EditProfileModal';
import { PurpleTickBadge } from '../Verification/PurpleTickBadge';
import { BuyPurpleTickModal } from '../Verification/BuyPurpleTickModal';

export type ProfileSubTab = 'posts' | 'friends' | 'requests' | 'saved' | 'settings';

interface ProfileViewProps {
  initialSubTab?: ProfileSubTab;
  onOpenAdmin?: () => void;
  onOpenReportModal?: (targetId: string, type: 'post') => void;
  onOpenBuyPurpleTick?: () => void;
  onOpenUserProfile?: (userId: string) => void;
  onSelectUserToChat?: (user: UserProfile) => void;
  onStartCall?: (user: UserProfile, type: 'audio' | 'video') => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  initialSubTab,
  onOpenAdmin,
  onOpenReportModal,
  onOpenBuyPurpleTick,
  onOpenUserProfile,
  onSelectUserToChat,
  onStartCall,
}) => {
  const { userProfile, currentUser, logout, deleteUserAccount, updateProfileData, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<ProfileSubTab>(initialSubTab || 'posts');
  const [allPosts, setAllPosts] = useState<Post[]>([]);
  const [friendSnap, setFriendSnap] = useState<FriendRequestsSnapshot>({
    all: [],
    incomingPending: [],
    outgoingPending: [],
    accepted: [],
  });
  const [userCache, setUserCache] = useState<Record<string, UserProfile>>({});
  const [busyReqId, setBusyReqId] = useState<string | null>(null);
  const [confirmUnfriendId, setConfirmUnfriendId] = useState<string | null>(null);
  const [friendsSearch, setFriendsSearch] = useState('');
  const [friendActionFeedback, setFriendActionFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showBuyModal, setShowBuyModal] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission()
  );
  const [notifPrefs, setNotifPrefs] = useState<NotificationSettings>(
    userProfile?.notificationSettings || DEFAULT_NOTIFICATION_SETTINGS
  );
  const [enablingPush, setEnablingPush] = useState(false);
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);

  // Direct profile pic & cover pic upload states
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const [coverImgFailed, setCoverImgFailed] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const directAvatarInputRef = useRef<HTMLInputElement>(null);
  const directCoverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (userProfile?.notificationSettings) {
      setNotifPrefs(userProfile.notificationSettings);
    }
  }, [userProfile?.notificationSettings]);

  useEffect(() => {
    setAvatarImgFailed(false);
  }, [userProfile?.photoURL]);

  useEffect(() => {
    setCoverImgFailed(false);
  }, [userProfile?.coverURL]);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    };
  }, [avatarPreview, coverPreview]);

  useEffect(() => {
    if (photoFeedback?.type !== 'success') return;
    const timer = window.setTimeout(() => setPhotoFeedback(null), 3500);
    return () => window.clearTimeout(timer);
  }, [photoFeedback]);

  const handleDirectPhotoUpload = async (
    kind: 'avatar' | 'cover',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !currentUser) return;

    setPhotoFeedback(null);
    const localPreview = URL.createObjectURL(file);

    if (kind === 'avatar') {
      setUploadingAvatar(true);
      setAvatarImgFailed(false);
      setAvatarPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return localPreview;
      });
    } else {
      setUploadingCover(true);
      setCoverImgFailed(false);
      setCoverPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return localPreview;
      });
    }

    try {
      const processedUrl = await uploadProfileImage(currentUser.uid, kind, file);
      await updateProfileData(
        kind === 'avatar' ? { photoURL: processedUrl } : { coverURL: processedUrl }
      );
      setPhotoFeedback({
        type: 'success',
        text: kind === 'avatar' ? 'Profile picture updated!' : 'Cover photo updated!',
      });
    } catch (err) {
      console.error(`Direct ${kind} upload failed:`, err);
      let message =
        kind === 'avatar'
          ? 'Could not update profile picture. Please try another photo.'
          : 'Could not update cover photo. Please try another photo.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message);
          if (parsed?.error) message = parsed.error;
        } catch {
          if (err.message) message = err.message;
        }
      }
      setPhotoFeedback({ type: 'error', text: message });
    } finally {
      if (kind === 'avatar') {
        setUploadingAvatar(false);
        setAvatarPreview((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      } else {
        setUploadingCover(false);
        setCoverPreview((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      }
    }
  };

  const handleEnablePushNotifications = async () => {
    if (!currentUser) return;
    setEnablingPush(true);
    setPushStatusMsg(null);
    try {
      const result = await registerFcmPushNotifications(currentUser.uid, notifPrefs);
      setNotifPermission(getBrowserNotificationPermission());
      setNotifPrefs((prev) => ({ ...prev, pushEnabled: result.granted }));
      setPushStatusMsg(result.message);
    } finally {
      setEnablingPush(false);
    }
  };

  const handleToggleNotifPref = async (key: keyof NotificationSettings) => {
    if (!currentUser) return;
    const updated: NotificationSettings = {
      ...notifPrefs,
      [key]: !notifPrefs[key],
    };
    setNotifPrefs(updated);
    await updateNotificationSettings(currentUser.uid, updated);
  };

  const handleSendTestAlert = async () => {
    const ok = await sendTestPushNotification(userProfile?.fullName || userProfile?.username || 'Friend');
    setPushStatusMsg(
      ok
        ? 'Test push notification dispatched! Check your device notification tray.'
        : 'Enable browser notifications first to receive push alerts.'
    );
  };

  useEffect(() => {
    if (initialSubTab) {
      setActiveTab(initialSubTab);
    }
  }, [initialSubTab]);

  useEffect(() => {
    const unsubscribe = subscribeToPosts((data) => {
      setAllPosts(data);
    });
    return () => unsubscribe();
  }, []);

  // Subscribe to live friend requests & accepted friendships
  useEffect(() => {
    if (!currentUser) return;
    const unsub = subscribeToFriendRequests(currentUser.uid, (snap) => {
      setFriendSnap(snap);
    });
    return () => unsub();
  }, [currentUser?.uid]);

  // Hydrate full UserProfile objects for all involved users so avatars/bios/status stay fresh
  useEffect(() => {
    if (!currentUser) return;
    const otherUids = Array.from(
      new Set(
        friendSnap.all
          .map((r) => (r.fromUserId === currentUser.uid ? r.toUserId : r.fromUserId))
          .filter((uid) => Boolean(uid) && !userCache[uid])
      )
    );
    if (otherUids.length === 0) return;

    let cancelled = false;
    Promise.all(otherUids.map((uid) => getUserProfile(uid))).then((profiles) => {
      if (cancelled) return;
      setUserCache((prev) => {
        const next = { ...prev };
        profiles.forEach((p) => {
          if (p) next[p.uid] = p;
        });
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [friendSnap.all, currentUser?.uid]);

  useEffect(() => {
    if (friendActionFeedback?.type !== 'success') return;
    const t = window.setTimeout(() => setFriendActionFeedback(null), 3500);
    return () => window.clearTimeout(t);
  }, [friendActionFeedback]);

  const getOtherUid = (req: FriendRequest) =>
    req.fromUserId === currentUser?.uid ? req.toUserId : req.fromUserId;

  const getDisplayProfileForReq = (req: FriendRequest): UserProfile => {
    const otherUid = getOtherUid(req);
    const cached = userCache[otherUid];
    if (cached) return cached;
    const isFromOther = req.fromUserId === otherUid;
    return {
      uid: otherUid,
      fullName: (isFromOther ? req.fromUserName : req.toUserName) || 'CONNECT NEPAL User',
      username: (isFromOther ? req.fromUserUsername : req.toUserUsername) || otherUid.slice(0, 8),
      email: '',
      photoURL: (isFromOther ? req.fromUserPhoto : req.toUserPhoto) || '',
      createdAt: req.createdAt,
    };
  };

  const handleAcceptRequest = async (req: FriendRequest) => {
    if (!userProfile || busyReqId) return;
    setBusyReqId(req.id);
    setFriendActionFeedback(null);
    try {
      await acceptFriendRequest(req, userProfile);
      const other = getDisplayProfileForReq(req);
      setFriendActionFeedback({
        type: 'success',
        text: `You and ${other.fullName} are now friends!`,
      });
    } catch (err) {
      console.error('Accept request error:', err);
      setFriendActionFeedback({ type: 'error', text: 'Failed to accept friend request.' });
    } finally {
      setBusyReqId(null);
    }
  };

  const handleDeclineRequest = async (req: FriendRequest) => {
    if (busyReqId) return;
    setBusyReqId(req.id);
    setFriendActionFeedback(null);
    try {
      await declineFriendRequest(req.id);
      setFriendActionFeedback({ type: 'success', text: 'Friend request declined.' });
    } catch (err) {
      console.error('Decline request error:', err);
      setFriendActionFeedback({ type: 'error', text: 'Failed to decline friend request.' });
    } finally {
      setBusyReqId(null);
    }
  };

  const handleCancelOutgoing = async (req: FriendRequest) => {
    if (busyReqId) return;
    setBusyReqId(req.id);
    setFriendActionFeedback(null);
    try {
      await cancelFriendRequest(req.id);
      setFriendActionFeedback({ type: 'success', text: 'Friend request canceled.' });
    } catch (err) {
      console.error('Cancel request error:', err);
      setFriendActionFeedback({ type: 'error', text: 'Failed to cancel friend request.' });
    } finally {
      setBusyReqId(null);
    }
  };

  const handleUnfriend = async (req: FriendRequest) => {
    if (busyReqId) return;
    setBusyReqId(req.id);
    setFriendActionFeedback(null);
    try {
      await unfriendUser(req.id);
      setConfirmUnfriendId(null);
      setFriendActionFeedback({ type: 'success', text: 'Friend removed.' });
    } catch (err) {
      console.error('Unfriend error:', err);
      setFriendActionFeedback({ type: 'error', text: 'Failed to remove friend.' });
    } finally {
      setBusyReqId(null);
    }
  };

  const myPosts = allPosts.filter((p) => p.authorId === currentUser?.uid);
  const savedPosts = allPosts.filter((p) => p.savedBy?.includes(currentUser?.uid || ''));
  const filteredFriends = friendSnap.accepted.filter((req) => {
    if (!friendsSearch.trim()) return true;
    const p = getDisplayProfileForReq(req);
    const q = friendsSearch.trim().toLowerCase();
    return (
      p.fullName.toLowerCase().includes(q) ||
      p.username.toLowerCase().includes(q)
    );
  });

  const handleDeleteAccount = async () => {
    setDeleteAccountError(null);
    setDeletingAccount(true);
    try {
      await deleteUserAccount();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      setDeleteAccountError(
        msg.includes('requires-recent-login')
          ? 'Please sign out and sign back in, then try deleting your account again.'
          : 'Could not delete account right now. Please sign out and log back in first.'
      );
      setConfirmDeleteAccount(false);
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-6 px-4 space-y-6">
      {/* Profile Header Card */}
      <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-3xl overflow-hidden shadow-sm transition-colors">
        {/* Cover Photo */}
        <div className="w-full h-44 sm:h-56 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 relative group">
          {(coverPreview || (!coverImgFailed && userProfile?.coverURL)) && (
            <img
              src={coverPreview || userProfile?.coverURL}
              alt="Profile cover"
              referrerPolicy="no-referrer"
              onError={() => setCoverImgFailed(true)}
              className="w-full h-full object-cover"
            />
          )}

          {uploadingCover && (
            <div className="absolute inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center gap-2 text-white text-xs font-bold">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Updating cover photo...</span>
            </div>
          )}

          <input
            type="file"
            ref={directCoverInputRef}
            accept="image/*"
            onChange={(e) => handleDirectPhotoUpload('cover', e)}
            className="hidden"
          />

          <button
            type="button"
            disabled={uploadingCover}
            onClick={() => directCoverInputRef.current?.click()}
            className="absolute right-4 bottom-4 min-h-[40px] px-3.5 py-2 rounded-xl bg-black/65 hover:bg-black/85 disabled:opacity-60 text-white text-xs font-bold backdrop-blur-md shadow-lg flex items-center gap-2 transition-all cursor-pointer border border-white/15"
            aria-label="Change cover photo"
          >
            {uploadingCover ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Camera className="w-4 h-4" />
            )}
            <span>{uploadingCover ? 'Saving...' : 'Change Cover'}</span>
          </button>
        </div>

        {/* Profile Details */}
        <div className="px-6 pb-6 relative">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-14 sm:-mt-16 mb-4">
            {/* Avatar */}
            <div className="relative inline-block w-fit">
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl overflow-hidden border-4 border-white dark:border-gray-900 shadow-xl bg-gray-100 dark:bg-gray-800 relative">
                <img
                  src={
                    avatarPreview ||
                    (!avatarImgFailed && userProfile?.photoURL
                      ? userProfile.photoURL
                      : `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                          userProfile?.username || 'user'
                        )}`)
                  }
                  alt={userProfile?.fullName || 'Profile picture'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarImgFailed(true)}
                  className="w-full h-full object-cover"
                />
                {uploadingAvatar && (
                  <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white">
                    <Loader2 className="w-6 h-6 animate-spin" />
                  </div>
                )}
              </div>

              {/* Online presence dot */}
              <span
                className={`absolute top-2 right-2 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-gray-900 ${
                  userProfile?.status === 'online'
                    ? 'bg-emerald-500'
                    : userProfile?.status === 'away'
                    ? 'bg-amber-500'
                    : 'bg-gray-400'
                }`}
              />

              {/* Direct Profile Picture Upload Button */}
              <input
                type="file"
                ref={directAvatarInputRef}
                accept="image/*"
                onChange={(e) => handleDirectPhotoUpload('avatar', e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => directAvatarInputRef.current?.click()}
                title="Change profile picture"
                aria-label="Change profile picture"
                className="absolute -bottom-1.5 -right-1.5 w-10 h-10 rounded-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white shadow-lg border-3 border-white dark:border-gray-900 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
              >
                {uploadingAvatar ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowEditModal(true)}
                className="px-4 py-2 rounded-2xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
                <span>Edit Profile</span>
              </button>

              {/* Purple Tick Buy / Status Action Button */}
              <button
                onClick={() => (onOpenBuyPurpleTick ? onOpenBuyPurpleTick() : setShowBuyModal(true))}
                className={`px-4 py-2 rounded-2xl font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md ${
                  userProfile?.isVerified && userProfile?.verifiedBadgeType === 'purple_tick'
                    ? 'bg-purple-100 dark:bg-purple-950/70 border border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 shadow-purple-500/10'
                    : 'bg-gradient-to-r from-purple-600 via-fuchsia-600 to-indigo-600 hover:opacity-95 text-white shadow-purple-500/25 ring-2 ring-purple-500/20'
                }`}
              >
                <PurpleTickBadge size="xs" showTooltip={false} />
                <span>
                  {userProfile?.isVerified && userProfile?.verifiedBadgeType === 'purple_tick'
                    ? 'Purple Tick VIP'
                    : 'Buy Purple Tick (रू 199)'}
                </span>
              </button>

              {isAdmin && onOpenAdmin && (
                <button
                  onClick={onOpenAdmin}
                  className="px-4 py-2 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 text-amber-700 dark:text-amber-300 font-bold text-xs flex items-center gap-2 transition-colors"
                >
                  <ShieldAlert className="w-4 h-4" />
                  <span>Admin</span>
                </button>
              )}
            </div>
          </div>

          {/* Photo Upload Feedback Banner */}
          {photoFeedback && (
            <div
              className={`mb-4 px-3.5 py-2.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                photoFeedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              }`}
            >
              <div className="flex items-center gap-2">
                {photoFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{photoFeedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setPhotoFeedback(null)}
                aria-label="Dismiss notification"
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* User Bio and Meta */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white">
                {userProfile?.fullName}
              </h2>
              {userProfile?.isVerified && (
                <div className="flex items-center gap-1.5 bg-purple-50 dark:bg-purple-950/50 px-2.5 py-1 rounded-full border border-purple-200/80 dark:border-purple-800/80 shadow-sm">
                  <PurpleTickBadge size="sm" />
                  <span className="text-[11px] font-black uppercase tracking-wider bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent">
                    {userProfile?.verifiedBadgeType === 'purple_tick' ? 'Purple Tick Verified' : 'Verified'}
                  </span>
                </div>
              )}
            </div>

            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 font-medium">
              @{userProfile?.username}
            </p>

            {userProfile?.bio && (
              <p className="text-xs sm:text-sm text-gray-700 dark:text-gray-200 max-w-xl leading-relaxed pt-1">
                {userProfile.bio}
              </p>
            )}

            {/* Purple Tick Status & Gateway Banner */}
            <div className="pt-2">
              {userProfile?.isVerified && userProfile?.verifiedBadgeType === 'purple_tick' ? (
                <div className="p-3.5 bg-gradient-to-r from-purple-50 via-fuchsia-50 to-indigo-50 dark:from-purple-950/40 dark:via-fuchsia-950/30 dark:to-indigo-950/40 border border-purple-200 dark:border-purple-800/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-sm">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-500/30 shrink-0">
                      <PurpleTickBadge size="sm" showTooltip={false} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-purple-900 dark:text-purple-100">
                          Active Purple Tick Member
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-200/60 dark:bg-purple-900/60 text-purple-800 dark:text-purple-300 uppercase">
                          {userProfile?.badgeTier || 'VIP Pro'}
                        </span>
                      </div>
                      <p className="text-[11px] text-purple-700/80 dark:text-purple-300/80 mt-0.5">
                        {isAdmin
                          ? 'Complimentary Administrator Access · Permanent Lifetime Purple Tick'
                          : `Paid via ${userProfile?.verificationPaymentMethod ? userProfile.verificationPaymentMethod.toUpperCase() : 'Nepali Gateway'} · ${userProfile?.badgeExpiresAt === 'permanent' ? 'Lifetime Validity' : `Valid: ${userProfile?.badgeExpiresAt ? new Date(userProfile.badgeExpiresAt).toLocaleDateString() : 'Active'}`}`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => (onOpenBuyPurpleTick ? onOpenBuyPurpleTick() : setShowBuyModal(true))}
                    className="self-start sm:self-auto px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm transition-colors"
                  >
                    {isAdmin ? 'Admin Badge Info' : 'Manage Badge'}
                  </button>
                </div>
              ) : (
                <div className="p-3.5 bg-gradient-to-r from-purple-900 via-indigo-950 to-gray-900 text-white rounded-2xl shadow-md border border-purple-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center text-white shrink-0 border border-white/10">
                      <PurpleTickBadge size="md" showTooltip={false} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-black text-white text-sm">
                          Get Verified with Purple Tick
                        </h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          NPR Currency
                        </span>
                      </div>
                      <p className="text-[11px] text-purple-200/90 mt-0.5">
                        Pay in Nepali Rupees (NPR) via <strong>eSewa</strong>, <strong>Khalti</strong>, or <strong>Mobile Banking</strong> from रू 199.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => (onOpenBuyPurpleTick ? onOpenBuyPurpleTick() : setShowBuyModal(true))}
                    className="self-start sm:self-auto px-4 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white text-xs font-bold shadow-md shadow-purple-500/30 transition-all shrink-0 cursor-pointer"
                  >
                    Buy Purple Tick &rarr;
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500 dark:text-gray-400 pt-2 font-medium">
              {userProfile?.location && (
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-gray-400" />
                  <span>{userProfile.location}</span>
                </div>
              )}
              {userProfile?.phoneNumber && (
                <div className="flex items-center gap-1.5">
                  <Phone className="w-4 h-4 text-gray-400" />
                  <span>{userProfile.phoneNumber}</span>
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-gray-400" />
                <span>
                  Joined{' '}
                  {userProfile?.createdAt
                    ? new Date(userProfile.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        year: 'numeric',
                      })
                    : 'Recently'}
                </span>
              </div>
            </div>

            {/* Counts */}
            <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-gray-100 dark:border-gray-800 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => setActiveTab('posts')}
                className="flex items-center gap-1.5 hover:opacity-80 transition-opacity cursor-pointer"
              >
                <span className="font-extrabold text-gray-900 dark:text-white tabular-nums">
                  {myPosts.length}
                </span>
                <span className="text-gray-500 dark:text-gray-400">Posts</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('friends')}
                className="flex items-center gap-1.5 hover:opacity-80 transition-opacity cursor-pointer"
              >
                <span className="font-extrabold text-gray-900 dark:text-white tabular-nums">
                  {friendSnap.accepted.length}
                </span>
                <span className="text-gray-500 dark:text-gray-400">Friends</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('requests')}
                className="flex items-center gap-1.5 hover:opacity-80 transition-opacity cursor-pointer"
              >
                <span className="font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {friendSnap.incomingPending.length}
                </span>
                <span className="text-gray-500 dark:text-gray-400">Requests</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Profile Navigation Tabs */}
      <div className="flex overflow-x-auto border-b border-gray-200 dark:border-gray-800 text-xs font-bold">
        <button
          type="button"
          onClick={() => setActiveTab('posts')}
          className={`min-h-[44px] flex items-center gap-2 px-4 sm:px-5 py-3 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'posts'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-gray-500 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Grid className="w-4 h-4" />
          <span>Posts ({myPosts.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('friends')}
          className={`min-h-[44px] flex items-center gap-2 px-4 sm:px-5 py-3 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'friends'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-gray-500 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Friends ({friendSnap.accepted.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('requests')}
          className={`min-h-[44px] flex items-center gap-2 px-4 sm:px-5 py-3 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'requests'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-gray-500 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <UserPlus className="w-4 h-4" />
          <span>Requests</span>
          {friendSnap.incomingPending.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold tabular-nums">
              {friendSnap.incomingPending.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('saved')}
          className={`min-h-[44px] flex items-center gap-2 px-4 sm:px-5 py-3 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'saved'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-gray-500 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Bookmark className="w-4 h-4" />
          <span>Saved ({savedPosts.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`min-h-[44px] flex items-center gap-2 px-4 sm:px-5 py-3 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'settings'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-gray-500 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Lock className="w-4 h-4" />
          <span>Settings</span>
        </button>
      </div>

      {/* Friend Action Feedback */}
      {friendActionFeedback && (activeTab === 'friends' || activeTab === 'requests') && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            friendActionFeedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {friendActionFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{friendActionFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFriendActionFeedback(null)}
            aria-label="Dismiss message"
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Tab Contents */}
      {activeTab === 'posts' && (
        <div className="space-y-4">
          {myPosts.length > 0 ? (
            myPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onOpenUserProfile={onOpenUserProfile}
                onOpenReportModal={onOpenReportModal}
              />
            ))
          ) : (
            <div className="p-12 text-center text-sm text-gray-400 bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800">
              You haven't posted anything yet. Share your first post!
            </div>
          )}
        </div>
      )}

      {/* Friends List Tab */}
      {activeTab === 'friends' && (
        <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-base text-gray-900 dark:text-white">
                Your Friends ({friendSnap.accepted.length})
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                View profiles, message, or call your connected friends.
              </p>
            </div>
            {friendSnap.accepted.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={friendsSearch}
                  onChange={(e) => setFriendsSearch(e.target.value)}
                  placeholder="Search friends..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}
          </div>

          {filteredFriends.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredFriends.map((req) => {
                const friend = getDisplayProfileForReq(req);
                const isBusy = busyReqId === req.id;
                const isConfirming = confirmUnfriendId === req.id;
                return (
                  <div
                    key={req.id}
                    className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700/60 flex flex-col gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile?.(friend.uid)}
                        className="relative shrink-0 cursor-pointer"
                        aria-label={`View ${friend.fullName}'s profile`}
                      >
                        <img
                          src={
                            friend.photoURL ||
                            `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                              friend.username || friend.uid
                            )}`
                          }
                          alt={friend.fullName}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-2xl object-cover border border-gray-200 dark:border-gray-700"
                        />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-gray-800 ${
                            friend.status === 'online' ? 'bg-emerald-500' : 'bg-gray-400'
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile?.(friend.uid)}
                        className="min-w-0 flex-1 text-left cursor-pointer group"
                      >
                        <div className="flex items-center gap-1.5 font-bold text-sm text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                          <span className="truncate">{friend.fullName}</span>
                          {friend.isVerified && <PurpleTickBadge size="xs" />}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                          @{friend.username}
                        </p>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {onOpenUserProfile && (
                        <button
                          type="button"
                          onClick={() => onOpenUserProfile(friend.uid)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-indigo-400 text-gray-800 dark:text-gray-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          View Profile
                        </button>
                      )}
                      {onSelectUserToChat && (
                        <button
                          type="button"
                          onClick={() => onSelectUserToChat(friend)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Message</span>
                        </button>
                      )}
                      {onStartCall && (
                        <>
                          <button
                            type="button"
                            onClick={() => onStartCall(friend, 'audio')}
                            className="min-h-[38px] min-w-[38px] p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:text-indigo-600 flex items-center justify-center cursor-pointer"
                            title="Voice Call"
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartCall(friend, 'video')}
                            className="min-h-[38px] min-w-[38px] p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:text-indigo-600 flex items-center justify-center cursor-pointer"
                            title="Video Call"
                          >
                            <Video className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {!isConfirming ? (
                        <button
                          type="button"
                          onClick={() => setConfirmUnfriendId(req.id)}
                          className="ml-auto min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-gray-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                          title="Unfriend"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <div className="ml-auto flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUnfriend(req)}
                            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            {isBusy ? '...' : 'Remove'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmUnfriendId(null)}
                            className="min-h-[36px] px-2 py-1 rounded-lg text-[11px] font-semibold text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
              {friendsSearch.trim()
                ? `No friends match "${friendsSearch}".`
                : 'No friends connected yet. Visit Explore to view profiles and send friend requests.'}
            </div>
          )}
        </div>
      )}

      {/* Friend Requests Tab (Incoming + Sent) */}
      {activeTab === 'requests' && (
        <div className="space-y-5">
          {/* Incoming Requests */}
          <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-gray-900 dark:text-white">
                  Incoming Friend Requests ({friendSnap.incomingPending.length})
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Accept requests to add people to your friends list.
                </p>
              </div>
            </div>

            {friendSnap.incomingPending.length > 0 ? (
              <div className="space-y-3">
                {friendSnap.incomingPending.map((req) => {
                  const sender = getDisplayProfileForReq(req);
                  const isBusy = busyReqId === req.id;
                  return (
                    <div
                      key={req.id}
                      className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile?.(sender.uid)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                      >
                        <img
                          src={
                            sender.photoURL ||
                            `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                              sender.username || sender.uid
                            )}`
                          }
                          alt={sender.fullName}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-2xl object-cover border border-gray-200 dark:border-gray-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-bold text-sm text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                            <span className="truncate">{sender.fullName}</span>
                            {sender.isVerified && <PurpleTickBadge size="xs" />}
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                            @{sender.username} &middot;{' '}
                            {new Date(req.createdAt).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        {onOpenUserProfile && (
                          <button
                            type="button"
                            onClick={() => onOpenUserProfile(sender.uid)}
                            className="min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-indigo-400 text-gray-700 dark:text-gray-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            View Profile
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAcceptRequest(req)}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeclineRequest(req)}
                          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-gray-200 dark:bg-gray-700 hover:bg-rose-100 dark:hover:bg-rose-950/60 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-50 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          <span>Decline</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                No incoming friend requests right now.
              </div>
            )}
          </div>

          {/* Sent Pending Requests */}
          <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-base text-gray-900 dark:text-white">
                Sent Requests ({friendSnap.outgoingPending.length})
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Waiting for response. You can cancel anytime.
              </p>
            </div>

            {friendSnap.outgoingPending.length > 0 ? (
              <div className="space-y-3">
                {friendSnap.outgoingPending.map((req) => {
                  const recipient = getDisplayProfileForReq(req);
                  const isBusy = busyReqId === req.id;
                  return (
                    <div
                      key={req.id}
                      className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile?.(recipient.uid)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                      >
                        <img
                          src={
                            recipient.photoURL ||
                            `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                              recipient.username || recipient.uid
                            )}`
                          }
                          alt={recipient.fullName}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-2xl object-cover border border-gray-200 dark:border-gray-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-bold text-sm text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                            <span className="truncate">{recipient.fullName}</span>
                            {recipient.isVerified && <PurpleTickBadge size="xs" />}
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                            @{recipient.username} &middot; Pending
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        {onOpenUserProfile && (
                          <button
                            type="button"
                            onClick={() => onOpenUserProfile(recipient.uid)}
                            className="min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-indigo-400 text-gray-700 dark:text-gray-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            View Profile
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCancelOutgoing(req)}
                          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-gray-200 dark:bg-gray-700 hover:bg-rose-100 dark:hover:bg-rose-950/50 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-50 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>Cancel Request</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                You have no pending sent requests.
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'saved' && (
        <div className="space-y-4">
          {savedPosts.length > 0 ? (
            savedPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onOpenUserProfile={onOpenUserProfile}
                onOpenReportModal={onOpenReportModal}
              />
            ))
          ) : (
            <div className="p-12 text-center text-sm text-gray-400 bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800">
              No saved posts yet. Tap the bookmark icon on any post to save it for later.
            </div>
          )}
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="space-y-4">
          {/* Firebase Cloud Messaging Push Notifications Card */}
          <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-3xl p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-gray-900 dark:text-white flex items-center gap-2">
                    <span>Push Notifications (FCM)</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        notifPermission === 'granted' && notifPrefs.pushEnabled
                          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                          : notifPermission === 'denied'
                          ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                          : 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
                      }`}
                    >
                      {notifPermission === 'granted' && notifPrefs.pushEnabled
                        ? 'Active'
                        : notifPermission === 'denied'
                        ? 'Blocked'
                        : notifPermission === 'unsupported'
                        ? 'Unsupported'
                        : 'Not Enabled'}
                    </span>
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Receive real-time background alerts for new messages and incoming calls via Firebase Cloud Messaging.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {notifPermission === 'granted' && notifPrefs.pushEnabled ? (
                  <button
                    type="button"
                    onClick={handleSendTestAlert}
                    className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-600 hover:text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    Send Test Alert
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleEnablePushNotifications}
                    disabled={enablingPush || notifPermission === 'unsupported'}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 text-white text-xs font-bold shadow-md shadow-indigo-500/25 disabled:opacity-50 transition-all cursor-pointer"
                  >
                    {enablingPush ? 'Enabling...' : 'Enable Push Alerts'}
                  </button>
                )}
              </div>
            </div>

            {pushStatusMsg && (
              <div className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-700 dark:text-indigo-300 font-medium">
                {pushStatusMsg}
              </div>
            )}

            <div className="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
              {(
                [
                  {
                    key: 'messages' as const,
                    title: 'New Direct & Group Messages',
                    desc: 'Alert when friends send text, photos, or voice snippets while in background',
                  },
                  {
                    key: 'calls' as const,
                    title: 'Incoming Voice & Video Calls',
                    desc: 'High-priority background push notification for incoming WebRTC calls',
                  },
                  {
                    key: 'stories' as const,
                    title: 'Story Emoji Reactions',
                    desc: 'Notify when someone reacts to your 24h story',
                  },
                ] as const
              ).map((item) => (
                <div key={item.key} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-gray-800 dark:text-gray-200">{item.title}</p>
                    <p className="text-gray-400">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleNotifPref(item.key)}
                    aria-pressed={notifPrefs[item.key]}
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                      notifPrefs[item.key] ? 'bg-indigo-600' : 'bg-gray-300 dark:bg-gray-700'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${
                        notifPrefs[item.key] ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Account & Security Card */}
          <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-3xl p-6 shadow-sm space-y-4">
            <h3 className="font-bold text-sm text-gray-900 dark:text-white">Account Security</h3>

            <div className="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
              <div className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-bold text-gray-800 dark:text-gray-200">Email Address</p>
                  <p className="text-gray-400">{currentUser?.email}</p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 font-bold text-[10px]">
                  Verified
                </span>
              </div>

              <div className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-bold text-gray-800 dark:text-gray-200">Two-Factor Authentication</p>
                  <p className="text-gray-400">Protects your account with an additional verification step</p>
                </div>
                <button className="px-3 py-1 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold rounded-xl text-xs hover:bg-indigo-600 hover:text-white transition-colors">
                  Configured
                </button>
              </div>

              <div className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-bold text-gray-800 dark:text-gray-200">Firebase User ID</p>
                  <p className="text-gray-400 font-mono text-[11px] truncate max-w-xs">{currentUser?.uid}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Danger Zone Card */}
          <div className="bg-white dark:bg-gray-900 border border-rose-200 dark:border-rose-900/60 rounded-3xl p-6 shadow-sm space-y-4">
            <h3 className="font-bold text-sm text-rose-600 dark:text-rose-400">Danger Zone</h3>

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <p className="font-bold text-xs text-gray-800 dark:text-gray-200">Sign Out</p>
                <p className="text-xs text-gray-400">Safely log out of this browser session</p>
              </div>
              <button
                onClick={logout}
                className="px-4 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>

            <div className="pt-3 border-t border-rose-100 dark:border-rose-950 space-y-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-xs text-rose-600">Delete Account</p>
                  <p className="text-xs text-gray-400">Permanently delete your profile and account credentials</p>
                </div>
                {!confirmDeleteAccount ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteAccountError(null);
                      setConfirmDeleteAccount(true);
                    }}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" /> Delete Account
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={() => setConfirmDeleteAccount(false)}
                      className="px-3.5 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={handleDeleteAccount}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {deletingAccount ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                      <span>Confirm Permanent Delete</span>
                    </button>
                  </div>
                )}
              </div>

              {deleteAccountError && (
                <div className="flex items-center gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{deleteAccountError}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {showEditModal && (
        <EditProfileModal onClose={() => setShowEditModal(false)} />
      )}

      {/* Buy Purple Tick Modal */}
      {showBuyModal && (
        <BuyPurpleTickModal onClose={() => setShowBuyModal(false)} />
      )}
    </div>
  );
};
