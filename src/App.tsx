import React, { useState, useEffect, useRef, useCallback } from 'react';
import { PhoneIncoming, Bell, X, Download, WifiOff, Smartphone } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RadioProvider } from './context/RadioContext';
import { usePWAInstall, useOnlineStatus } from './hooks/usePWAInstall';
import { testConnection } from './firebase/config';
import { subscribeToIncomingCalls, startCall } from './services/callService';
import { getOrCreateDirectChat } from './services/chatService';
import { subscribeToNotifications, markNotificationAsRead } from './services/notificationService';
import { subscribeToFriendRequests } from './services/friendService';
import { subscribeToActiveAds, getTodayAdRewardStats } from './services/adService';
import { subscribeToCreatorTransactions } from './services/monetizationService';
import { subscribeToSharedWithMeLocations } from './services/locationService';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  dispatchBackgroundNotification,
  getBrowserNotificationPermission,
  registerFcmPushNotifications,
  subscribeToForegroundFcmMessages,
} from './services/fcmService';
import { soundManager } from './utils/sound';
import { AdCampaign, CallSession, CreatorTransaction, UserProfile, Story, NotificationItem } from './types';

// Components
import { Navbar } from './components/Navbar';
import { Sidebar, MobileBottomNav } from './components/Navigation';
import { AuthModal } from './components/AuthModal';
import { ChatView } from './components/Chat/ChatView';
import { FeedView } from './components/Feed/FeedView';
import { ExploreView } from './components/Explore/ExploreView';
import { CallsView } from './components/Calls/CallsView';
import { ProfileView, ProfileSubTab } from './components/Profile/ProfileView';
import { UserProfileView } from './components/Profile/UserProfileView';
import { CallModal } from './components/Call/CallModal';
import { CreatePostModal } from './components/Feed/CreatePostModal';
import { StoryCreatorModal } from './components/Stories/StoryCreatorModal';
import { StoryViewer } from './components/Stories/StoryViewer';
import { AdminDashboardModal } from './components/Admin/AdminDashboardModal';
import { ReportModal } from './components/ReportModal';
import { InstallPromptModal } from './components/InstallPromptModal';
import { AppUpdateModal } from './components/AppUpdateModal';
import { BuyPurpleTickModal } from './components/Verification/BuyPurpleTickModal';
import { NepaliCalendarView } from './components/Calendar/NepaliCalendarView';
import { MonetizationView } from './components/Monetization/MonetizationView';
import { TipCreatorModal } from './components/Monetization/TipCreatorModal';
import { RewardedAdModal } from './components/Ads/RewardedAdModal';
import { NepalNewsView } from './components/News/NepalNewsView';
import { LiveLocationView } from './components/Location/LiveLocationView';
import { ELibraryView } from './components/Library/ELibraryView';
import { RadioView } from './components/Radio/RadioView';
import { RadioMiniPlayer } from './components/Radio/RadioMiniPlayer';
import { LiveTvView } from './components/TV/LiveTvView';
import { AiChatView } from './components/AI/AiChatView';
import { AiSidePanel } from './components/AI/AiSidePanel';
import { ImageGeneratorView } from './components/AI/ImageGeneratorView';
import { ConnectNepalLogo, NepalFlagIcon } from './components/BrandLogo';

