import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  ShieldCheck,
  User,
  PlusCircle,
  Video,
  Phone,
  Check,
  Trash2,
  X,
  ExternalLink,
  Download,
  Smartphone,
  UserPlus,
  CalendarDays,
  Coins,
  PhoneCall,
  Newspaper,
  MapPin,
  BookOpen,
  Radio,
  Tv,
  Bot,
  PanelRight,
  Palette,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { searchUsers } from '../services/userService';
import { subscribeToNotifications, markNotificationAsRead, markAllNotificationsAsRead } from '../services/notificationService';
import { getBrowserNotificationPermission, registerFcmPushNotifications } from '../services/fcmService';
import { UserProfile, NotificationItem } from '../types';
import { PurpleTickBadge } from './Verification/PurpleTickBadge';
import { ConnectNepalLogo } from './BrandLogo';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  onOpenCreatePost: () => void;
  onOpenCreateStory: () => void;
  onSelectUserToChat: (targetUser: UserProfile) => void;
  onOpenAdmin: () => void;
  onOpenInstall?: () => void;
  onOpenBuyPurpleTick?: () => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenFriendRequests?: () => void;
  pendingFriendRequestsCount?: number;
  aiSideOpen?: boolean;
  onToggleAiSide?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  darkMode,
  setDarkMode,
  onOpenCreatePost,
  onOpenCreateStory,
  onSelectUserToChat,
  onOpenAdmin,
  onOpenInstall,
  onOpenBuyPurpleTick,
  onOpenUserProfile,
  onOpenFriendRequests,
  pendingFriendRequestsCount = 0,
  aiSideOpen = false,
  onToggleAiSide,
}) => {
  const { userProfile, currentUser, logout, isAdmin, setUserStatus } = useAuth();
  const { isInstalled } = usePWAInstall();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [pushPerm, setPushPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission()
  );
  const [enablingPush, setEnablingPush] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Subscribe to notifications
  useEffect(() => {
    if (!currentUser) return;
    const unsubscribe = subscribeToNotifications(currentUser.uid, (items) => {
      setNotifications(items);
    });
    return () => unsubscribe();
  }, [currentUser]);

  // Handle user search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      const results = await searchUsers(searchQuery);
      setSearchResults(results.filter((u) => u.uid !== currentUser?.uid));
      setIsSearching(false);
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery, currentUser]);

  // Close popovers on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchResults([]);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
        setShowStatusMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 dark:border-slate-800/90 bg-white/95 dark:bg-[#0E1320]/95 backdrop-blur-lg transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-4">
        {/* Brand Logo */}
        <div
          onClick={() => setActiveTab('home')}
          className="flex items-center gap-2.5 cursor-pointer select-none group shrink-0"
        >
          <ConnectNepalLogo
            size="md"
            className="group-hover:scale-105 transition-transform duration-200"
          />
          <div className="hidden sm:block">
            <div className="flex items-baseline gap-1.5 font-extrabold text-lg tracking-tight text-slate-900 dark:text-white leading-none">
              <span className="bg-gradient-to-r from-[#003893] via-blue-700 to-[#DC143C] dark:from-blue-400 dark:via-indigo-300 dark:to-rose-400 bg-clip-text text-transparent">
                CONNECT NEPAL
              </span>
              <span className="font-mono text-xs font-bold text-[#DC143C] dark:text-rose-400">
                2.0
              </span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium tracking-wide mt-0.5">
              Patro · Creator Studio · HD Chat
            </p>
          </div>
        </div>

        {/* Global Search Bar */}
        <div ref={searchRef} className="relative flex-1 max-w-md mx-1 sm:mx-2">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search people, @usernames..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-9 py-2 bg-slate-100 dark:bg-[#171E30] border border-transparent focus:border-[#003893] dark:focus:border-blue-500 rounded-full text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 dark:placeholder-slate-400 focus:outline-none transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Search Dropdown Results */}
          {searchQuery && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-xl overflow-hidden z-50 max-h-96 overflow-y-auto">
              {isSearching ? (
                <div className="p-4 text-center text-sm text-gray-500 dark:text-gray-400">Searching...</div>
              ) : searchResults.length > 0 ? (
                <div className="py-2 divide-y divide-gray-100 dark:divide-gray-700/50">
                  {searchResults.map((user) => (
                    <div
                      key={user.uid}
                      className="px-4 py-3 flex items-center justify-between gap-2 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenUserProfile) {
                            onOpenUserProfile(user.uid);
                          } else {
                            onSelectUserToChat(user);
                          }
                          setSearchQuery('');
                          setSearchResults([]);
                        }}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                      >
                        <div className="relative shrink-0">
                          <img
                            src={
                              user.photoURL ||
                              `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.username)}`
                            }
                            alt={user.fullName}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover border border-gray-200 dark:border-gray-700"
                          />
                          <span
                            className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-gray-800 ${
                              user.status === 'online' ? 'bg-emerald-500' : 'bg-gray-400'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold text-sm text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                            <span className="truncate">{user.fullName}</span>
                            {user.isVerified && <PurpleTickBadge size="xs" />}
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">@{user.username}</p>
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onOpenUserProfile && (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenUserProfile(user.uid);
                              setSearchQuery('');
                              setSearchResults([]);
                            }}
                            className="px-2.5 py-1.5 text-xs font-semibold rounded-full bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            View Profile
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onSelectUserToChat(user);
                            setSearchQuery('');
                            setSearchResults([]);
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-full bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-600 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Message
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-center text-sm text-gray-500 dark:text-gray-400">
                  No users found for "{searchQuery}"
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Action Icons */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Quick Create Button */}
          <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenCreateStory}
              className="min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-xl bg-[#DC143C] hover:bg-[#b81031] text-white shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Story
            </button>
            <button
              type="button"
              onClick={onOpenCreatePost}
              className="min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-xl bg-[#003893] hover:bg-[#002c73] text-white shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Post
            </button>
          </div>

          {/* Install Android / PWA App Button (visible on mobile & desktop, hidden when installed) */}
          {onOpenInstall && !isInstalled && (
            <button
              onClick={onOpenInstall}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px] text-xs font-bold rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 transition-colors cursor-pointer shrink-0"
              title="Install CONNECT NEPAL Android App"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Install App</span>
              <span className="sm:hidden">App</span>
            </button>
          )}

          {/* Buy / View Purple Tick Button */}
          {userProfile?.isVerified && userProfile?.verifiedBadgeType === 'purple_tick' ? (
            <button
              onClick={() => (onOpenBuyPurpleTick ? onOpenBuyPurpleTick() : setActiveTab('profile'))}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-xs font-bold shadow-sm hover:scale-105 transition-all cursor-pointer"
              title="Purple Tick Verified Member"
            >
              <PurpleTickBadge size="xs" showTooltip={false} />
              <span>Purple Tick</span>
            </button>
          ) : (
            <button
              onClick={onOpenBuyPurpleTick}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-bold shadow-sm shadow-purple-500/25 hover:scale-105 transition-all cursor-pointer"
              title="Buy Verified Purple Tick in Nepali currency (NPR)"
            >
              <PurpleTickBadge size="xs" showTooltip={false} />
              <span>Get Purple Tick</span>
            </button>
          )}

          {/* AI Side Panel Toggle (Keep AI Side On across any tab) */}
          {onToggleAiSide && (
            <button
              type="button"
              onClick={onToggleAiSide}
              className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                aiSideOpen
                  ? 'bg-gradient-to-r from-[#003893] to-[#DC143C] text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-[#171E30] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80'
              }`}
              title="Toggle AI Side Panel On/Off"
              aria-label="Toggle AI Side Panel"
            >
              <Bot className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">AI Side</span>
              <PanelRight className="w-3.5 h-3.5 shrink-0 hidden md:inline" />
            </button>
          )}

          {/* Theme Toggle */}
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
            title="Toggle Theme"
          >
            {darkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-indigo-600" />}
          </button>

          {/* Notifications Popover */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setShowNotifications(!showNotifications)}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors relative cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-[#DC143C] text-white text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums">
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl overflow-hidden z-50">
                <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700/60 flex items-center justify-between">
                  <div className="font-bold text-sm text-gray-900 dark:text-white">Notifications</div>
                  {unreadNotifCount > 0 && currentUser && (
                    <button
                      onClick={() => markAllNotificationsAsRead(currentUser.uid)}
                      className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-medium"
                    >
                      <Check className="w-3.5 h-3.5" /> Mark all read
                    </button>
                  )}
                </div>

                {/* Quick Push Notifications Enable Banner */}
                {pushPerm === 'default' && currentUser && (
                  <div className="px-4 py-2.5 bg-indigo-50 dark:bg-indigo-950/50 border-b border-indigo-100 dark:border-indigo-900/60 flex items-center justify-between gap-2">
                    <div className="text-[11px] text-indigo-900 dark:text-indigo-200 leading-snug">
                      <p className="font-bold">Enable background push alerts</p>
                      <p className="text-indigo-700/80 dark:text-indigo-300/80">Never miss messages or calls</p>
                    </div>
                    <button
                      type="button"
                      disabled={enablingPush}
                      onClick={async () => {
                        setEnablingPush(true);
                        try {
                          await registerFcmPushNotifications(currentUser.uid, userProfile?.notificationSettings);
                          setPushPerm(getBrowserNotificationPermission());
                        } finally {
                          setEnablingPush(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {enablingPush ? '...' : 'Enable'}
                    </button>
                  </div>
                )}

                <div className="max-h-80 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700/50">
                  {notifications.length > 0 ? (
                    notifications.map((notif) => (
                      <div
                        key={notif.id}
                        onClick={() => {
                          markNotificationAsRead(notif.id);
                          if (notif.link === '/monetization') {
                            setActiveTab('monetization');
                          } else if (notif.link === '/calendar') {
                            setActiveTab('calendar');
                          } else if (notif.link === '/location') {
                            setActiveTab('location');
                          } else if (notif.link === '/library') {
                            setActiveTab('library');
                          } else if (notif.link === '/radio') {
                            setActiveTab('radio');
                          } else if (notif.link === '/tv') {
                            setActiveTab('tv');
                          } else if (notif.link === '/ai') {
                            setActiveTab('ai');
                          } else if (notif.link === '/friends' || (notif.type === 'friend_request' && !notif.link?.startsWith('/profile/'))) {
                            if (onOpenFriendRequests) onOpenFriendRequests();
                            else setActiveTab('profile');
                          } else if (notif.link?.startsWith('/profile/') && onOpenUserProfile) {
                            onOpenUserProfile(notif.link.replace('/profile/', ''));
                          } else if (notif.type === 'message' || notif.type === 'call') {
                            setActiveTab('chats');
                          }
                          setShowNotifications(false);
                        }}
                        className={`p-3.5 flex items-start gap-3 hover:bg-gray-50 dark:hover:bg-gray-700/40 cursor-pointer transition-colors ${
                          !notif.isRead ? 'bg-indigo-50/50 dark:bg-indigo-950/20' : ''
                        }`}
                      >
                        <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white shrink-0 text-sm font-bold">
                          {notif.senderPhotoURL ? (
                            <img
                              src={notif.senderPhotoURL}
                              alt=""
                              className="w-full h-full rounded-full object-cover"
                            />
                          ) : (
                            notif.title.charAt(0)
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                            {notif.title}
                          </p>
                          <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2 mt-0.5">
                            {notif.body}
                          </p>
                          <span className="text-[10px] text-gray-400 mt-1 block">
                            {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        {!notif.isRead && (
                          <div className="w-2 h-2 rounded-full bg-indigo-600 mt-1.5 shrink-0" />
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="p-6 text-center text-sm text-gray-400">No notifications yet</div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Profile & Settings Menu */}
          <div ref={profileRef} className="relative">
            <button
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              className="flex items-center gap-2 p-1 rounded-full hover:ring-2 hover:ring-indigo-500/50 transition-all"
            >
              <div className="relative">
                <img
                  src={
                    userProfile?.photoURL ||
                    `https://api.dicebear.com/7.x/avataaars/svg?seed=${userProfile?.username || 'user'}`
                  }
                  alt={userProfile?.fullName || 'User'}
                  className="w-9 h-9 rounded-full object-cover border border-gray-200 dark:border-gray-700"
                />
                <span
                  className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-gray-900 ${
                    userProfile?.status === 'online'
                      ? 'bg-emerald-500'
                      : userProfile?.status === 'away'
                      ? 'bg-amber-500'
                      : 'bg-gray-400'
                  }`}
                />
              </div>
            </button>

            {showProfileMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl py-2 z-50">
                <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700">
                  <div className="flex items-center gap-1.5">
                    <p className="font-bold text-sm text-gray-900 dark:text-white truncate">
                      {userProfile?.fullName}
                    </p>
                    {userProfile?.isVerified && (
                      <PurpleTickBadge size="xs" />
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">@{userProfile?.username}</p>

                  {/* Presence Selector */}
                  <div className="mt-2.5 flex items-center justify-between text-xs pt-2 border-t border-gray-100 dark:border-gray-700/60">
                    <span className="text-gray-500">Status:</span>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => setUserStatus('online')}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                          userProfile?.status === 'online'
                            ? 'bg-emerald-500 text-white'
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                        }`}
                      >
                        Online
                      </button>
                      <button
                        onClick={() => setUserStatus('away')}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                          userProfile?.status === 'away'
                            ? 'bg-amber-500 text-white'
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                        }`}
                      >
                        Away
                      </button>
                      <button
                        onClick={() => setUserStatus('offline')}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                          userProfile?.status === 'offline'
                            ? 'bg-gray-600 text-white'
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                        }`}
                      >
                        Invisible
                      </button>
                    </div>
                  </div>
                </div>

                <div className="py-1">
                  <button
                    onClick={() => {
                      setActiveTab('profile');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50 flex items-center gap-2.5"
                  >
                    <User className="w-4 h-4 text-gray-400" />
                    My Profile
                  </button>

                  {onOpenFriendRequests && (
                    <button
                      onClick={() => {
                        onOpenFriendRequests();
                        setShowProfileMenu(false);
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50 flex items-center justify-between gap-2.5"
                    >
                      <span className="flex items-center gap-2.5">
                        <UserPlus className="w-4 h-4 text-indigo-500" />
                        Friend Requests
                      </span>
                      {pendingFriendRequestsCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums">
                          {pendingFriendRequestsCount}
                        </span>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('ai');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Bot className="w-4 h-4 text-[#003893] dark:text-blue-400" />
                    AI Chat Assistant
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('images');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Palette className="w-4 h-4 text-[#DC143C] dark:text-rose-400" />
                    AI Image Studio
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('location');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <MapPin className="w-4 h-4 text-emerald-500" />
                    Live Map &amp; Location Share
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('news');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Newspaper className="w-4 h-4 text-[#003893] dark:text-blue-400" />
                    Nepal News (Live)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('library');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    E-Library &amp; Study Notes
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('tv');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Tv className="w-4 h-4 text-[#003893] dark:text-blue-400" />
                    Live TV (Nepal &amp; World)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('radio');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Radio className="w-4 h-4 text-[#DC143C] dark:text-rose-400" />
                    All Radio (Nepal FM &amp; World)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('calendar');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <CalendarDays className="w-4 h-4 text-[#DC143C] dark:text-rose-400" />
                    Nepali Patro (Calendar)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('monetization');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Coins className="w-4 h-4 text-amber-500" />
                    Creator Monetization (रू)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('calls');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <PhoneCall className="w-4 h-4 text-[#003893] dark:text-blue-400" />
                    HD Call History
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenBuyPurpleTick) onOpenBuyPurpleTick();
                      else setActiveTab('profile');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 flex items-center gap-2.5 font-medium cursor-pointer"
                  >
                    <PurpleTickBadge size="xs" showTooltip={false} />
                    <span>
                      {userProfile?.isVerified && userProfile?.verifiedBadgeType === 'purple_tick'
                        ? 'Purple Tick Status'
                        : 'Buy Purple Tick (रू 199)'}
                    </span>
                  </button>

                  {onOpenInstall && !isInstalled && (
                    <button
                      onClick={() => {
                        onOpenInstall();
                        setShowProfileMenu(false);
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-2.5 font-medium"
                    >
                      <Smartphone className="w-4 h-4 text-emerald-500" />
                      Install Android App
                    </button>
                  )}

                  {isAdmin && (
                    <button
                      onClick={() => {
                        onOpenAdmin();
                        setShowProfileMenu(false);
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 flex items-center gap-2.5 font-medium"
                    >
                      <ShieldCheck className="w-4 h-4 text-indigo-500" />
                      Admin Dashboard
                    </button>
                  )}

                  <button
                    onClick={() => {
                      logout();
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2.5 font-medium"
                  >
                    <LogOut className="w-4 h-4 text-rose-500" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
