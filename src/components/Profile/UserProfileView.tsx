import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  MessageSquare,
  Phone,
  Video,
  UserPlus,
  UserCheck,
  UserX,
  Clock,
  Grid,
  Info,
  ShieldAlert,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  UserMinus,
  Coins,
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { handleFirestoreError, OperationType } from '../../firebase/errorHandler';
import { useAuth } from '../../context/AuthContext';
import { subscribeToPosts } from '../../services/postService';
import {
  subscribeToFriendRequests,
  getRelationshipState,
  sendFriendRequestToUser,
  acceptFriendRequest,
  declineFriendRequest,
  cancelFriendRequest,
  unfriendUser,
} from '../../services/friendService';
import { FriendRequest, Post, UserProfile } from '../../types';
import { PostCard } from '../Feed/PostCard';
import { PurpleTickBadge } from '../Verification/PurpleTickBadge';

interface UserProfileViewProps {
  userId: string;
  onBack: () => void;
  onSelectUserToChat: (user: UserProfile) => void;
  onStartCall?: (user: UserProfile, type: 'audio' | 'video') => void;
  onOpenUserProfile?: (uid: string) => void;
  onOpenReportModal?: (targetId: string, type: 'user' | 'post') => void;
  onTipCreator?: (creatorId: string, creatorName: string, postId?: string) => void;
}

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  userId,
  onBack,
  onSelectUserToChat,
  onStartCall,
  onOpenUserProfile,
  onOpenReportModal,
  onTipCreator,
}) => {
  const { currentUser, userProfile: myProfile } = useAuth();
  const [targetUser, setTargetUser] = useState<UserProfile | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [activeTab, setActiveTab] = useState<'posts' | 'about'>('posts');
  const [userPosts, setUserPosts] = useState<Post[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [busyAction, setBusyAction] = useState(false);
  const [confirmUnfriend, setConfirmUnfriend] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Live subscription to target user's profile document
  useEffect(() => {
    setLoadingUser(true);
    setAvatarFailed(false);
    setCoverFailed(false);
    setConfirmUnfriend(false);
    setFeedback(null);

    const userRef = doc(db, 'users', userId);
    const unsub = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          setTargetUser(snap.data() as UserProfile);
        } else {
          setTargetUser(null);
        }
        setLoadingUser(false);
      },
      (err) => {
        setLoadingUser(false);
        setFeedback({ type: 'error', text: 'Could not load this profile right now. Please try again.' });
        try {
          handleFirestoreError(err, OperationType.GET, `users/${userId}`);
        } catch (handled) {
          console.warn('User profile subscription diagnostic:', handled);
        }
      }
    );

    return () => unsub();
  }, [userId]);

  // Live subscription to current user's friend requests
  useEffect(() => {
    if (!currentUser) return;
    const unsub = subscribeToFriendRequests(currentUser.uid, (snap) => {
      setFriendRequests(snap.all);
    });
    return () => unsub();
  }, [currentUser?.uid]);

  // Subscribe to posts authored by this user
  useEffect(() => {
    const unsub = subscribeToPosts((posts) => {
      setUserPosts(posts.filter((p) => p.authorId === userId));
    });
    return () => unsub();
  }, [userId]);

  useEffect(() => {
    if (feedback?.type !== 'success') return;
    const t = window.setTimeout(() => setFeedback(null), 3500);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const relationship = getRelationshipState(currentUser?.uid, userId, friendRequests);

  const handleAddFriend = async () => {
    if (!myProfile || !targetUser || busyAction) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      const res = await sendFriendRequestToUser(myProfile, targetUser);
      setFeedback({
        type: 'success',
        text:
          res.status === 'accepted'
            ? `You and ${targetUser.fullName} are now friends!`
            : `Friend request sent to ${targetUser.fullName}.`,
      });
    } catch (err) {
      console.error('Send friend request failed:', err);
      setFeedback({ type: 'error', text: 'Could not send friend request. Please try again.' });
    } finally {
      setBusyAction(false);
    }
  };

  const handleAccept = async () => {
    if (!myProfile || !relationship.request || busyAction) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      await acceptFriendRequest(relationship.request, myProfile);
      setFeedback({
        type: 'success',
        text: `You accepted ${targetUser?.fullName || 'this user'}'s friend request!`,
      });
    } catch (err) {
      console.error('Accept friend request failed:', err);
      setFeedback({ type: 'error', text: 'Could not accept friend request. Please try again.' });
    } finally {
      setBusyAction(false);
    }
  };

  const handleDecline = async () => {
    if (!relationship.request || busyAction) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      await declineFriendRequest(relationship.request.id);
      setFeedback({ type: 'success', text: 'Friend request declined.' });
    } catch (err) {
      console.error('Decline friend request failed:', err);
      setFeedback({ type: 'error', text: 'Could not decline friend request. Please try again.' });
    } finally {
      setBusyAction(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!relationship.request || busyAction) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      await cancelFriendRequest(relationship.request.id);
      setFeedback({ type: 'success', text: 'Friend request canceled.' });
    } catch (err) {
      console.error('Cancel friend request failed:', err);
      setFeedback({ type: 'error', text: 'Could not cancel request. Please try again.' });
    } finally {
      setBusyAction(false);
    }
  };

  const handleUnfriend = async () => {
    if (!relationship.request || busyAction) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      await unfriendUser(relationship.request.id);
      setConfirmUnfriend(false);
      setFeedback({
        type: 'success',
        text: `Removed ${targetUser?.fullName || 'user'} from your friends.`,
      });
    } catch (err) {
      console.error('Unfriend failed:', err);
      setFeedback({ type: 'error', text: 'Could not remove friend. Please try again.' });
    } finally {
      setBusyAction(false);
    }
  };

  if (loadingUser) {
    return (
      <div className="max-w-4xl mx-auto py-12 px-4 flex flex-col items-center justify-center gap-3 text-gray-500 dark:text-gray-400">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
        <p className="text-sm font-medium">Loading profile...</p>
      </div>
    );
  }

  if (!targetUser) {
    return (
      <div className="max-w-4xl mx-auto py-10 px-4 space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-sm font-semibold text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl p-10 text-center space-y-2">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">Profile not found</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            This user account may no longer exist or is unavailable.
          </p>
        </div>
      </div>
    );
  }

  const avatarSrc =
    !avatarFailed && targetUser.photoURL
      ? targetUser.photoURL
      : `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
          targetUser.username || targetUser.uid
        )}`;

  const statusLabel =
    targetUser.status === 'online'
      ? 'Online now'
      : targetUser.status === 'away'
      ? 'Away'
      : 'Offline';

  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-6 px-4 space-y-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-sm font-semibold text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        {onOpenReportModal && currentUser?.uid !== targetUser.uid && (
          <button
            type="button"
            onClick={() => onOpenReportModal(targetUser.uid, 'user')}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer whitespace-nowrap"
            title="Report User"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Report</span>
          </button>
        )}
      </div>

      {/* Incoming Request Banner */}
      {relationship.status === 'incoming_pending' && (
        <div className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-indigo-950 dark:text-indigo-100">
              {targetUser.fullName} sent you a friend request
            </p>
            <p className="text-xs text-indigo-700 dark:text-indigo-300 mt-0.5">
              Accept to connect as friends on CONNECT NEPAL.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busyAction}
              onClick={handleAccept}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              {busyAction ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
              <span>Accept Request</span>
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={handleDecline}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserX className="w-4 h-4" />
              <span>Decline</span>
            </button>
          </div>
        </div>
      )}

      {/* Profile Header Card */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 rounded-3xl overflow-hidden shadow-sm">
        {/* Cover Photo */}
        <div className="w-full h-44 sm:h-56 bg-gradient-to-r from-[#003893] via-indigo-600 to-[#DC143C] relative">
          {!coverFailed && targetUser.coverURL && (
            <img
              src={targetUser.coverURL}
              alt={`${targetUser.fullName} cover`}
              referrerPolicy="no-referrer"
              onError={() => setCoverFailed(true)}
              className="w-full h-full object-cover"
            />
          )}
        </div>

        {/* Profile Details */}
        <div className="px-5 sm:px-6 pb-6 relative">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-14 sm:-mt-16 mb-4">
            {/* Avatar */}
            <div className="relative inline-block w-fit">
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl overflow-hidden border-4 border-white dark:border-gray-900 shadow-lg bg-gray-100 dark:bg-gray-800">
                <img
                  src={avatarSrc}
                  alt={targetUser.fullName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-full h-full object-cover"
                />
              </div>
              <span
                title={statusLabel}
                className={`absolute bottom-2 right-2 w-4 h-4 rounded-full border-2 border-white dark:border-gray-900 ${
                  targetUser.status === 'online'
                    ? 'bg-emerald-500'
                    : targetUser.status === 'away'
                    ? 'bg-amber-500'
                    : 'bg-gray-400'
                }`}
              />
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {relationship.status === 'none' && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleAddFriend}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  {busyAction ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                  <span>Add Friend</span>
                </button>
              )}

              {relationship.status === 'outgoing_pending' && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleCancelRequest}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-gray-800 dark:text-gray-200 hover:text-rose-600 dark:hover:text-rose-400 border border-gray-200 dark:border-gray-700 text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {busyAction ? <Loader2 className="w-4 h-4 animate-spin" /> : <Clock className="w-4 h-4" />}
                  <span>Cancel Request</span>
                </button>
              )}

              {relationship.status === 'incoming_pending' && (
                <>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleAccept}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {busyAction ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                    <span>Accept</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleDecline}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-50 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <UserX className="w-4 h-4" />
                    <span>Decline</span>
                  </button>
                </>
              )}

              {relationship.status === 'friends' && !confirmUnfriend && (
                <button
                  type="button"
                  onClick={() => setConfirmUnfriend(true)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950 text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Friends</span>
                </button>
              )}

              {relationship.status === 'friends' && confirmUnfriend && (
                <div className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl px-2.5 py-1">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleUnfriend}
                    className="min-h-[36px] px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {busyAction ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserMinus className="w-3.5 h-3.5" />}
                    <span>Unfriend</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmUnfriend(false)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {/* Direct Message */}
              <button
                type="button"
                onClick={() => onSelectUserToChat(targetUser)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Message</span>
              </button>

              {/* Support / Tip Creator in NPR */}
              {onTipCreator && currentUser?.uid !== targetUser.uid && (
                <button
                  type="button"
                  onClick={() => onTipCreator(targetUser.uid, targetUser.fullName)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Coins className="w-4 h-4" />
                  <span>Support रू</span>
                </button>
              )}

              {/* Quick Audio & Video Call */}
              {onStartCall && (
                <>
                  <button
                    type="button"
                    onClick={() => onStartCall(targetUser, 'audio')}
                    className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-slate-700 dark:text-slate-200 hover:text-[#003893] dark:hover:text-blue-400 transition-colors flex items-center justify-center cursor-pointer"
                    title="Voice Call"
                    aria-label={`Voice call ${targetUser.fullName}`}
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCall(targetUser, 'video')}
                    className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-slate-700 dark:text-slate-200 hover:text-[#003893] dark:hover:text-blue-400 transition-colors flex items-center justify-center cursor-pointer"
                    title="Video Call"
                    aria-label={`Video call ${targetUser.fullName}`}
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Feedback Banner */}
          {feedback && (
            <div
              className={`mb-4 px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Dismiss message"
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Identity & Bio */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
                {targetUser.fullName}
              </h1>
              {targetUser.isVerified && <PurpleTickBadge size="sm" />}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-gray-500 dark:text-gray-400">
              <span>@{targetUser.username}</span>
              <span aria-hidden="true">&middot;</span>
              <span>{statusLabel}</span>
              {relationship.status === 'friends' && (
                <>
                  <span aria-hidden="true">&middot;</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Friends</span>
                </>
              )}
              {relationship.status === 'outgoing_pending' && (
                <>
                  <span aria-hidden="true">&middot;</span>
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">Request Pending</span>
                </>
              )}
            </div>

            {targetUser.bio && (
              <p className="text-sm text-gray-700 dark:text-gray-200 max-w-xl leading-relaxed pt-1">
                {targetUser.bio}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-gray-500 dark:text-gray-400 pt-2">
              {targetUser.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-gray-400" />
                  {targetUser.location}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-gray-400" />
                Joined{' '}
                {targetUser.createdAt
                  ? new Date(targetUser.createdAt).toLocaleDateString(undefined, {
                      month: 'short',
                      year: 'numeric',
                    })
                  : 'Recently'}
              </span>
            </div>

            {/* Stats */}
            <div className="flex items-center gap-6 pt-3 mt-2 border-t border-gray-100 dark:border-gray-800 text-sm">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-gray-900 dark:text-white tabular-nums">
                  {userPosts.length}
                </span>
                <span className="text-gray-500 dark:text-gray-400 text-xs">Posts</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-gray-900 dark:text-white tabular-nums">
                  {targetUser.followersCount || 0}
                </span>
                <span className="text-gray-500 dark:text-gray-400 text-xs">Followers</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-gray-900 dark:text-white tabular-nums">
                  {targetUser.followingCount || 0}
                </span>
                <span className="text-gray-500 dark:text-gray-400 text-xs">Following</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 dark:border-gray-800 text-xs font-bold">
        <button
          type="button"
          onClick={() => setActiveTab('posts')}
          className={`min-h-[44px] flex items-center gap-2 px-5 py-3 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'posts'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-gray-500 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Grid className="w-4 h-4" />
          <span>Posts ({userPosts.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('about')}
          className={`min-h-[44px] flex items-center gap-2 px-5 py-3 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'about'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-gray-500 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Info className="w-4 h-4" />
          <span>About</span>
        </button>
      </div>

      {/* Posts Tab */}
      {activeTab === 'posts' && (
        <div className="space-y-4">
          {userPosts.length > 0 ? (
            userPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onOpenUserProfile={onOpenUserProfile}
                onTipCreator={onTipCreator}
                onOpenReportModal={
                  onOpenReportModal ? (id, type) => onOpenReportModal(id, type) : undefined
                }
              />
            ))
          ) : (
            <div className="p-10 text-center text-sm text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-900 rounded-3xl border border-gray-200/80 dark:border-gray-800">
              {targetUser.fullName} hasn&apos;t shared any posts yet.
            </div>
          )}
        </div>
      )}

      {/* About Tab */}
      {activeTab === 'about' && (
        <div className="bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 rounded-3xl p-6 space-y-4 text-sm">
          <h2 className="font-bold text-base text-gray-900 dark:text-white">
            About {targetUser.fullName}
          </h2>
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            <div className="py-3 flex justify-between gap-4">
              <span className="text-gray-500 dark:text-gray-400">Username</span>
              <span className="font-semibold text-gray-900 dark:text-white">@{targetUser.username}</span>
            </div>
            {targetUser.bio && (
              <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                <span className="text-gray-500 dark:text-gray-400 shrink-0">Bio</span>
                <span className="text-gray-800 dark:text-gray-200 sm:text-right">{targetUser.bio}</span>
              </div>
            )}
            {targetUser.location && (
              <div className="py-3 flex justify-between gap-4">
                <span className="text-gray-500 dark:text-gray-400">Location</span>
                <span className="font-medium text-gray-900 dark:text-white">{targetUser.location}</span>
              </div>
            )}
            <div className="py-3 flex justify-between gap-4">
              <span className="text-gray-500 dark:text-gray-400">Status</span>
              <span className="font-medium text-gray-900 dark:text-white">{statusLabel}</span>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <span className="text-gray-500 dark:text-gray-400">Member Since</span>
              <span className="font-medium text-gray-900 dark:text-white">
                {targetUser.createdAt
                  ? new Date(targetUser.createdAt).toLocaleDateString(undefined, {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })
                  : 'Recently'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