interface LivePushToast {
  id: string;
  title: string;
  body: string;
  type: NotificationItem['type'];
  senderPhotoURL?: string;
  link?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('CONNECT NEPAL runtime error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090D16] text-white flex flex-col items-center justify-center p-6 text-center">
          <ConnectNepalLogo size="xl" />
          <h1 className="mt-5 text-xl font-extrabold tracking-tight">Something went wrong</h1>
          <p className="mt-2 text-sm text-slate-400 max-w-md">
            An unexpected screen error occurred. Reloading the app usually fixes it right away.
          </p>
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition-colors cursor-pointer"
            >
              Reload App
            </button>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false })}
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-bold transition-colors cursor-pointer"
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function MainApp() {
  const { currentUser, userProfile, loading, profileSyncError, retryProfileSync } = useAuth();

  // Navigation tab: 'home' | 'chats' | 'calendar' | 'monetization' | 'explore' | 'calls' | 'profile'
  const [activeTab, setActiveTabState] = useState('home');
  const [darkMode, setDarkMode] = useState(true);

  // Viewing another user's profile + own profile sub-tab
  const [viewingUserId, setViewingUserId] = useState<string | null>(null);
  const [profileSubTab, setProfileSubTab] = useState<ProfileSubTab>('posts');
  const [pendingFriendRequestsCount, setPendingFriendRequestsCount] = useState(0);

  // Direct chat selection from search or explore
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [locationRecipientId, setLocationRecipientId] = useState<string | null>(null);
  const [activeLocationSharesCount, setActiveLocationSharesCount] = useState(0);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [aiSideOpen, setAiSideOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth >= 1280
  );

  const setActiveTab = useCallback((tab: string) => {
    setViewingUserId(null);
    setActiveTabState(tab);
  }, []);

  const handleOpenLiveLocation = useCallback((targetUserId?: string) => {
    setViewingUserId(null);
    setLocationRecipientId(targetUserId || null);
    setActiveTabState('location');
  }, []);

  const handleOpenUserProfile = useCallback(
    (userId: string) => {
      if (!userId) return;
      if (currentUser && userId === currentUser.uid) {
        setViewingUserId(null);
        setProfileSubTab('posts');
        setActiveTabState('profile');
      } else {
        setViewingUserId(userId);
      }
    },
    [currentUser?.uid]
  );

  const handleOpenFriendRequests = useCallback(() => {
    setViewingUserId(null);
    setProfileSubTab('requests');
    setActiveTabState('profile');
  }, []);

  // Calling state
  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [activeCallId, setActiveCallId] = useState<string | null>(null);

  // Live foreground push toast
  const [pushToast, setPushToast] = useState<LivePushToast | null>(null);
  const pushToastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const notificationsInitializedRef = useRef(false);

  // Refs to read latest tab/chat inside real-time listeners without re-subscribing
  const activeTabRef = useRef(activeTab);
  const selectedChatIdRef = useRef(selectedChatId);
  const userProfileRef = useRef(userProfile);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    selectedChatIdRef.current = selectedChatId;
  }, [selectedChatId]);

  useEffect(() => {
    userProfileRef.current = userProfile;
  }, [userProfile]);

  // Modals state
  const [showCreatePost, setShowCreatePost] = useState(false);
  const [showCreateStory, setShowCreateStory] = useState(false);
  const [viewingStoryData, setViewingStoryData] = useState<{ stories: Story[]; index: number } | null>(null);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [showBuyVerificationModal, setShowBuyVerificationModal] = useState(false);
  const [reportingTarget, setReportingTarget] = useState<{ id: string; type: 'post' | 'user' | 'message' } | null>(null);
  const [tipTarget, setTipTarget] = useState<{
    creatorId: string;
    creatorName: string;
    postId?: string;
  } | null>(null);
  const [activeAds, setActiveAds] = useState<AdCampaign[]>([]);
  const [myTransactions, setMyTransactions] = useState<CreatorTransaction[]>([]);
  const [watchingAd, setWatchingAd] = useState<AdCampaign | null>(null);

  const handleTipCreator = useCallback(
    (creatorId: string, creatorName: string, postId?: string) => {
      setTipTarget({ creatorId, creatorName, postId });
    },
    []
  );

  const handleWatchRewardedAd = useCallback((ad: AdCampaign) => {
    setWatchingAd(ad);
  }, []);

  // PWA & Offline status
  const { isInstallable, isInstalled, isAndroid, promptInstall } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [dismissedInstallBanner, setDismissedInstallBanner] = useState(false);

  // Memoized CallModal handlers so Firestore call subscription never resets on re-render
  // and accepting an incoming call promotes it to activeCallId before status flips from 'ringing' to 'accepted'.
  const handleAcceptIncomingCall = useCallback((callId: string) => {
    setActiveCallId(callId);
  }, []);

  const handleCloseCall = useCallback(() => {
    setIncomingCall(null);
    setActiveCallId(null);
  }, []);

  // Dark mode effect
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  // Google Maps Platform quota exceeded listener
  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Initial Firestore connection test
  useEffect(() => {
    testConnection().then((connected) => {
      if (connected) {
        console.log('CONNECT NEPAL: Firestore connected successfully.');
      }
    });
  }, []);

  const showForegroundToast = (toast: LivePushToast) => {
    setPushToast(toast);
    if (pushToastTimeoutRef.current) {
      clearTimeout(pushToastTimeoutRef.current);
    }
    pushToastTimeoutRef.current = setTimeout(() => {
      setPushToast(null);
    }, 5500);
  };

  const handleOpenNotificationLink = (link?: string, type?: string, notifId?: string) => {
    if (notifId) {
      markNotificationAsRead(notifId);
    }
    setPushToast(null);

    if (link && link.startsWith('/chat/')) {
      const chatId = link.replace('/chat/', '');
      setSelectedChatId(chatId);
      setActiveTab('chats');
      return;
    }
    if (link === '/monetization') {
      setActiveTab('monetization');
      return;
    }
    if (link === '/calendar') {
      setActiveTab('calendar');
      return;
    }
    if (link === '/location') {
      setActiveTab('location');
      return;
    }
    if (link === '/library') {
      setActiveTab('library');
      return;
    }
    if (link === '/radio') {
      setActiveTab('radio');
      return;
    }
    if (link === '/tv') {
      setActiveTab('tv');
      return;
    }
    if (link === '/ai') {
      setActiveTab('ai');
      return;
    }
    if (link === '/images') {
      setActiveTab('images');
      return;
    }
    if (link === '/friends' || (type === 'friend_request' && !link?.startsWith('/profile/'))) {
      handleOpenFriendRequests();
      return;
    }
    if (link && link.startsWith('/profile/')) {
      const uid = link.replace('/profile/', '');
      handleOpenUserProfile(uid);
      return;
    }
    if (type === 'call' || (link && link.startsWith('/call/'))) {
      setActiveTab('calls');
      return;
    }
    if (type === 'story_reaction' || (link && link.startsWith('/stories/'))) {
      setActiveTab('home');
      return;
    }
  };

  // Subscribe to pending friend requests count for live badges
  useEffect(() => {
    if (!currentUser) {
      setPendingFriendRequestsCount(0);
      return;
    }
    const unsub = subscribeToFriendRequests(currentUser.uid, (snap) => {
      setPendingFriendRequestsCount(snap.incomingPending.length);
    });
    return () => unsub();
  }, [currentUser?.uid]);

  // Subscribe to live active ads & user's ad reward history
  useEffect(() => {
    if (!currentUser) {
      setActiveAds([]);
      setMyTransactions([]);
      return;
    }
    const unsubAds = subscribeToActiveAds(setActiveAds);
    const unsubTxns = subscribeToCreatorTransactions(currentUser.uid, (snap) => {
      setMyTransactions(snap.all);
    });
    const unsubLocations = subscribeToSharedWithMeLocations(currentUser.uid, (shares) => {
      setActiveLocationSharesCount(shares.length);
    });
    return () => {
      unsubAds();
      unsubTxns();
      unsubLocations();
    };
  }, [currentUser?.uid]);

  const adRewardStats = getTodayAdRewardStats(myTransactions);
  const bannerAdForPatro =
    activeAds.find((a) => a.placement === 'banner') || activeAds[0];
  const bannerAdForExplore =
    activeAds.find((a) => a.placement === 'rewarded') ||
    activeAds[1] ||
    activeAds[0];

  // Auto-sync FCM token if browser permission is already granted
  useEffect(() => {
    if (!currentUser) return;
    const permission = getBrowserNotificationPermission();
    const prefs = userProfileRef.current?.notificationSettings || DEFAULT_NOTIFICATION_SETTINGS;
    if (permission === 'granted' && prefs.pushEnabled !== false) {
      registerFcmPushNotifications(currentUser.uid, prefs).catch(() => {});
    }
  }, [currentUser?.uid]);

  // Listen for FCM foreground messages & Service Worker notification click routing
  useEffect(() => {
    if (!currentUser) return;

    const unsubscribeFcm = subscribeToForegroundFcmMessages((payload) => {
      const data = payload.data || {};
      const title = payload.notification?.title || data.title || 'CONNECT NEPAL';
      const body = payload.notification?.body || data.body || 'You have a new update';
      const type = (data.type as NotificationItem['type']) || 'message';

      if (document.hidden || !document.hasFocus()) {
        dispatchBackgroundNotification({
          title,
          body,
          icon: payload.notification?.icon || data.senderPhotoURL || '/pwa-192x192.png',
          tag: data.tag || `fcm-${Date.now()}`,
          requireInteraction: type === 'call',
          data,
        });
      } else {
        showForegroundToast({
          id: `fcm-${Date.now()}`,
          title,
          body,
          type,
          senderPhotoURL: data.senderPhotoURL,
          link: data.link || (data.chatId ? `/chat/${data.chatId}` : undefined),
        });
        soundManager.playMessageChime();
      }
    });

    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'FCM_NOTIFICATION_CLICK') {
        const payload = event.data.payload || {};
        const link = payload.url || (payload.chatId ? `/chat/${payload.chatId}` : undefined);
        handleOpenNotificationLink(link, payload.type);
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      unsubscribeFcm();
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, [currentUser?.uid]);

  // Real-time background & foreground push notification dispatcher for messages, calls & story reactions
  useEffect(() => {
    if (!currentUser) {
      seenNotificationIdsRef.current.clear();
      notificationsInitializedRef.current = false;
      return;
    }

    const unsubscribe = subscribeToNotifications(currentUser.uid, (items) => {
      if (!notificationsInitializedRef.current) {
        items.forEach((n) => seenNotificationIdsRef.current.add(n.id));
        notificationsInitializedRef.current = true;
        return;
      }

      const prefs = userProfileRef.current?.notificationSettings || DEFAULT_NOTIFICATION_SETTINGS;

      items.forEach((notif) => {
        if (seenNotificationIdsRef.current.has(notif.id)) return;
        seenNotificationIdsRef.current.add(notif.id);
        if (notif.isRead) return;

        // Check per-category notification preferences
        if (notif.type === 'message' && !prefs.messages) return;
        if ((notif.type === 'call' || notif.type === 'missed_call') && !prefs.calls) return;
        if (notif.type === 'story_reaction' && !prefs.stories) return;

        const isBackground = document.hidden || !document.hasFocus();
        const linkedChatId = notif.link?.startsWith('/chat/') ? notif.link.replace('/chat/', '') : null;

        if (isBackground && prefs.pushEnabled !== false) {
          dispatchBackgroundNotification({
            title: notif.title,
            body: notif.body,
            icon: notif.senderPhotoURL || '/pwa-192x192.png',
            tag: notif.type === 'call' ? `call-${notif.id}` : `notif-${linkedChatId || notif.id}`,
            requireInteraction: notif.type === 'call',
            vibrate: notif.type === 'call' ? [300, 150, 300, 150, 300] : [120, 60, 120],
            data: {
              url: notif.link || '/',
              type: notif.type,
              chatId: linkedChatId || '',
            },
          });
          return;
        }

        // Foreground: skip toast if user is already viewing the exact chat
        const isViewingSameChat =
          notif.type === 'message' &&
          activeTabRef.current === 'chats' &&
          linkedChatId &&
          selectedChatIdRef.current === linkedChatId;

        if (!isViewingSameChat && notif.type !== 'call') {
          showForegroundToast({
            id: notif.id,
            title: notif.title,
            body: notif.body,
            type: notif.type,
            senderPhotoURL: notif.senderPhotoURL,
            link: notif.link,
          });
          soundManager.playMessageChime();
        }
      });
    });

    return () => unsubscribe();
  }, [currentUser?.uid]);

  // Listen for incoming calls (and push OS notification if app is backgrounded)
  useEffect(() => {
    if (!currentUser) return;
    const unsubscribe = subscribeToIncomingCalls(currentUser.uid, (call) => {
      setIncomingCall(call);
      if (call && (document.hidden || !document.hasFocus())) {
        const prefs = userProfileRef.current?.notificationSettings || DEFAULT_NOTIFICATION_SETTINGS;
        if (prefs.pushEnabled !== false && prefs.calls !== false) {
          dispatchBackgroundNotification({
            title: `Incoming ${call.type === 'video' ? 'Video' : 'Voice'} Call`,
            body: `${call.callerName} is calling you on CONNECT NEPAL`,
            icon: call.callerPhotoURL || '/pwa-192x192.png',
            tag: `call-${call.id}`,
            requireInteraction: true,
            vibrate: [300, 150, 300, 150, 300],
            data: { type: 'call', callId: call.id, url: `/call/${call.id}` },
          });
        }
      }
    });
    return () => unsubscribe();
  }, [currentUser]);

  // Initiate an outgoing call
  const handleStartCall = async (targetUser: UserProfile, type: 'audio' | 'video') => {
    if (!currentUser || !userProfile) return;
    try {
      const callId = await startCall({
        callerId: currentUser.uid,
        callerName: userProfile.fullName || userProfile.username,
        callerPhotoURL: userProfile.photoURL,
        receiverId: targetUser.uid,
        receiverName: targetUser.fullName || targetUser.username,
        receiverPhotoURL: targetUser.photoURL,
        type,
      });

      setActiveCallId(callId);
    } catch (err: any) {
      console.error('Failed to initiate call:', err);
      showForegroundToast({
        id: `call-err-${Date.now()}`,
        title: 'Call Failed',
        body: err.message || 'Could not start call. Please check your connection.',
        type: 'call',
      });
    }
  };

  // Open direct chat with user
  const handleSelectUserToChat = async (targetUser: UserProfile) => {
    if (!currentUser) return;
    try {
      const chatId = await getOrCreateDirectChat(currentUser.uid, targetUser.uid);
      setSelectedChatId(chatId);
      setActiveTab('chats');
    } catch (err) {
      console.error('Failed to open chat:', err);
    }
  };

  // Loading state
  if (loading) {
    return (
      <div className="fixed inset-0 bg-[#090D16] flex flex-col items-center justify-center p-4">
        <ConnectNepalLogo size="xl" />
        <h1 className="mt-4 text-2xl font-extrabold text-white tracking-tight">
          CONNECT <span className="bg-gradient-to-r from-blue-400 to-rose-400 bg-clip-text text-transparent">NEPAL</span>{' '}
          <span className="font-mono text-base text-rose-400">2.0</span>
        </h1>
        <p className="text-xs text-slate-400 mt-1.5">Nepali Patro · Creator Monetization · HD Messenger</p>
        <div className="mt-6 flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
          <NepalFlagIcon className="w-3.5 h-3.5" />
          <span>Developed by Nepali Developer</span>
        </div>
      </div>
    );
  }

  // Not logged in -> Show Authentication Modal
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#090D16] flex items-center justify-center">
        <AuthModal />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FC] dark:bg-[#090D16] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Live Foreground Push Notification Toast */}
      {pushToast && (
        <div className="fixed top-20 right-4 z-[60] max-w-sm w-[calc(100vw-2rem)] bg-white dark:bg-gray-900 border border-indigo-200 dark:border-indigo-800/80 rounded-2xl shadow-2xl shadow-indigo-500/20 p-3.5 flex items-start gap-3 animate-bounce">
          <div className="shrink-0">
            {pushToast.senderPhotoURL ? (
              <img
                src={pushToast.senderPhotoURL}
                alt=""
                className="w-10 h-10 rounded-full object-cover ring-2 ring-indigo-500/40"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-600 text-white flex items-center justify-center">
                {pushToast.type === 'call' ? (
                  <PhoneIncoming className="w-5 h-5" />
                ) : (
                  <Bell className="w-5 h-5" />
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleOpenNotificationLink(pushToast.link, pushToast.type, pushToast.id)}
            className="flex-1 min-w-0 text-left cursor-pointer"
          >
            <p className="text-xs font-extrabold text-gray-900 dark:text-white truncate">
              {pushToast.title}
            </p>
            <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2 mt-0.5">
              {pushToast.body}
            </p>
            <span className="inline-block text-[10px] font-bold text-indigo-600 dark:text-indigo-400 mt-1">
              Tap to view &rarr;
            </span>
          </button>
          <button
            type="button"
            onClick={() => setPushToast(null)}
            className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Google Maps Platform Quota Notice */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        onOpenCreatePost={() => setShowCreatePost(true)}
        onOpenCreateStory={() => setShowCreateStory(true)}
        onSelectUserToChat={handleSelectUserToChat}
        onOpenAdmin={() => setShowAdminModal(true)}
        onOpenInstall={() => setShowInstallModal(true)}
        onOpenBuyPurpleTick={() => setShowBuyVerificationModal(true)}
        onOpenUserProfile={handleOpenUserProfile}
        onOpenFriendRequests={handleOpenFriendRequests}
        pendingFriendRequestsCount={pendingFriendRequestsCount}
        aiSideOpen={aiSideOpen}
        onToggleAiSide={() => {
          if (activeTab === 'ai') {
            setActiveTab('home');
            setAiSideOpen(true);
          } else {
            setAiSideOpen((v) => !v);
          }
        }}
      />

      {/* Profile Sync Warning Banner */}
      {profileSyncError && (
        <div
          role="alert"
          className="w-full bg-rose-600 text-white px-4 py-2 text-xs font-bold flex items-center justify-center gap-3 shadow-sm z-30"
        >
          <span>{profileSyncError}</span>
          <button
            type="button"
            onClick={() => void retryProfileSync()}
            className="px-2.5 py-1 rounded-lg bg-white text-rose-700 hover:bg-rose-50 font-extrabold transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Offline Indicator Banner */}
      {!isOnline && (
        <div
          role="status"
          className="w-full bg-amber-500 text-gray-950 px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 shadow-sm z-30"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Offline Mode — Cached content is available. Reconnecting automatically when online.</span>
        </div>
      )}

      {/* One-Tap Android / PWA Install Banner */}
      {isInstallable && !isInstalled && !dismissedInstallBanner && (
        <div className="w-full bg-gradient-to-r from-[#003893] via-indigo-700 to-[#DC143C] text-white px-4 py-2.5 shadow-md z-30">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold truncate">
                  {isAndroid ? 'Install CONNECT NEPAL Android App' : 'Install CONNECT NEPAL App'}
                </p>
                <p className="text-[11px] text-white/85 truncate">
                  Full-screen app experience, instant HD calls & offline support
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  const accepted = await promptInstall();
                  if (!accepted) {
                    setShowInstallModal(true);
                  }
                }}
                className="px-3.5 py-1.5 min-h-[36px] rounded-xl bg-white text-indigo-900 hover:bg-gray-100 text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install</span>
              </button>
              <button
                type="button"
                onClick={() => setDismissedInstallBanner(true)}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                aria-label="Dismiss install banner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Body */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto pb-16 lg:pb-0">
        {/* Desktop Left Sidebar */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          pendingFriendRequestsCount={pendingFriendRequestsCount}
          activeLocationSharesCount={activeLocationSharesCount}
          onOpenAdmin={() => setShowAdminModal(true)}
          onOpenInstall={() => setShowInstallModal(true)}
          onOpenBuyPurpleTick={() => setShowBuyVerificationModal(true)}
        />

        {/* Dynamic Center Stage Content */}
        <main className="flex-1 min-w-0 overflow-y-auto">
          {viewingUserId ? (
            <UserProfileView
              userId={viewingUserId}
              onBack={() => setViewingUserId(null)}
              onSelectUserToChat={handleSelectUserToChat}
              onStartCall={handleStartCall}
              onOpenUserProfile={handleOpenUserProfile}
              onOpenReportModal={(id, type) => setReportingTarget({ id, type })}
              onTipCreator={handleTipCreator}
            />
          ) : (
            <>
              {activeTab === 'home' && (
                <FeedView
                  onOpenCreatePost={() => setShowCreatePost(true)}
                  onOpenCreateStory={() => setShowCreateStory(true)}
                  onSelectStory={(stories, index) => setViewingStoryData({ stories, index })}
                  onOpenReportModal={(id, type) => setReportingTarget({ id, type })}
                  onOpenUserProfile={handleOpenUserProfile}
                  onNavigateTab={setActiveTab}
                  onTipCreator={handleTipCreator}
                  activeAds={activeAds}
                  claimedAdIdsToday={adRewardStats.claimedAdIdsToday}
                  onWatchRewardedAd={handleWatchRewardedAd}
                />
              )}

              {activeTab === 'ai' && (
                <AiChatView
                  aiSideOpen={aiSideOpen}
                  onToggleAiSide={() => setAiSideOpen((v) => !v)}
                  onOpenImageStudio={() => setActiveTab('images')}
                />
              )}

              {activeTab === 'images' && (
                <ImageGeneratorView
                  onOpenAiChat={() => setActiveTab('ai')}
                />
              )}

              {activeTab === 'news' && (
                <NepalNewsView
                  bannerAd={bannerAdForPatro}
                  alreadyEarnedToday={Boolean(
                    bannerAdForPatro && adRewardStats.claimedAdIdsToday.has(bannerAdForPatro.id)
                  )}
                  onWatchRewardedAd={handleWatchRewardedAd}
                />
              )}

              {activeTab === 'library' && (
                <ELibraryView
                  bannerAd={bannerAdForPatro}
                  alreadyEarnedToday={Boolean(
                    bannerAdForPatro && adRewardStats.claimedAdIdsToday.has(bannerAdForPatro.id)
                  )}
                  onWatchRewardedAd={handleWatchRewardedAd}
                />
              )}

              {activeTab === 'tv' && (
                <LiveTvView
                  bannerAd={bannerAdForPatro}
                  alreadyEarnedToday={Boolean(
                    bannerAdForPatro && adRewardStats.claimedAdIdsToday.has(bannerAdForPatro.id)
                  )}
                  onWatchRewardedAd={handleWatchRewardedAd}
                />
              )}

              {activeTab === 'radio' && (
                <RadioView
                  bannerAd={bannerAdForPatro}
                  alreadyEarnedToday={Boolean(
                    bannerAdForPatro && adRewardStats.claimedAdIdsToday.has(bannerAdForPatro.id)
                  )}
                  onWatchRewardedAd={handleWatchRewardedAd}
                />
              )}

              {activeTab === 'location' && (
                <LiveLocationView
                  preselectedRecipientId={locationRecipientId}
                  onSelectUserToChat={handleSelectUserToChat}
                  onOpenUserProfile={handleOpenUserProfile}
                />
              )}

              {activeTab === 'chats' && (
                <ChatView
                  initialChatId={selectedChatId}
                  onStartCall={handleStartCall}
                  onOpenUserProfile={handleOpenUserProfile}
                  onShareLiveLocation={(targetUser) => handleOpenLiveLocation(targetUser.uid)}
                />
              )}

              {activeTab === 'calendar' && (
                <NepaliCalendarView
                  bannerAd={bannerAdForPatro}
                  alreadyEarnedToday={Boolean(
                    bannerAdForPatro && adRewardStats.claimedAdIdsToday.has(bannerAdForPatro.id)
                  )}
                  onWatchRewardedAd={handleWatchRewardedAd}
                />
              )}

              {activeTab === 'monetization' && (
                <MonetizationView
                  onOpenBuyPurpleTick={() => setShowBuyVerificationModal(true)}
                  activeAds={activeAds}
                  onWatchRewardedAd={handleWatchRewardedAd}
                />
              )}

              {activeTab === 'stories' && (
                <div className="max-w-2xl mx-auto py-6 px-4">
                  <FeedView
                    onOpenCreatePost={() => setShowCreatePost(true)}
                    onOpenCreateStory={() => setShowCreateStory(true)}
                    onSelectStory={(stories, index) => setViewingStoryData({ stories, index })}
                    onOpenReportModal={(id, type) => setReportingTarget({ id, type })}
                    onOpenUserProfile={handleOpenUserProfile}
                    onNavigateTab={setActiveTab}
                    onTipCreator={handleTipCreator}
                    activeAds={activeAds}
                    claimedAdIdsToday={adRewardStats.claimedAdIdsToday}
                    onWatchRewardedAd={handleWatchRewardedAd}
                  />
                </div>
              )}

              {activeTab === 'explore' && (
                <ExploreView
                  onSelectUserToChat={handleSelectUserToChat}
                  onOpenUserProfile={handleOpenUserProfile}
                  bannerAd={bannerAdForExplore}
                  alreadyEarnedToday={Boolean(
                    bannerAdForExplore && adRewardStats.claimedAdIdsToday.has(bannerAdForExplore.id)
                  )}
                  onWatchRewardedAd={handleWatchRewardedAd}
                />
              )}

              {activeTab === 'calls' && (
                <CallsView onStartCall={handleStartCall} />
              )}

              {activeTab === 'profile' && (
                <ProfileView
                  initialSubTab={profileSubTab}
                  onOpenAdmin={() => setShowAdminModal(true)}
                  onOpenReportModal={(id, type) => setReportingTarget({ id, type })}
                  onOpenBuyPurpleTick={() => setShowBuyVerificationModal(true)}
                  onOpenUserProfile={handleOpenUserProfile}
                  onSelectUserToChat={handleSelectUserToChat}
                  onStartCall={handleStartCall}
                />
              )}
            </>
          )}
        </main>

        {/* Persistent AI Side-On Panel (docked right on desktop, slide-over on mobile/tablet) */}
        {activeTab !== 'ai' && (
          <AiSidePanel
            isOpen={aiSideOpen}
            onClose={() => setAiSideOpen(false)}
            onExpandFullView={() => {
              setAiSideOpen(false);
              setActiveTab('ai');
            }}
          />
        )}
      </div>

      {/* Persistent Background Live Radio Mini-Player */}
      <RadioMiniPlayer
        visible={activeTab !== 'radio'}
        onOpenRadioView={() => setActiveTab('radio')}
      />

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        pendingFriendRequestsCount={pendingFriendRequestsCount}
        activeLocationSharesCount={activeLocationSharesCount}
      />

      {/* Call Modal (Incoming or Active WebRTC Session) */}
      {(incomingCall || activeCallId) && (
        <CallModal
          incomingCall={incomingCall}
          activeCallId={activeCallId}
          onAcceptCall={handleAcceptIncomingCall}
          onClose={handleCloseCall}
        />
      )}

      {/* Create Post Modal */}
      {showCreatePost && (
        <CreatePostModal onClose={() => setShowCreatePost(false)} />
      )}

      {/* Create Story Modal */}
      {showCreateStory && (
        <StoryCreatorModal
          onClose={() => setShowCreateStory(false)}
          onStoryCreated={() => {}}
        />
      )}

      {/* Fullscreen Story Viewer */}
      {viewingStoryData && (
        <StoryViewer
          stories={viewingStoryData.stories}
          initialIndex={viewingStoryData.index}
          onClose={() => setViewingStoryData(null)}
        />
      )}

      {/* Admin Dashboard Modal */}
      {showAdminModal && (
        <AdminDashboardModal onClose={() => setShowAdminModal(false)} />
      )}

      {/* Report Modal */}
      {reportingTarget && (
        <ReportModal
          targetId={reportingTarget.id}
          targetType={reportingTarget.type}
          onClose={() => setReportingTarget(null)}
        />
      )}

      {/* Install App Modal */}
      {showInstallModal && (
        <InstallPromptModal onClose={() => setShowInstallModal(false)} />
      )}

      {/* Buy Purple Tick Modal (eSewa / Khalti / Mobile Banking in NPR) */}
      {showBuyVerificationModal && (
        <BuyPurpleTickModal onClose={() => setShowBuyVerificationModal(false)} />
      )}

      {/* Tip / Support Creator Modal (NPR) */}
      {tipTarget && (
        <TipCreatorModal
          creatorId={tipTarget.creatorId}
          creatorName={tipTarget.creatorName}
          postId={tipTarget.postId}
          onClose={() => setTipTarget(null)}
        />
      )}

      {/* Watch & Earn Rewarded Ad Modal (NPR) */}
      {watchingAd && (
        <RewardedAdModal
          ad={watchingAd}
          alreadyEarnedToday={adRewardStats.claimedAdIdsToday.has(watchingAd.id)}
          dailyLimitReached={adRewardStats.remainingToday <= 0}
          onClose={() => setWatchingAd(null)}
          onOpenWallet={() => setActiveTab('monetization')}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <RadioProvider>
          <MainApp />
          <AppUpdateModal />
        </RadioProvider>
      </AuthProvider>
    </AppErrorBoundary>
  );
}
