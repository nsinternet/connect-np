import React, { useState } from 'react';
import { X, Coins, CheckCircle2, AlertCircle, Loader2, HeartHandshake } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  CREATOR_GIFT_OPTIONS,
  CreatorGiftOption,
  sendCreatorTip,
} from '../../services/monetizationService';
import { PaymentGateway } from '../../types';

interface TipCreatorModalProps {
  creatorId: string;
  creatorName: string;
  postId?: string;
  onClose: () => void;
}

export const TipCreatorModal: React.FC<TipCreatorModalProps> = ({
  creatorId,
  creatorName,
  postId,
  onClose,
}) => {
  const { userProfile } = useAuth();
  const [selectedGift, setSelectedGift] = useState<CreatorGiftOption>(CREATOR_GIFT_OPTIONS[1]);
  const [gateway, setGateway] = useState<PaymentGateway>('esewa');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successTxnId, setSuccessTxnId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const txn = await sendCreatorTip({
        fromUser: userProfile,
        toUserId: creatorId,
        toUserName: creatorName,
        postId,
        gift: selectedGift,
        paymentGateway: gateway,
        message: note,
      });
      setSuccessTxnId(txn.transactionId);
    } catch (err) {
      console.error('Failed to send tip:', err);
      setErrorMsg('Could not complete support payment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                Support {creatorName}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Send a Nepali Creator Tip in NPR (रू)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            aria-label="Close support modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {successTxnId ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                रू {selectedGift.amountNPR} Sent!
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {creatorName} received your <strong>{selectedGift.label}</strong> gift via{' '}
                {gateway.toUpperCase()}.
              </p>
              <p className="text-[11px] font-mono text-slate-400 mt-2">
                Receipt: {successTxnId}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#003893] hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSend} className="p-6 space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Gift Selection Grid */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                Choose Gift Amount (NPR)
              </label>
              <div className="grid grid-cols-2 gap-2">
                {CREATOR_GIFT_OPTIONS.map((gift) => {
                  const active = selectedGift.id === gift.id;
                  return (
                    <button
                      key={gift.id}
                      type="button"
                      onClick={() => setSelectedGift(gift)}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 ring-1 ring-amber-500'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {gift.label}
                        </span>
                        <span className="text-xs font-extrabold font-mono text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                          रू {gift.amountNPR}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {gift.labelNp} · {gift.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Nepal Payment Gateway */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                Payment Method
              </label>
              <div className="grid grid-cols-3 gap-2">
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
                    onClick={() => setGateway(g.id)}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      gateway === g.id
                        ? 'bg-[#003893] text-white border-[#003893]'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Note */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Message for {creatorName} (optional)
              </label>
              <input
                type="text"
                maxLength={200}
                placeholder="Keep creating great content!"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] py-2.5 rounded-xl bg-gradient-to-r from-[#003893] to-[#DC143C] hover:opacity-95 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-opacity cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Coins className="w-4 h-4" />
              )}
              <span>Send रू {selectedGift.amountNPR} Support</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
