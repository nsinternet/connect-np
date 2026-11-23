import React, { useState } from 'react';
import {
  X,
  Check,
  ShieldCheck,
  Sparkles,
  Zap,
  ArrowRight,
  QrCode,
  Copy,
  ExternalLink,
  CreditCard,
  Building2,
  Phone,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Clock,
  Award,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  BadgeTier,
  PaymentGateway,
  VerificationOrder,
} from '../../types';
import {
  VERIFICATION_TIERS,
  NEPALI_GATEWAYS,
  MAJOR_NEPALI_BANKS,
  purchasePurpleTickBadge,
  grantAdminPurpleTick,
} from '../../services/verificationService';
import { PurpleTickBadge } from './PurpleTickBadge';

interface BuyPurpleTickModalProps {
  onClose: () => void;
  onSuccess?: (order: VerificationOrder) => void;
}

export const BuyPurpleTickModal: React.FC<BuyPurpleTickModalProps> = ({
  onClose,
  onSuccess,
}) => {
  const { userProfile, updateProfileData, isAdmin } = useAuth();

  const [selectedTier, setSelectedTier] = useState<BadgeTier>('yearly');
  const [selectedGateway, setSelectedGateway] = useState<PaymentGateway>('esewa');
  const [phoneNumberOrId, setPhoneNumberOrId] = useState(
    userProfile?.phoneNumber || '9841' + Math.floor(100000 + Math.random() * 900000)
  );
  const [selectedBank, setSelectedBank] = useState<string>('Global IME Bank');
  const [accountNumber, setAccountNumber] = useState('00101000001234');
  const [transactionRef, setTransactionRef] = useState('');
  const [otp, setOtp] = useState('');
  const [showOtpStep, setShowOtpStep] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<VerificationOrder | null>(null);

  const tierConfig = VERIFICATION_TIERS[selectedTier];
  const gatewayConfig = NEPALI_GATEWAYS[selectedGateway];

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const handleInitiatePayment = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!phoneNumberOrId.trim()) {
      setError(`Please enter your ${selectedGateway === 'esewa' ? 'eSewa ID' : selectedGateway === 'khalti' ? 'Khalti Mobile' : 'Phone'} Number.`);
      return;
    }

    // Move to simulated OTP / confirmation step for wallets
    if (selectedGateway === 'esewa' || selectedGateway === 'khalti') {
      setShowOtpStep(true);
      setOtp('882914'); // Default simulated OTP
    } else {
      // Mobile banking direct verify
      handleFinalizePayment();
    }
  };

  const handleFinalizePayment = async () => {
    if (!userProfile) return;
    setError(null);
    setLoading(true);

    try {
      const order = await purchasePurpleTickBadge({
        user: userProfile,
        tier: selectedTier,
        gateway: selectedGateway,
        gatewayAccountOrPhone: phoneNumberOrId,
        bankName: selectedGateway === 'mobile_banking' ? selectedBank : undefined,
        transactionRef: transactionRef.trim() || undefined,
      });

      // Update local profile state as well
      await updateProfileData({
        isVerified: true,
        verifiedBadgeType: 'purple_tick',
        badgeTier: selectedTier,
        badgePurchasedAt: order.purchasedAt,
        badgeExpiresAt: order.expiresAt || 'permanent',
        verificationPaymentMethod: selectedGateway,
        verificationTxnId: order.transactionId,
      });

      setCompletedOrder(order);
      if (onSuccess) {
        onSuccess(order);
      }
    } catch (err: any) {
      console.error('Payment error:', err);
      setError(err?.message || 'Payment processing failed. Please try again or contact support.');
    } finally {
      setLoading(false);
    }
  };

  const handleGrantAdminAccess = async () => {
    if (!userProfile) return;
    setError(null);
    setLoading(true);
    try {
      const order = await grantAdminPurpleTick(userProfile);
      await updateProfileData({
        isVerified: true,
        verifiedBadgeType: 'purple_tick',
        badgeTier: 'lifetime',
        badgePurchasedAt: order.purchasedAt,
        badgeExpiresAt: 'permanent',
        verificationPaymentMethod: 'mobile_banking',
        verificationTxnId: order.transactionId,
      });
      setCompletedOrder(order);
      if (onSuccess) {
        onSuccess(order);
      }
    } catch (err: any) {
      console.error('Admin grant error:', err);
      setError(err?.message || 'Failed to activate admin verification.');
    } finally {
      setLoading(false);
    }
  };

  const isAlreadyVerified = Boolean(
    userProfile?.isVerified && userProfile?.verifiedBadgeType === 'purple_tick'
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-gray-950/80 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-2xl bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-100 dark:border-gray-800 p-5 sm:p-7 relative my-6 transition-all">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {completedOrder ? (
          /* ================= SUCCESS CONFIRMATION ================= */
          <div className="text-center py-6 space-y-5 animate-fadeIn">
            <div className="inline-flex relative">
              <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-purple-600 via-fuchsia-600 to-indigo-600 flex items-center justify-center text-white shadow-xl shadow-purple-500/30">
                <PurpleTickBadge size="xl" showTooltip={false} />
              </div>
              <div className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-emerald-500 text-white shadow-md">
                <Check className="w-4 h-4 stroke-[3]" />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60 px-3 py-1 rounded-full border border-purple-200 dark:border-purple-800">
                Payment Received · NPR {completedOrder.amountNPR}
              </span>
              <h2 className="text-2xl font-black text-gray-900 dark:text-white">
                You are Verified with the Purple Tick!
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 max-w-md mx-auto">
                Congratulations! The official Purple Tick badge is now live on your profile, messages, posts, calls, and stories across CONNECT NEPAL.
              </p>
            </div>

            {/* Receipt Summary Card */}
            <div className="bg-gray-50 dark:bg-gray-800/60 rounded-2xl p-4 border border-gray-200 dark:border-gray-700 max-w-md mx-auto text-left text-xs space-y-2">
              <div className="flex justify-between pb-2 border-b border-gray-200 dark:border-gray-700 font-bold">
                <span className="text-gray-500 dark:text-gray-400">Transaction ID</span>
                <span className="font-mono text-purple-600 dark:text-purple-400 select-all">
                  {completedOrder.transactionId}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Plan</span>
                <span className="font-bold text-gray-800 dark:text-gray-200">
                  {VERIFICATION_TIERS[completedOrder.badgeTier].name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Amount Paid</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  रू {completedOrder.amountNPR} NPR
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Payment Gateway</span>
                <span className="font-bold text-gray-800 dark:text-gray-200 uppercase">
                  {completedOrder.paymentGateway.replace('_', ' ')}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-gray-200 dark:border-gray-700">
                <span className="text-gray-500 dark:text-gray-400">Valid Through</span>
                <span className="font-bold text-gray-800 dark:text-gray-200">
                  {completedOrder.expiresAt
                    ? new Date(completedOrder.expiresAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : 'Lifetime (Never Expires)'}
                </span>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-8 py-3 rounded-2xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-indigo-600 hover:opacity-95 text-white font-bold text-xs shadow-lg shadow-purple-500/25 transition-all cursor-pointer"
              >
                Go to Profile & Explore
              </button>
            </div>
          </div>
        ) : (
          /* ================= MAIN CHECKOUT SCREEN ================= */
          <div className="space-y-5">
            {/* Modal Header */}
            <div className="flex items-center gap-3.5 pb-4 border-b border-gray-100 dark:border-gray-800">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-purple-500/20 shrink-0">
                <PurpleTickBadge size="lg" showTooltip={false} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-black text-gray-900 dark:text-white">
                    Buy Verified Badge
                  </h2>
                  <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                    Purple Tick
                  </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Official Nepali Currency (NPR) Payment via eSewa, Khalti & Mobile Banking
                </p>
              </div>
            </div>

            {/* Admin Complimentary Purple Tick Access Card */}
            {isAdmin && (
              <div className="p-4 bg-gradient-to-r from-amber-500/10 via-purple-500/15 to-indigo-500/10 border-2 border-amber-400/60 dark:border-amber-500/40 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 text-xs shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-purple-600 text-white flex items-center justify-center shrink-0 shadow-md">
                    <PurpleTickBadge size="sm" showTooltip={false} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-gray-900 dark:text-white text-sm">
                        Admin Privileges Active
                      </span>
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500 text-white">
                        Free Lifetime Access
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600 dark:text-gray-300 mt-0.5 leading-relaxed">
                      As an Administrator ({userProfile?.email || 'Admin'}), you get full verified Purple Tick status without paying any fee.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleGrantAdminAccess}
                  disabled={loading}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:opacity-95 text-white font-bold text-xs shadow-md shadow-purple-500/25 shrink-0 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <PurpleTickBadge size="xs" showTooltip={false} />
                  <span>
                    {userProfile?.isVerified && userProfile?.verifiedBadgeType === 'purple_tick'
                      ? '✓ Re-sync Free Access'
                      : 'Activate Free Purple Tick'}
                  </span>
                </button>
              </div>
            )}

            {isAlreadyVerified && !isAdmin && (
              <div className="p-3 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 rounded-2xl flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <PurpleTickBadge size="sm" />
                  <span className="text-purple-900 dark:text-purple-200 font-semibold">
                    You currently have an active Purple Tick badge!
                  </span>
                </div>
                <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400">
                  {userProfile?.badgeTier ? VERIFICATION_TIERS[userProfile.badgeTier]?.name : 'Active'}
                </span>
              </div>
            )}

            {/* Step 1: Select Plan Tier (in NPR) */}
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-2">
                1. Select Verification Plan (Nepali Rupees)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(Object.keys(VERIFICATION_TIERS) as BadgeTier[]).map((tierKey) => {
                  const tier = VERIFICATION_TIERS[tierKey];
                  const isSelected = selectedTier === tierKey;
                  return (
                    <button
                      key={tierKey}
                      type="button"
                      onClick={() => {
                        setSelectedTier(tierKey);
                        setShowOtpStep(false);
                      }}
                      className={`relative text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-purple-500 bg-purple-50/60 dark:bg-purple-950/40 ring-2 ring-purple-500/20'
                          : 'border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700 bg-white dark:bg-gray-800/60'
                      }`}
                    >
                      {tier.popular && (
                        <span className="absolute -top-2.5 right-3 text-[10px] font-black uppercase tracking-wider bg-gradient-to-r from-purple-600 to-pink-500 text-white px-2 py-0.5 rounded-full shadow-sm">
                          Popular
                        </span>
                      )}
                      {tier.savingsBadge && !tier.popular && (
                        <span className="absolute -top-2.5 right-3 text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white px-2 py-0.5 rounded-full shadow-sm">
                          {tier.savingsBadge}
                        </span>
                      )}

                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-gray-900 dark:text-white">
                          {tier.name}
                        </span>
                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            isSelected
                              ? 'border-purple-600 bg-purple-600 text-white'
                              : 'border-gray-300 dark:border-gray-600'
                          }`}
                        >
                          {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </div>
                      </div>

                      <div className="mt-2 flex items-baseline gap-1">
                        <span className="text-lg font-black text-gray-900 dark:text-white">
                          रू {tier.amountNPR.toLocaleString()}
                        </span>
                        <span className="text-[11px] text-gray-500 dark:text-gray-400">
                          NPR {tier.billingPeriod}
                        </span>
                      </div>

                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 leading-relaxed">
                        {tier.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Select Nepali Payment Gateway */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                  2. Choose Nepali Payment Gateway
                </label>
                <span className="text-[11px] text-gray-400 font-medium">Instant Activation</span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                {/* eSewa */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGateway('esewa');
                    setShowOtpStep(false);
                  }}
                  className={`p-3 rounded-2xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                    selectedGateway === 'esewa'
                      ? 'border-[#60bb46] bg-green-50/70 dark:bg-green-950/40 ring-2 ring-[#60bb46]/30'
                      : 'border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700 bg-white dark:bg-gray-800/60'
                  }`}
                >
                  <div className="w-8 h-8 rounded-xl bg-[#60bb46] text-white flex items-center justify-center font-black text-xs shadow-sm">
                    eS
                  </div>
                  <span className="font-bold text-xs text-gray-900 dark:text-white">eSewa</span>
                  <span className="text-[10px] text-gray-400 hidden sm:block">नेपालको पहिलो वालेट</span>
                </button>

                {/* Khalti */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGateway('khalti');
                    setShowOtpStep(false);
                  }}
                  className={`p-3 rounded-2xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                    selectedGateway === 'khalti'
                      ? 'border-[#5c2d91] bg-purple-50/70 dark:bg-purple-950/40 ring-2 ring-[#5c2d91]/30'
                      : 'border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700 bg-white dark:bg-gray-800/60'
                  }`}
                >
                  <div className="w-8 h-8 rounded-xl bg-[#5c2d91] text-white flex items-center justify-center font-black text-xs shadow-sm">
                    Kh
                  </div>
                  <span className="font-bold text-xs text-gray-900 dark:text-white">Khalti</span>
                  <span className="text-[10px] text-gray-400 hidden sm:block">खल्ती वालेट</span>
                </button>

                {/* Mobile Banking */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGateway('mobile_banking');
                    setShowOtpStep(false);
                  }}
                  className={`p-3 rounded-2xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                    selectedGateway === 'mobile_banking'
                      ? 'border-red-500 bg-red-50/70 dark:bg-red-950/40 ring-2 ring-red-500/30'
                      : 'border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700 bg-white dark:bg-gray-800/60'
                  }`}
                >
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-red-600 to-amber-600 text-white flex items-center justify-center shadow-sm">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <span className="font-bold text-xs text-gray-900 dark:text-white text-center leading-tight">
                    Mobile Banking
                  </span>
                  <span className="text-[10px] text-gray-400 hidden sm:block">Fonepay / Banks</span>
                </button>
              </div>
            </div>

            {/* Step 3: Gateway Specific Payment Inputs & QR option */}
            <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700/80 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: gatewayConfig.brandColor }}
                  />
                  <span className="font-bold text-xs text-gray-900 dark:text-white">
                    {gatewayConfig.name} ({gatewayConfig.nepaliName})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQrModal(!showQrModal)}
                  className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>{showQrModal ? 'Hide QR' : 'Scan QR Code'}</span>
                </button>
              </div>

              {/* QR Code Display Card when toggled */}
              {showQrModal && (
                <div className="p-3.5 bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 text-center space-y-2 animate-fadeIn">
                  <div className="inline-block p-2 bg-white rounded-lg shadow-sm border border-gray-200">
                    {/* SVG generated dynamic QR representation */}
                    <svg className="w-32 h-32 mx-auto" viewBox="0 0 100 100" fill="none">
                      <rect width="100" height="100" fill="#ffffff" />
                      {/* Top left finder */}
                      <rect x="8" y="8" width="24" height="24" rx="3" fill="#1e1e1e" />
                      <rect x="13" y="13" width="14" height="14" fill="#ffffff" />
                      <rect x="16" y="16" width="8" height="8" fill={gatewayConfig.brandColor} />
                      {/* Top right finder */}
                      <rect x="68" y="8" width="24" height="24" rx="3" fill="#1e1e1e" />
                      <rect x="73" y="13" width="14" height="14" fill="#ffffff" />
                      <rect x="76" y="16" width="8" height="8" fill={gatewayConfig.brandColor} />
                      {/* Bottom left finder */}
                      <rect x="8" y="68" width="24" height="24" rx="3" fill="#1e1e1e" />
                      <rect x="13" y="73" width="14" height="14" fill="#ffffff" />
                      <rect x="16" y="76" width="8" height="8" fill={gatewayConfig.brandColor} />
                      {/* Simulated QR pattern matrix */}
                      <rect x="38" y="10" width="6" height="6" fill="#1e1e1e" />
                      <rect x="48" y="14" width="6" height="6" fill="#1e1e1e" />
                      <rect x="58" y="10" width="6" height="6" fill="#1e1e1e" />
                      <rect x="38" y="24" width="6" height="6" fill="#1e1e1e" />
                      <rect x="52" y="24" width="6" height="6" fill="#1e1e1e" />
                      <rect x="12" y="38" width="6" height="6" fill="#1e1e1e" />
                      <rect x="22" y="44" width="6" height="6" fill="#1e1e1e" />
                      <rect x="34" y="38" width="12" height="12" fill={gatewayConfig.brandColor} rx="2" />
                      <rect x="52" y="38" width="6" height="6" fill="#1e1e1e" />
                      <rect x="64" y="42" width="6" height="6" fill="#1e1e1e" />
                      <rect x="78" y="38" width="6" height="6" fill="#1e1e1e" />
                      <rect x="88" y="44" width="6" height="6" fill="#1e1e1e" />
                      <rect x="38" y="56" width="6" height="6" fill="#1e1e1e" />
                      <rect x="48" y="52" width="8" height="8" fill="#1e1e1e" />
                      <rect x="62" y="56" width="6" height="6" fill="#1e1e1e" />
                      <rect x="38" y="68" width="6" height="6" fill="#1e1e1e" />
                      <rect x="50" y="72" width="6" height="6" fill="#1e1e1e" />
                      <rect x="68" y="68" width="6" height="6" fill="#1e1e1e" />
                      <rect x="78" y="74" width="6" height="6" fill="#1e1e1e" />
                      <rect x="86" y="86" width="6" height="6" fill="#1e1e1e" />
                      <rect x="56" y="84" width="6" height="6" fill="#1e1e1e" />
                      <rect x="40" y="86" width="6" height="6" fill="#1e1e1e" />
                    </svg>
                  </div>
                  <div className="text-[11px] text-gray-600 dark:text-gray-300">
                    <p className="font-bold">
                      Scan with {gatewayConfig.name} or Mobile Banking App
                    </p>
                    <p className="text-gray-400 mt-0.5">
                      Amount: <strong className="text-purple-600 dark:text-purple-400">रू {tierConfig.amountNPR} NPR</strong> · Remarks: <code className="bg-gray-100 dark:bg-gray-800 px-1 py-0.5 rounded font-mono">PURPLE-TICK</code>
                    </p>
                  </div>
                </div>
              )}

              {/* Gateway-specific fields */}
              {selectedGateway === 'esewa' && (
                <div className="space-y-2">
                  <label className="block text-[11px] font-bold text-gray-700 dark:text-gray-300">
                    eSewa ID / Mobile Number (98XXXXXXXX)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={phoneNumberOrId}
                      onChange={(e) => setPhoneNumberOrId(e.target.value)}
                      placeholder="98XXXXXXXX or user@esewa.com.np"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#60bb46]"
                    />
                  </div>
                  <p className="text-[10px] text-gray-400">
                    Merchant: {gatewayConfig.merchantName} ({gatewayConfig.merchantId})
                  </p>
                </div>
              )}

              {selectedGateway === 'khalti' && (
                <div className="space-y-2">
                  <label className="block text-[11px] font-bold text-gray-700 dark:text-gray-300">
                    Khalti Registered Mobile Number
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={phoneNumberOrId}
                      onChange={(e) => setPhoneNumberOrId(e.target.value)}
                      placeholder="98XXXXXXXX"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5c2d91]"
                    />
                  </div>
                  <p className="text-[10px] text-gray-400">
                    Merchant: {gatewayConfig.merchantName} ({gatewayConfig.merchantId})
                  </p>
                </div>
              )}

              {selectedGateway === 'mobile_banking' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 dark:text-gray-300 mb-1">
                      Select Nepali Bank (Fonepay / ConnectIPS)
                    </label>
                    <select
                      value={selectedBank}
                      onChange={(e) => setSelectedBank(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                    >
                      {MAJOR_NEPALI_BANKS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 dark:text-gray-300 mb-1">
                      Account / Mobile Number
                    </label>
                    <input
                      type="text"
                      value={phoneNumberOrId}
                      onChange={(e) => setPhoneNumberOrId(e.target.value)}
                      placeholder="Bank account or registered mobile"
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 dark:text-gray-300 mb-1">
                      Transaction Reference / Remarks (Optional)
                    </label>
                    <input
                      type="text"
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      placeholder="e.g. FONEPAY-TXN-129482"
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                </div>
              )}

              {/* OTP Simulation Confirmation Step */}
              {showOtpStep && (
                <div className="p-3 bg-white dark:bg-gray-900 rounded-xl border border-purple-200 dark:border-purple-800 space-y-2 animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-900 dark:text-white">
                      Enter OTP Verification Code
                    </span>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      Demo OTP auto-filled
                    </span>
                  </div>
                  <input
                    type="text"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    maxLength={6}
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-center font-mono tracking-widest text-sm font-bold text-purple-600 dark:text-purple-400"
                  />
                  <p className="text-[10px] text-gray-400">
                    A verification token has been simulated for {phoneNumberOrId}. Click confirm below to complete transaction.
                  </p>
                </div>
              )}
            </div>

            {/* Error Message */}
            {error && (
              <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Pricing Summary & Checkout Button */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-gray-100 dark:border-gray-800">
              <div>
                <span className="text-[11px] text-gray-500 dark:text-gray-400">Total Due (NPR)</span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-gray-900 dark:text-white">
                    रू {tierConfig.amountNPR.toLocaleString()}
                  </span>
                  <span className="text-xs text-purple-600 dark:text-purple-400 font-bold uppercase">
                    {selectedGateway.replace('_', ' ')}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                >
                  Cancel
                </button>

                {showOtpStep ? (
                  <button
                    type="button"
                    onClick={handleFinalizePayment}
                    disabled={loading || !otp.trim()}
                    className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-indigo-600 hover:opacity-95 text-white font-bold text-xs shadow-lg shadow-purple-500/25 flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? (
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>Confirm & Activate Purple Tick</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleInitiatePayment}
                    disabled={loading}
                    className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-indigo-600 hover:opacity-95 text-white font-bold text-xs shadow-lg shadow-purple-500/25 flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    <span>
                      Pay रू {tierConfig.amountNPR.toLocaleString()} via {gatewayConfig.name}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Privileges summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-gray-100 dark:border-gray-800 text-[10px] text-gray-500 dark:text-gray-400">
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span>Purple Tick Profile</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span>Priority Search & Explore</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span>HD Audio/Video Calls</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span>Anti-Impersonation</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
