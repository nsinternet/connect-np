import React, { useEffect, useState } from 'react';
import {
  PlayCircle,
  Megaphone,
  Coins,
  CheckCircle2,
  AlertCircle,
  Loader2,
  PauseCircle,
  Trash2,
  Eye,
  MousePointerClick,
  Plus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AdCampaign, CreatorTransaction, PaymentGateway } from '../../types';
import {
  AD_CAMPAIGN_PACKAGES,
  AdPackage,
  DAILY_AD_REWARD_LIMIT,
  createAdCampaign,
  deleteAdCampaign,
  getTodayAdRewardStats,
  resolveAdImage,
  subscribeToMyAdCampaigns,
  toggleAdCampaignStatus,
} from '../../services/adService';
import { saveMonetizationSettings } from '../../services/monetizationService';

interface AdsEarnPanelProps {
  activeAds: AdCampaign[];
  transactions: CreatorTransaction[];
  onWatchRewardedAd: (ad: AdCampaign) => void;
  computedTier: 'starter' | 'rising' | 'partner';
}

export const AdsEarnPanel: React.FC<AdsEarnPanelProps> = ({
  activeAds,
  transactions,
  onWatchRewardedAd,
  computedTier,
}) => {
  const { currentUser, userProfile } = useAuth();
  const [myCampaigns, setMyCampaigns] = useState<AdCampaign[]>([]);
  const [togglingAds, setTogglingAds] = useState(false);

  // Create campaign form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [advertiserName, setAdvertiserName] = useState(userProfile?.fullName || '');
  const [headline, setHeadline] = useState('');
  const [description, setDescription] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Visit Now');
  const [placement, setPlacement] = useState<AdCampaign['placement']>('feed');
  const [creativeTheme, setCreativeTheme] = useState<AdCampaign['creativeTheme']>('tourism');
  const [selectedPkg, setSelectedPkg] = useState<AdPackage>(AD_CAMPAIGN_PACKAGES[0]);
  const [gateway, setGateway] = useState<PaymentGateway>('esewa');
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    const unsub = subscribeToMyAdCampaigns(currentUser.uid, setMyCampaigns);
    return () => unsub();
  }, [currentUser?.uid]);

  useEffect(() => {
    if (feedback?.type !== 'success') return;
    const t = window.setTimeout(() => setFeedback(null), 3500);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const stats = getTodayAdRewardStats(transactions);
  const adsEnabled = Boolean(userProfile?.adsEnabled ?? true);
  const rewardableAds = activeAds.filter((a) => a.rewardPerViewNPR > 0);

  const handleToggleInAppAds = async () => {
    if (!currentUser || togglingAds) return;
    setTogglingAds(true);
    setFeedback(null);
    try {
      await saveMonetizationSettings(currentUser.uid, {
        monetizationEnabled: Boolean(userProfile?.monetizationEnabled ?? true),
        adsEnabled: !adsEnabled,
        monetizationTier: computedTier,
      });
      setFeedback({
        type: 'success',
        text: !adsEnabled
          ? 'In-App Ad Revenue Sharing enabled! Sponsored ads on your content earn NPR.'
          : 'In-App Ad Revenue Sharing paused.',
      });
    } catch (err) {
      console.error('Failed to update ad setting:', err);
      setFeedback({ type: 'error', text: 'Could not update ad revenue setting.' });
    } finally {
      setTogglingAds(false);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || creating) return;
    if (!advertiserName.trim() || !headline.trim() || !description.trim()) {
      setFeedback({ type: 'error', text: 'Please fill out advertiser name, headline, and description.' });
      return;
    }

    setCreating(true);
    setFeedback(null);
    try {
      await createAdCampaign({
        user: userProfile,
        advertiserName,
        headline,
        description,
        ctaLabel,
        placement,
        creativeTheme,
        pkg: selectedPkg,
        paymentGateway: gateway,
      });
      setHeadline('');
      setDescription('');
      setShowCreateForm(false);
      setFeedback({
        type: 'success',
        text: `Ad campaign published live across CONNECT NEPAL (${selectedPkg.label} · रू ${selectedPkg.budgetNPR})!`,
      });
    } catch (err) {
      console.error('Create campaign error:', err);
      setFeedback({ type: 'error', text: 'Could not publish ad campaign. Please try again.' });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (ad: AdCampaign) => {
    try {
      const next = ad.status === 'active' ? 'paused' : 'active';
      await toggleAdCampaignStatus(ad.id, next);
      setFeedback({
        type: 'success',
        text: next === 'active' ? 'Campaign resumed and live in app.' : 'Campaign paused.',
      });
    } catch (err) {
      console.error('Toggle campaign failed:', err);
      setFeedback({ type: 'error', text: 'Could not update campaign status.' });
    }
  };

  const handleDeleteCampaign = async (adId: string) => {
    try {
      await deleteAdCampaign(adId);
      setFeedback({ type: 'success', text: 'Ad campaign removed.' });
    } catch (err) {
      console.error('Delete campaign failed:', err);
      setFeedback({ type: 'error', text: 'Could not delete campaign.' });
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Top Row: In-Stream Ad Revenue Sharing & Daily Ad Earnings Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
              Watch &amp; Earn Program · Daily NPR Rewards
            </p>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Watch Sponsored Spotlights &amp; Earn Real NPR
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Watch verified Nepali brand spotlights for 8 seconds to credit रू 10 – रू 25 straight into your CONNECT NEPAL wallet. Withdraw to eSewa, Khalti, or Bank once you reach रू 100.
            </p>
          </div>

          <div className="pt-2 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-700 dark:text-slate-300 tabular-nums">
                Today&apos;s Progress: {stats.claimedTodayCount} / {DAILY_AD_REWARD_LIMIT} ads watched
              </span>
              <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                +रू {stats.claimedTodayNPR} today · रू {stats.totalAdEarnedNPR} lifetime
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#003893] to-amber-500 transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.round((stats.claimedTodayCount / DAILY_AD_REWARD_LIMIT) * 100))}%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#003893] dark:text-blue-400">
              In-Stream Creator Ad Share
            </p>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Show Ads on Your Feed &amp; Profile
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Allow CONNECT NEPAL partner ads alongside your posts and profile stream to share ad revenue in NPR.
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Status:{' '}
              <span className={adsEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}>
                {adsEnabled ? 'Active (55% Creator Share)' : 'Paused'}
              </span>
            </span>
            <button
              type="button"
              disabled={togglingAds}
              onClick={handleToggleInAppAds}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                adsEnabled
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[#003893] hover:bg-[#002c73] text-white'
              }`}
            >
              {togglingAds ? 'Saving...' : adsEnabled ? 'Ads Enabled' : 'Enable Ads'}
            </button>
          </div>
        </div>
      </div>

      {/* Rewarded Ads Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Available Sponsored Ads to Watch &amp; Earn
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Complete an 8-second spotlight to credit NPR immediately to your balance
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            {stats.remainingToday} slots left today
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {rewardableAds.map((ad) => {
            const alreadyEarned = stats.claimedAdIdsToday.has(ad.id);
            const imgSrc = resolveAdImage(ad);
            return (
              <div
                key={ad.id}
                className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-[16/9] bg-gradient-to-br from-[#003893] to-[#DC143C]">
                    <img
                      src={imgSrc}
                      alt={ad.headline}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                    <span className="absolute bottom-2.5 left-3.5 text-[11px] font-bold text-white">
                      {ad.advertiserName}
                    </span>
                    <span className="absolute bottom-2.5 right-3.5 text-xs font-mono font-extrabold text-amber-300 tabular-nums">
                      +रू {ad.rewardPerViewNPR}
                    </span>
                  </div>

                  <div className="p-4 space-y-1.5">
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white leading-snug line-clamp-2">
                      {ad.headline}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {ad.description}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-1">
                  {alreadyEarned ? (
                    <div className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Earned +रू {ad.rewardPerViewNPR} Today</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={stats.remainingToday <= 0}
                      onClick={() => onWatchRewardedAd(ad)}
                      className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <PlayCircle className="w-4 h-4 shrink-0" />
                      <span className="tabular-nums">
                        {stats.remainingToday <= 0
                          ? 'Daily Limit Reached'
                          : `Watch 8s · Earn रू ${ad.rewardPerViewNPR}`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Advertiser Studio: Publish & Manage Live App Ads */}
      <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#003893] dark:text-blue-400">
              <Megaphone className="w-4 h-4" />
              <span>CONNECT NEPAL Ads Manager</span>
            </div>
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
              Promote Your Brand or Channel Across the App
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Launch live native feed ads, Patro banners, or rewarded spotlights billed in NPR.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{showCreateForm ? 'Close Campaign Form' : 'Create New Ad'}</span>
          </button>
        </div>

        {showCreateForm && (
          <form
            onSubmit={handleCreateCampaign}
            className="pt-5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-5"
          >
            <div className="lg:col-span-7 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Brand / Advertiser Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={advertiserName}
                    onChange={(e) => setAdvertiserName(e.target.value)}
                    placeholder="e.g., Kathmandu Roasters"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Call-to-Action Button
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="e.g., Order Now"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Ad Headline
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="e.g., Dashain Special 25% Off Across Nepal"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Ad Description
                </label>
                <textarea
                  required
                  rows={2}
                  maxLength={300}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your product, offer, or event for CONNECT NEPAL users..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#003893] resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Ad Placement
                  </label>
                  <select
                    value={placement}
                    onChange={(e) => setPlacement(e.target.value as AdCampaign['placement'])}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
                  >
                    <option value="feed">Home Feed Native Card</option>
                    <option value="banner">Patro &amp; Explore Banner</option>
                    <option value="rewarded">Rewarded Spotlight (Watch &amp; Earn)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Visual Creative Theme
                  </label>
                  <select
                    value={creativeTheme}
                    onChange={(e) => setCreativeTheme(e.target.value as AdCampaign['creativeTheme'])}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
                  >
                    <option value="tourism">Nepal Travel &amp; Pokhara Golden Hour</option>
                    <option value="coffee">Himalayan Lifestyle &amp; Cafe</option>
                    <option value="fintech">Digital Tech &amp; Commerce</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-3.5">
              <div>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Select Budget Package (NPR)
                </p>
                <div className="space-y-2">
                  {AD_CAMPAIGN_PACKAGES.map((pkg) => (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPkg(pkg)}
                      className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        selectedPkg.id === pkg.id
                          ? 'bg-blue-50/70 dark:bg-blue-950/35 border-[#003893] dark:border-blue-500'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {pkg.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {pkg.estimatedImpressions} · Viewer reward रू {pkg.defaultRewardNPR}
                        </p>
                      </div>
                      <span className="font-mono font-extrabold text-sm text-[#003893] dark:text-blue-400 tabular-nums shrink-0">
                        रू {pkg.budgetNPR}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'esewa', label: 'eSewa' },
                    { id: 'khalti', label: 'Khalti' },
                    { id: 'mobile_banking', label: 'Bank' },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGateway(g.id)}
                    className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      gateway === g.id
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
                disabled={creating}
                className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-[#DC143C] hover:bg-[#b81031] disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {creating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Publishing Ad...</span>
                  </>
                ) : (
                  <>
                    <Coins className="w-4 h-4" />
                    <span className="tabular-nums">
                      Launch Ad Campaign · रू {selectedPkg.budgetNPR}
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* My Live Campaigns Table */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Your Ad Campaigns ({myCampaigns.length})
          </h4>

          {myCampaigns.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
              You haven&apos;t launched an ad campaign yet. Click &ldquo;Create New Ad&rdquo; above to reach users across CONNECT NEPAL.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {myCampaigns.map((ad) => {
                const ctr =
                  ad.impressionsCount > 0
                    ? ((ad.clicksCount / ad.impressionsCount) * 100).toFixed(1)
                    : '0.0';
                return (
                  <div
                    key={ad.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          {ad.headline}
                        </span>
                        <span
                          className={`text-[11px] font-bold ${
                            ad.status === 'active'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          · {ad.status === 'active' ? 'Live' : 'Paused'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                        <span>{ad.advertiserName}</span>
                        <span>Placement: {ad.placement}</span>
                        <span className="inline-flex items-center gap-1">
                          <Eye className="w-3.5 h-3.5" />
                          {ad.impressionsCount} views
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MousePointerClick className="w-3.5 h-3.5" />
                          {ad.clicksCount} clicks ({ctr}% CTR)
                        </span>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                          Budget: रू {ad.budgetNPR}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(ad)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        {ad.status === 'active' ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>Resume</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteCampaign(ad.id)}
                        aria-label="Delete campaign"
                        className="min-h-[38px] min-w-[38px] p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
