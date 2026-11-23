import React, { useState, useEffect, useMemo } from 'react';
import {
  Wallet,
  TrendingUp,
  Coins,
  Rocket,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Building2,
  Award,
  Users,
  Heart,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { subscribeToPosts } from '../../services/postService';
import { subscribeToFriendRequests } from '../../services/friendService';
import {
  POST_BOOST_PACKAGES,
  BoostPackage,
  CreatorLedgerSnapshot,
  boostPostWithNPR,
  cancelPayoutRequest,
  createPayoutRequest,
  saveMonetizationSettings,
  subscribeToCreatorTransactions,
  subscribeToPayoutRequests,
} from '../../services/monetizationService';
import { AdCampaign, PaymentGateway, PayoutRequest, Post } from '../../types';
import { PurpleTickBadge } from '../Verification/PurpleTickBadge';
import { AdsEarnPanel } from '../Ads/AdsEarnPanel';

interface MonetizationViewProps {
  onOpenBuyPurpleTick?: () => void;
  activeAds?: AdCampaign[];
  onWatchRewardedAd?: (ad: AdCampaign) => void;
}

export const MonetizationView: React.FC<MonetizationViewProps> = ({
  onOpenBuyPurpleTick,
  activeAds = [],
  onWatchRewardedAd,
}) => {
  const { currentUser, userProfile } = useAuth();
  const [subTab, setSubTab] = useState<'ads' | 'overview' | 'boost' | 'ledger' | 'payouts'>('ads');

  const [ledger, setLedger] = useState<CreatorLedgerSnapshot>({
    received: [],
    sent: [],
    all: [],
    totalEarnedNPR: 0,
    adEarnedNPR: 0,
    tipEarnedNPR: 0,
    totalSentNPR: 0,
  });
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [myPosts, setMyPosts] = useState<Post[]>([]);
  const [friendsCount, setFriendsCount] = useState(0);

  // Payout settings & withdrawal form
  const [payoutGateway, setPayoutGateway] = useState<PaymentGateway>(
    userProfile?.payoutMethod || 'esewa'
  );
  const [payoutAccount, setPayoutAccount] = useState(userProfile?.payoutAccount || '');
  const [payoutAccountName, setPayoutAccountName] = useState(
    userProfile?.payoutAccountName || userProfile?.fullName || ''
  );
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [submittingPayout, setSubmittingPayout] = useState(false);

  // Boost state
  const [selectedPostId, setSelectedPostId] = useState<string>('');
  const [selectedPkg, setSelectedPkg] = useState<BoostPackage>(POST_BOOST_PACKAGES[0]);
  const [boostGateway, setBoostGateway] = useState<PaymentGateway>('esewa');
  const [boostingPost, setBoostingPost] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (userProfile?.payoutMethod) setPayoutGateway(userProfile.payoutMethod);
    if (userProfile?.payoutAccount !== undefined) setPayoutAccount(userProfile.payoutAccount);
    if (userProfile?.payoutAccountName) setPayoutAccountName(userProfile.payoutAccountName);
  }, [userProfile?.payoutMethod, userProfile?.payoutAccount, userProfile?.payoutAccountName]);

  useEffect(() => {
    if (!currentUser) return;
    const unsubTxn = subscribeToCreatorTransactions(currentUser.uid, setLedger);
    const unsubPayout = subscribeToPayoutRequests(currentUser.uid, setPayouts);
    const unsubFriends = subscribeToFriendRequests(currentUser.uid, (snap) => {
      setFriendsCount(snap.accepted.length);
    });
    const unsubPosts = subscribeToPosts((posts) => {
      const mine = posts.filter((p) => p.authorId === currentUser.uid);
      setMyPosts(mine);
      if (mine.length > 0 && !selectedPostId) {
        setSelectedPostId(mine[0].id);
      }
    });

    return () => {
      unsubTxn();
      unsubPayout();
      unsubFriends();
      unsubPosts();
    };
  }, [currentUser?.uid]);

  useEffect(() => {
    if (feedback?.type !== 'success') return;
    const t = window.setTimeout(() => setFeedback(null), 3500);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const totalEngagement = useMemo(
    () => myPosts.reduce((sum, p) => sum + (p.likesCount || 0) + (p.commentsCount || 0), 0),
    [myPosts]
  );

  const uniqueSupporters = useMemo(
    () => new Set(ledger.received.filter((t) => t.type === 'tip').map((t) => t.fromUserId)).size,
    [ledger.received]
  );

  const reservedOrPaidNPR = useMemo(
    () =>
      payouts
        .filter((p) => p.status !== 'rejected')
        .reduce((sum, p) => sum + (Number(p.amountNPR) || 0), 0),
    [payouts]
  );

  const availableBalanceNPR = Math.max(0, ledger.totalEarnedNPR - reservedOrPaidNPR);

  const computedTier: 'starter' | 'rising' | 'partner' = useMemo(() => {
    if (userProfile?.isVerified && (myPosts.length >= 3 || friendsCount >= 3)) return 'partner';
    if (myPosts.length >= 1 || totalEngagement >= 5 || friendsCount >= 1) return 'rising';
    return 'starter';
  }, [userProfile?.isVerified, myPosts.length, totalEngagement, friendsCount]);

  const isMonetized = Boolean(userProfile?.monetizationEnabled);

  const handleToggleMonetization = async () => {
    if (!currentUser || savingSettings) return;
    setSavingSettings(true);
    setFeedback(null);
    try {
      await saveMonetizationSettings(currentUser.uid, {
        monetizationEnabled: !isMonetized,
        monetizationTier: computedTier,
        payoutMethod: payoutGateway,
        payoutAccount,
        payoutAccountName,
      });
      setFeedback({
        type: 'success',
        text: !isMonetized
          ? 'Creator Monetization enabled! Fans can now send you NPR tips on posts and your profile.'
          : 'Creator Monetization paused.',
      });
    } catch (err) {
      console.error('Failed to update monetization:', err);
      setFeedback({ type: 'error', text: 'Could not update monetization settings.' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSavePayoutDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || savingSettings) return;
    if (!payoutAccount.trim() || !payoutAccountName.trim()) {
      setFeedback({ type: 'error', text: 'Please enter your payout account ID and holder name.' });
      return;
    }
    setSavingSettings(true);
    setFeedback(null);
    try {
      await saveMonetizationSettings(currentUser.uid, {
        monetizationEnabled: true,
        monetizationTier: computedTier,
        payoutMethod: payoutGateway,
        payoutAccount,
        payoutAccountName,
      });
      setFeedback({
        type: 'success',
        text: `Payout account saved (${payoutGateway.toUpperCase()}) & Creator Monetization active.`,
      });
    } catch (err) {
      console.error('Save payout settings error:', err);
      setFeedback({ type: 'error', text: 'Could not save payout details.' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || submittingPayout) return;
    const amount = Number(withdrawAmount);
    if (Number.isNaN(amount) || amount < 100) {
      setFeedback({ type: 'error', text: 'Minimum payout withdrawal is रू 100.' });
      return;
    }
    if (amount > availableBalanceNPR) {
      setFeedback({
        type: 'error',
        text: `Requested amount exceeds your available balance of रू ${availableBalanceNPR}.`,
      });
      return;
    }
    if (!payoutAccount.trim() || !payoutAccountName.trim()) {
      setFeedback({
        type: 'error',
        text: 'Save your eSewa, Khalti, or Bank payout details first.',
      });
      return;
    }

    setSubmittingPayout(true);
    setFeedback(null);
    try {
      await createPayoutRequest({
        user: userProfile,
        amountNPR: amount,
        paymentGateway: payoutGateway,
        accountNumber: payoutAccount,
        accountName: payoutAccountName,
      });
      setWithdrawAmount('');
      setFeedback({
        type: 'success',
        text: `Payout request for रू ${amount} submitted via ${payoutGateway.toUpperCase()}.`,
      });
    } catch (err) {
      console.error('Payout request error:', err);
      setFeedback({ type: 'error', text: 'Could not submit payout request.' });
    } finally {
      setSubmittingPayout(false);
    }
  };

  const handleBoostPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !selectedPostId || boostingPost) return;
    setBoostingPost(true);
    setFeedback(null);
    try {
      await boostPostWithNPR({
        user: userProfile,
        postId: selectedPostId,
        pkg: selectedPkg,
        paymentGateway: boostGateway,
      });
      setFeedback({
        type: 'success',
        text: `Post boosted with ${selectedPkg.label} (रू ${selectedPkg.amountNPR})!`,
      });
    } catch (err) {
      console.error('Post boost error:', err);
      setFeedback({ type: 'error', text: 'Could not boost post. Please try again.' });
    } finally {
      setBoostingPost(false);
    }
  };

  const milestones = [
    {
      label: 'Publish Posts',
      current: myPosts.length,
      target: 3,
      hint: 'Share posts on your feed',
    },
    {
      label: 'Audience Engagement',
      current: totalEngagement,
      target: 20,
      hint: 'Likes & comments received',
    },
    {
      label: 'Connected Friends',
      current: friendsCount,
      target: 5,
      hint: 'Accepted friend connections',
    },
    {
      label: 'Purple Tick Verified',
      current: userProfile?.isVerified ? 1 : 0,
      target: 1,
      hint: 'Unlock Creator Partner badge & priority payouts',
    },
  ];

  return (
    <div className="max-w-6xl mx-auto py-5 px-3 sm:px-6 space-y-6">
      {/* Studio Header */}
      <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
            <span>CONNECT NEPAL 2.0</span>
            <span aria-hidden="true">&middot;</span>
            <span>Creator Monetization Studio (NPR)</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Earn from Your Audience in Nepal
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
            Receive Nepali fan tips &amp; gifts on posts and profiles, boost your reach, and withdraw NPR earnings to eSewa, Khalti, or Mobile Banking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={savingSettings}
            onClick={handleToggleMonetization}
            className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              isMonetized
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-[#003893] hover:bg-blue-800 text-white'
            }`}
          >
            {savingSettings ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Coins className="w-4 h-4" />
            )}
            <span>{isMonetized ? 'Monetization Active' : 'Enable Creator Monetization'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('payouts')}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Wallet className="w-4 h-4" />
            <span>Payouts</span>
          </button>
        </div>
      </div>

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
            aria-label="Dismiss"
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4-Column Live Financial KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Available Balance</span>
            <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 dark:text-white mt-2 tabular-nums">
            रू {availableBalanceNPR.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Min. withdrawal रू 100
          </p>
        </div>

        <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Lifetime Earnings</span>
            <TrendingUp className="w-4 h-4 text-[#003893] dark:text-blue-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 dark:text-white mt-2 tabular-nums">
            रू {ledger.totalEarnedNPR.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Ads रू {ledger.adEarnedNPR.toLocaleString()} · Tips रू {ledger.tipEarnedNPR.toLocaleString()}
          </p>
        </div>

        <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Ad Earnings</span>
            <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 dark:text-white mt-2 tabular-nums">
            रू {ledger.adEarnedNPR.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Watch-to-earn &amp; ad share
          </p>
        </div>

        <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Supporters &amp; Reach</span>
            <Heart className="w-4 h-4 text-[#DC143C] dark:text-rose-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 dark:text-white mt-2 tabular-nums">
            {uniqueSupporters + totalEngagement}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {uniqueSupporters} fans · {totalEngagement} post actions
          </p>
        </div>
      </div>

      {/* Studio Navigation Tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 overflow-x-auto max-w-full">
        {(
          [
            { id: 'ads', label: 'Ads & Earn NPR' },
            { id: 'overview', label: 'Creator Tiers' },
            { id: 'boost', label: 'Boost a Post' },
            { id: 'ledger', label: `Ledger (${ledger.all.length})` },
            { id: 'payouts', label: `Payouts (${payouts.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 0: ADS & EARN MONEY */}
      {subTab === 'ads' && (
        <AdsEarnPanel
          activeAds={activeAds}
          transactions={ledger.all}
          onWatchRewardedAd={(ad) => onWatchRewardedAd?.(ad)}
          computedTier={computedTier}
        />
      )}

      {/* TAB 1: OVERVIEW & ELIGIBILITY */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Creator Partner Progress
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Current level:{' '}
                  <strong className="text-slate-900 dark:text-white capitalize">
                    {computedTier} Creator
                  </strong>
                </p>
              </div>
              <Award className="w-5 h-5 text-amber-500 shrink-0" />
            </div>

            <div className="space-y-4">
              {milestones.map((m) => {
                const pct = Math.min(100, Math.round((m.current / m.target) * 100));
                return (
                  <div key={m.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-200">{m.label}</span>
                      <span className="font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                        {Math.min(m.current, m.target)} / {m.target}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          pct >= 100 ? 'bg-emerald-500' : 'bg-[#003893] dark:bg-blue-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.hint}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                3 Ways to Monetize on 2.0
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                <div className="py-3">
                  <p className="font-bold text-slate-900 dark:text-white">
                    1. Fan Tips &amp; Nepali Gifts (रू 50 – रू 2,500)
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Fans tap &ldquo;Tip रू&rdquo; on any of your feed posts or profile to send Chiya, Momo, or Everest Star gifts directly to your wallet.
                  </p>
                </div>
                <div className="py-3">
                  <p className="font-bold text-slate-900 dark:text-white">
                    2. Boosted Posts &amp; Brand Reach
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Promote announcements, local businesses, or creator drops with Sponsored labels from रू 99.
                  </p>
                </div>
                <div className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>3. Purple Tick Creator Priority</span>
                      <PurpleTickBadge size="xs" showTooltip={false} />
                    </p>
                    {!userProfile?.isVerified && onOpenBuyPurpleTick && (
                      <button
                        type="button"
                        onClick={onOpenBuyPurpleTick}
                        className="text-[#003893] dark:text-blue-400 font-bold hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Upgrade &rarr;
                      </button>
                    )}
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Verified creators get faster NPR payout settlement and higher feed visibility.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BOOST A POST */}
      {subTab === 'boost' && (
        <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Rocket className="w-5 h-5 text-[#DC143C]" />
              <span>Boost Your Post Across CONNECT NEPAL</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Promote one of your published posts to reach more people across Nepal.
            </p>
          </div>

          {myPosts.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Publish a post on the Home Feed first, then come back here to boost it.
            </div>
          ) : (
            <form onSubmit={handleBoostPost} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  1. Select a Post to Boost
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {myPosts.slice(0, 6).map((post) => {
                    const active = selectedPostId === post.id;
                    return (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => setSelectedPostId(post.id)}
                        className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-blue-50 dark:bg-blue-950/30 border-[#003893] dark:border-blue-500'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{new Date(post.createdAt).toLocaleDateString()}</span>
                          {post.isBoosted && (
                            <span className="font-bold text-amber-600 dark:text-amber-400">
                              Already Boosted
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 mt-1">
                          {post.caption || 'Media post'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  2. Choose Promotion Package (NPR)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {POST_BOOST_PACKAGES.map((pkg) => {
                    const active = selectedPkg.id === pkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setSelectedPkg(pkg)}
                        className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 ring-1 ring-amber-500'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{pkg.label}</p>
                        <p className="text-xl font-extrabold font-mono text-[#003893] dark:text-blue-400 mt-1 tabular-nums">
                          रू {pkg.amountNPR}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          Est. reach: {pkg.estimatedReach}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2">
                  {(
                    [
                      { id: 'esewa', label: 'eSewa' },
                      { id: 'khalti', label: 'Khalti' },
                      { id: 'mobile_banking', label: 'Bank Pay' },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setBoostGateway(g.id)}
                      className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        boostGateway === g.id
                          ? 'bg-[#003893] text-white border-[#003893]'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={boostingPost || !selectedPostId}
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#DC143C] hover:bg-[#b81031] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {boostingPost ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Rocket className="w-4 h-4" />
                  )}
                  <span>Boost Post · रू {selectedPkg.amountNPR}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB 3: EARNINGS & TRANSACTION LEDGER */}
      {subTab === 'ledger' && (
        <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Transaction Ledger
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {ledger.all.length} record{ledger.all.length === 1 ? '' : 's'}
            </span>
          </div>

          {ledger.all.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No tips or boost transactions yet. Tips you receive or send will appear here in real time.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Activity</th>
                    <th className="px-5 py-3 font-semibold">Gateway</th>
                    <th className="px-5 py-3 font-semibold">Reference</th>
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-5 py-3 font-semibold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {ledger.all.map((t) => {
                    const isIncoming =
                      t.type === 'ad_reward' ||
                      (t.toUserId === currentUser?.uid &&
                        t.type !== 'post_boost' &&
                        t.type !== 'ad_campaign');
                    return (
                      <tr
                        key={t.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                      >
                        <td className="px-5 py-3.5">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {t.type === 'ad_reward'
                              ? t.giftLabel || 'Sponsored Ad Reward'
                              : t.type === 'ad_campaign'
                              ? `Ad Campaign (${t.toUserName})`
                              : t.type === 'post_boost'
                              ? `Post Boost (${t.giftLabel || 'Promotion'})`
                              : isIncoming
                              ? `Tip from ${t.fromUserName}`
                              : `Tip to ${t.toUserName}`}
                          </p>
                          {(t.giftLabel || t.message) && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
                              {t.giftLabel}
                              {t.message ? ` — "${t.message}"` : ''}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5 uppercase font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {t.paymentGateway.replace('_', ' ')}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {t.transactionId}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {new Date(t.createdAt).toLocaleDateString()}
                        </td>
                        <td
                          className={`px-5 py-3.5 text-right font-mono font-bold tabular-nums ${
                            isIncoming
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {isIncoming ? '+' : '-'}रू {t.amountNPR.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PAYOUTS (eSewa / Khalti / Bank) */}
      {subTab === 'payouts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Payout Account Setup */}
          <form
            onSubmit={handleSavePayoutDetails}
            className="lg:col-span-6 bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#003893] dark:text-blue-400" />
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Nepal Payout Account
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'esewa', label: 'eSewa' },
                  { id: 'khalti', label: 'Khalti' },
                  { id: 'mobile_banking', label: 'Bank Account' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setPayoutGateway(g.id)}
                  className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                    payoutGateway === g.id
                      ? 'bg-[#003893] text-white border-[#003893]'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {payoutGateway === 'mobile_banking'
                  ? 'Bank Name & Account Number'
                  : `${payoutGateway === 'esewa' ? 'eSewa' : 'Khalti'} Mobile Number / ID`}
              </label>
              <input
                type="text"
                required
                placeholder={
                  payoutGateway === 'mobile_banking'
                    ? 'e.g., Nabil Bank - 0123456789'
                    : 'e.g., 98XXXXXXXX'
                }
                value={payoutAccount}
                onChange={(e) => setPayoutAccount(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Account Holder Full Name
              </label>
              <input
                type="text"
                required
                placeholder="Full legal name"
                value={payoutAccountName}
                onChange={(e) => setPayoutAccountName(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
              />
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
            >
              {savingSettings ? 'Saving...' : 'Save Payout Account'}
            </button>
          </form>

          {/* Request Withdrawal */}
          <div className="lg:col-span-6 space-y-4">
            <form
              onSubmit={handleRequestPayout}
              className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Request NPR Withdrawal
                </h2>
                <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  Available: रू {availableBalanceNPR.toLocaleString()}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Amount to Withdraw (NPR)
                </label>
                <input
                  type="number"
                  min={100}
                  max={Math.max(100, availableBalanceNPR)}
                  step={10}
                  placeholder="Minimum रू 100"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
                />
              </div>

              <button
                type="submit"
                disabled={submittingPayout || availableBalanceNPR < 100}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#003893] hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {submittingPayout ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowUpRight className="w-4 h-4" />
                )}
                <span>Withdraw to {payoutGateway.toUpperCase()}</span>
              </button>
            </form>

            {/* Withdrawal History */}
            <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Withdrawal Requests ({payouts.length})
              </h3>
              {payouts.length > 0 ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {payouts.map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                          रू {p.amountNPR.toLocaleString()} · {p.paymentGateway.toUpperCase()}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {p.accountNumber} &middot; {new Date(p.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-bold capitalize text-amber-600 dark:text-amber-400">
                          {p.status}
                        </span>
                        {p.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => cancelPayoutRequest(p.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Cancel payout request"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No payout requests yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
