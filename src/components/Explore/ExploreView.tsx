import React, { useState, useEffect } from 'react';
import {
  Search,
  TrendingUp,
  Users,
  MessageSquare,
  UserPlus,
  UserCheck,
  UserX,
  Clock,
  Eye,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { listAvailableUsers, searchUsers } from '../../services/userService';
import {
  subscribeToFriendRequests,
  getRelationshipState,
  sendFriendRequestToUser,
  acceptFriendRequest,
  declineFriendRequest,
  cancelFriendRequest,
  FriendRequestsSnapshot,
} from '../../services/friendService';
import { AdCampaign, FriendRequest, UserProfile } from '../../types';
import { PurpleTickBadge } from '../Verification/PurpleTickBadge';
import { SponsoredBannerAd } from '../Ads/SponsoredBannerAd';
import { GoogleAdSenseUnit } from '../Ads/GoogleAdSenseUnit';

interface ExploreViewProps {
  onSelectUserToChat: (user: UserProfile) => void;
  onOpenUserProfile: (userId: string) => void;
  bannerAd?: AdCampaign;
  alreadyEarnedToday?: boolean;
  onWatchRewardedAd?: (ad: AdCampaign) => void;
}

const TRENDING_TOPICS = [
  { tag: '#TechInnovation', posts: '14.2K', category: 'Technology' },
  { tag: '#ConnectNepalLaunch', posts: '8.9K', category: 'Trending' },
  { tag: '#WebRTCStreaming', posts: '5.1K', category: 'Development' },
  { tag: '#DesignSystems', posts: '3.4K', category: 'UI/UX' },
  { tag: '#GlobalNetworking', posts: '12.8K', category: 'Community' },
  { tag: '#NextGenMessaging', posts: '7.6K', category: 'Social' },
];

export const ExploreView: React.FC<ExploreViewProps> = ({
  onSelectUserToChat,
  onOpenUserProfile,
  bannerAd,
  alreadyEarnedToday,
  onWatchRewardedAd,
}) => {
  const { currentUser, userProfile } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [suggestedUsers, setSuggestedUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [friendSnap, setFriendSnap] = useState<FriendRequestsSnapshot>({
    all: [],
    incomingPending: [],
    outgoingPending: [],
    accepted: [],
  });
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Load real users from Firestore (all available users when search is empty)
  useEffect(() => {
    let cancelled = false;
    setLoadingUsers(true);
    const fetcher = searchTerm.trim()
      ? searchUsers(searchTerm, 30)
      : listAvailableUsers(40);

    fetcher
      .then((users) => {
        if (cancelled) return;
        setSuggestedUsers(users.filter((u) => u.uid !== currentUser?.uid));
      })
      .finally(() => {
        if (!cancelled) setLoadingUsers(false);
      });

    return () => {
      cancelled = true;
    };
  }, [searchTerm, currentUser?.uid]);

  // Live friend requests & accepted connections
  useEffect(() => {
    if (!currentUser) return;
    const unsub = subscribeToFriendRequests(currentUser.uid, (snap) => {
      setFriendSnap(snap);
    });
    return () => unsub();
  }, [currentUser?.uid]);

  useEffect(() => {
    if (feedback?.type !== 'success') return;
    const t = window.setTimeout(() => setFeedback(null), 3200);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const handleSendRequest = async (targetUser: UserProfile) => {
    if (!userProfile || busyUid) return;
    setBusyUid(targetUser.uid);
    setFeedback(null);
    try {
      const res = await sendFriendRequestToUser(userProfile, targetUser);
      setFeedback({
        type: 'success',
        text:
          res.status === 'accepted'
            ? `You and ${targetUser.fullName} are now friends!`
            : `Friend request sent to ${targetUser.fullName}.`,
      });
    } catch (err) {
      console.error('Send friend request error:', err);
      setFeedback({ type: 'error', text: 'Could not send friend request.' });
    } finally {
      setBusyUid(null);
    }
  };

  const handleAccept = async (req: FriendRequest, displayName?: string) => {
    if (!userProfile || busyUid) return;
    setBusyUid(req.fromUserId);
    setFeedback(null);
    try {
      await acceptFriendRequest(req, userProfile);
      setFeedback({
        type: 'success',
        text: `Accepted ${displayName || req.fromUserName}'s friend request!`,
      });
    } catch (err) {
      console.error('Accept request error:', err);
      setFeedback({ type: 'error', text: 'Could not accept friend request.' });
    } finally {
      setBusyUid(null);
    }
  };

  const handleDecline = async (req: FriendRequest) => {
    if (busyUid) return;
    setBusyUid(req.fromUserId);
    setFeedback(null);
    try {
      await declineFriendRequest(req.id);
      setFeedback({ type: 'success', text: 'Friend request declined.' });
    } catch (err) {
      console.error('Decline request error:', err);
      setFeedback({ type: 'error', text: 'Could not decline friend request.' });
    } finally {
      setBusyUid(null);
    }
  };

  const handleCancel = async (req: FriendRequest) => {
    if (busyUid) return;
    setBusyUid(req.toUserId);
    setFeedback(null);
    try {
      await cancelFriendRequest(req.id);
      setFeedback({ type: 'success', text: 'Friend request canceled.' });
    } catch (err) {
      console.error('Cancel request error:', err);
      setFeedback({ type: 'error', text: 'Could not cancel friend request.' });
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-6 px-4 space-y-6">
      {/* Header & Search */}
      <div className="bg-gradient-to-r from-[#003893] via-indigo-600 to-[#DC143C] rounded-3xl p-6 sm:p-8 text-white shadow-lg">
        <h2 className="text-2xl sm:text-3xl font-black tracking-tight">Explore CONNECT NEPAL</h2>
        <p className="text-xs sm:text-sm text-indigo-100 mt-1 max-w-xl">
          Find people, view full profiles, send friend requests, and grow your circle across Nepal.
        </p>

        <div className="mt-6 relative max-w-md">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/75" />
          <input
            type="text"
            placeholder="Search people by name or @username..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-11 pr-4 py-3 bg-white/15 backdrop-blur-md border border-white/25 rounded-2xl text-xs sm:text-sm text-white placeholder-white/75 focus:outline-none focus:ring-2 focus:ring-white/50"
          />
        </div>
      </div>

      {/* Google AdSense Banner Unit (renders when VITE_ADSENSE_* is configured) */}
      <GoogleAdSenseUnit placement="banner" />

      {/* Sponsored Partner Banner */}
      {bannerAd && (
        <SponsoredBannerAd
          ad={bannerAd}
          alreadyEarnedToday={alreadyEarnedToday}
          onWatchRewardedAd={onWatchRewardedAd}
        />
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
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
            aria-label="Dismiss notification"
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Pending Incoming Friend Requests Section */}
      {friendSnap.incomingPending.length > 0 && (
        <div className="bg-white dark:bg-gray-900 border border-indigo-200 dark:border-indigo-900/70 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <h3 className="font-bold text-base text-gray-900 dark:text-white">
                Friend Requests ({friendSnap.incomingPending.length})
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {friendSnap.incomingPending.map((req) => {
              const matchedUser = suggestedUsers.find((u) => u.uid === req.fromUserId);
              const name = matchedUser?.fullName || req.fromUserName || 'User';
              const username = matchedUser?.username || req.fromUserUsername || req.fromUserId.slice(0, 8);
              const photo =
                matchedUser?.photoURL ||
                req.fromUserPhoto ||
                `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(username)}`;
              const isBusy = busyUid === req.fromUserId;

              return (
                <div
                  key={req.id}
                  className="p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/60 flex flex-col gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenUserProfile(req.fromUserId)}
                    className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                  >
                    <img
                      src={photo}
                      alt={name}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-2xl object-cover border border-gray-200 dark:border-gray-700 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                        {name}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 truncate">@{username}</p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAccept(req, name)}
                      className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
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
                      onClick={() => handleDecline(req)}
                      className="min-h-[40px] px-3 py-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>Decline</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(req.fromUserId)}
                      className="min-h-[40px] min-w-[40px] p-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:text-indigo-600 flex items-center justify-center cursor-pointer"
                      title="View Profile"
                      aria-label={`View ${name}'s profile`}
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* People You May Know */}
      <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-3xl p-5 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-500" />
            <h3 className="font-bold text-base text-gray-900 dark:text-white">People You May Know</h3>
          </div>
          <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
            {suggestedUsers.length} people
          </span>
        </div>

        {loadingUsers ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-gray-500 dark:text-gray-400">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
            <span>Finding people...</span>
          </div>
        ) : suggestedUsers.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
            {searchTerm.trim()
              ? `No users found matching "${searchTerm}".`
              : 'No other users registered yet.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {suggestedUsers.map((user) => {
              const rel = getRelationshipState(currentUser?.uid, user.uid, friendSnap.all);
              const isBusy = busyUid === user.uid;

              return (
                <div
                  key={user.uid}
                  className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700/60 flex flex-col gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenUserProfile(user.uid)}
                    className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                  >
                    <div className="relative shrink-0">
                      <img
                        src={
                          user.photoURL ||
                          `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                            user.username || user.uid
                          )}`
                        }
                        alt={user.fullName}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-2xl object-cover border border-gray-200 dark:border-gray-700"
                      />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-gray-800 ${
                          user.status === 'online' ? 'bg-emerald-500' : 'bg-gray-400'
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-bold text-sm text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                        <span className="truncate">{user.fullName}</span>
                        {user.isVerified && <PurpleTickBadge size="xs" />}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 truncate">@{user.username}</p>
                      {user.bio && (
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 line-clamp-1 mt-0.5">
                          {user.bio}
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    {rel.status === 'none' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSendRequest(user)}
                        className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <UserPlus className="w-3.5 h-3.5" />
                        )}
                        <span>Add Friend</span>
                      </button>
                    )}

                    {rel.status === 'outgoing_pending' && rel.request && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCancel(rel.request!)}
                        className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        title="Click to cancel pending request"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>Requested</span>
                      </button>
                    )}

                    {rel.status === 'incoming_pending' && rel.request && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAccept(rel.request!, user.fullName)}
                          className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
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
                          onClick={() => handleDecline(rel.request!)}
                          className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-gray-200 dark:bg-gray-700 hover:bg-rose-100 hover:text-rose-600 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center justify-center cursor-pointer"
                          title="Decline Request"
                        >
                          <UserX className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}

                    {rel.status === 'friends' && (
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile(user.uid)}
                        className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Friends</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(user.uid)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-indigo-400 text-gray-700 dark:text-gray-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      title="View Profile"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Profile</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectUserToChat(user)}
                      className="min-h-[40px] min-w-[40px] p-2 rounded-xl bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-indigo-50 hover:text-indigo-600 transition-colors flex items-center justify-center cursor-pointer"
                      title="Direct Message"
                      aria-label={`Message ${user.fullName}`}
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Trending Topics Grid */}
      <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-3xl p-5 sm:p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-5 h-5 text-indigo-500" />
          <h3 className="font-bold text-base text-gray-900 dark:text-white">Trending Topics</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TRENDING_TOPICS.map((topic) => (
            <div
              key={topic.tag}
              className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700/60 hover:border-indigo-500/40 transition-colors cursor-pointer group"
            >
              <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                {topic.category}
              </span>
              <p className="font-bold text-sm text-gray-900 dark:text-white group-hover:text-indigo-600 transition-colors mt-0.5">
                {topic.tag}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 tabular-nums">
                {topic.posts} posts
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
