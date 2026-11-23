import React from 'react';
import {
  Home,
  MessageSquare,
  CalendarDays,
  Coins,
  Compass,
  PhoneCall,
  User,
  ShieldAlert,
  Download,
  Newspaper,
  MapPin,
  BookOpen,
  Radio,
  Tv,
  Bot,
  Palette,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PurpleTickBadge } from './Verification/PurpleTickBadge';

interface NavigationProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  unreadChatCount?: number;
  unreadCallCount?: number;
  pendingFriendRequestsCount?: number;
  activeLocationSharesCount?: number;
  onOpenAdmin?: () => void;
  onOpenInstall?: () => void;
  onOpenBuyPurpleTick?: () => void;
}

export const Sidebar: React.FC<NavigationProps> = ({
  activeTab,
  setActiveTab,
  unreadChatCount = 0,
  unreadCallCount = 0,
  pendingFriendRequestsCount = 0,
  activeLocationSharesCount = 0,
  onOpenAdmin,
  onOpenInstall,
  onOpenBuyPurpleTick,
}) => {
  const { isAdmin, userProfile } = useAuth();
  const { isInstalled } = usePWAInstall();

  const navItems = [
    { id: 'home', label: 'Home Feed', icon: Home },
    { id: 'ai', label: 'AI Chat', icon: Bot },
    { id: 'images', label: 'AI Images', icon: Palette },
    { id: 'news', label: 'Nepal News', icon: Newspaper },
    { id: 'tv', label: 'Live TV', icon: Tv },
    { id: 'radio', label: 'All Radio', icon: Radio },
    { id: 'library', label: 'E-Library', icon: BookOpen },
    { id: 'location', label: 'Live Map', icon: MapPin, badge: activeLocationSharesCount },
    { id: 'chats', label: 'Chats', icon: MessageSquare, badge: unreadChatCount },
    { id: 'calendar', label: 'Nepali Patro', icon: CalendarDays },
    { id: 'monetization', label: 'Monetization', icon: Coins },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'calls', label: 'HD Calls', icon: PhoneCall, badge: unreadCallCount },
    { id: 'profile', label: 'Profile', icon: User, badge: pendingFriendRequestsCount },
  ];

  return (
    <aside className="hidden lg:flex flex-col w-64 border-r border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#0E1320] p-4 shrink-0 transition-colors">
      <nav className="space-y-1 flex-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`w-full min-h-[44px] flex items-center justify-between px-4 py-2.5 rounded-2xl text-sm font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-[#003893] to-[#DC143C] text-white shadow-md shadow-[#003893]/20'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-5 h-5 shrink-0 ${
                    isActive ? 'text-white' : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </div>
              {Boolean(item.badge && item.badge > 0) && (
                <span
                  className={`px-2 py-0.5 text-xs rounded-full font-bold tabular-nums ${
                    isActive ? 'bg-white text-[#003893]' : 'bg-[#DC143C] text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        {isAdmin && onOpenAdmin && (
          <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="w-full min-h-[44px] flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors cursor-pointer"
            >
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span>Admin Center</span>
            </button>
          </div>
        )}

        {onOpenInstall && !isInstalled && (
          <div className="pt-1.5">
            <button
              type="button"
              onClick={onOpenInstall}
              className="w-full min-h-[44px] flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors cursor-pointer"
            >
              <Download className="w-5 h-5 shrink-0" />
              <span>Install Android App</span>
            </button>
          </div>
        )}

        {onOpenBuyPurpleTick && (
          <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onOpenBuyPurpleTick}
              className="w-full flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-[#151C2E] hover:bg-purple-50/70 dark:hover:bg-purple-950/30 border border-slate-200/80 dark:border-purple-500/30 hover:border-purple-500/60 transition-all text-left group shadow-sm cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <PurpleTickBadge size="sm" showTooltip={false} />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-xs text-slate-900 dark:text-white">
                      Purple Tick
                    </span>
                    <span className="text-[10px] font-bold text-purple-600 dark:text-purple-300">
                      NPR
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {userProfile?.isVerified && userProfile?.verifiedBadgeType === 'purple_tick'
                      ? 'Verified Pro Status'
                      : 'eSewa · Khalti · Banks'}
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-purple-600 dark:text-purple-400 group-hover:translate-x-1 transition-transform">
                &rarr;
              </span>
            </button>
          </div>
        )}
      </nav>

      {/* Subtle 2.0 Edition Mark */}
      <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800/80 px-2 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 font-medium">
        <span>CONNECT NEPAL</span>
        <span className="font-mono font-bold text-[#003893] dark:text-blue-400">v2.0</span>
      </div>
    </aside>
  );
};

export const MobileBottomNav: React.FC<NavigationProps> = ({
  activeTab,
  setActiveTab,
  unreadChatCount = 0,
  pendingFriendRequestsCount = 0,
  activeLocationSharesCount = 0,
}) => {
  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'chats', label: 'Chats', icon: MessageSquare, badge: unreadChatCount },
    { id: 'location', label: 'Live Map', icon: MapPin, badge: activeLocationSharesCount },
    { id: 'calendar', label: 'Patro', icon: CalendarDays },
    { id: 'monetization', label: 'Earn', icon: Coins },
    { id: 'profile', label: 'Profile', icon: User, badge: pendingFriendRequestsCount },
  ];

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0E1320]/95 backdrop-blur-lg border-t border-slate-200/80 dark:border-slate-800/90 px-1.5 py-1.5 grid grid-cols-6 gap-0.5">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-all relative cursor-pointer ${
              isActive
                ? 'text-[#003893] dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/35'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <div className="relative">
              <Icon className="w-5 h-5" />
              {Boolean(item.badge && item.badge > 0) && (
                <span className="absolute -top-1.5 -right-2 px-1.5 py-0.2 bg-[#DC143C] text-white text-[9px] font-bold rounded-full tabular-nums">
                  {item.badge}
                </span>
              )}
            </div>
            <span className="text-[10px] font-bold tracking-tight whitespace-nowrap">
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
