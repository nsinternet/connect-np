import React, { useEffect, useRef } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

export type AdSensePlacement = 'feed' | 'banner' | 'news';

const CLIENT_ID_PATTERN = /^ca-pub-\d{10,20}$/;
const SLOT_ID_PATTERN = /^\d{6,20}$/;

function getAdSenseClientId(): string {
  const raw = (import.meta.env.VITE_ADSENSE_CLIENT_ID as string | undefined)?.trim() || '';
  return CLIENT_ID_PATTERN.test(raw) ? raw : '';
}

function getSlotIdForPlacement(placement: AdSensePlacement, explicitSlot?: string): string {
  const candidate =
    explicitSlot?.trim() ||
    (placement === 'feed'
      ? (import.meta.env.VITE_ADSENSE_SLOT_FEED as string | undefined)?.trim()
      : placement === 'news'
      ? ((import.meta.env.VITE_ADSENSE_SLOT_NEWS as string | undefined)?.trim() ||
        (import.meta.env.VITE_ADSENSE_SLOT_BANNER as string | undefined)?.trim())
      : (import.meta.env.VITE_ADSENSE_SLOT_BANNER as string | undefined)?.trim()) ||
    '';

  return SLOT_ID_PATTERN.test(candidate) ? candidate : '';
}

export function isAdSenseConfigured(): boolean {
  return Boolean(getAdSenseClientId());
}

/**
 * Injects the official Google AdSense <meta name="google-adsense-account"> tag
 * and adsbygoogle.js script once when a valid VITE_ADSENSE_CLIENT_ID is set.
 * Safe to call on app startup for site verification and Google Auto Ads.
 */
export function initGoogleAdSenseScript(): void {
  if (typeof document === 'undefined') return;
  const clientId = getAdSenseClientId();
  if (!clientId) return;

  // Add account verification meta tag if not present
  if (!document.querySelector('meta[name="google-adsense-account"]')) {
    const meta = document.createElement('meta');
    meta.name = 'google-adsense-account';
    meta.content = clientId;
    document.head.appendChild(meta);
  }

  // Inject adsbygoogle.js script once
  const scriptId = 'google-adsense-script';
  if (!document.getElementById(scriptId)) {
    const script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      clientId
    )}`;
    document.head.appendChild(script);
  }
}

interface GoogleAdSenseUnitProps {
  placement: AdSensePlacement;
  slotId?: string;
  className?: string;
}

export const GoogleAdSenseUnit: React.FC<GoogleAdSenseUnitProps> = ({
  placement,
  slotId,
  className = '',
}) => {
  const clientId = getAdSenseClientId();
  const resolvedSlot = getSlotIdForPlacement(placement, slotId);
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!clientId || !resolvedSlot || pushedRef.current) return;

    initGoogleAdSenseScript();
    pushedRef.current = true;

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (err) {
      console.warn('Google AdSense slot push skipped:', err);
    }
  }, [clientId, resolvedSlot]);

  // Do not render an empty container if AdSense client/slot env vars are not configured yet
  if (!clientId || !resolvedSlot) {
    return null;
  }

  const adFormat = placement === 'feed' ? 'fluid' : 'auto';
  const layoutProps =
    placement === 'feed' ? { 'data-ad-layout': 'in-article' } : {};

  return (
    <aside
      aria-label="Google Advertisement"
      className={`bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-3 sm:p-4 shadow-sm overflow-hidden ${className}`}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
          Advertisement · Google AdSense
        </span>
      </div>
      <div className="min-h-[90px] w-full flex items-center justify-center overflow-hidden">
        <ins
          className="adsbygoogle block w-full"
          data-ad-client={clientId}
          data-ad-slot={resolvedSlot}
          data-ad-format={adFormat}
          data-full-width-responsive="true"
          {...layoutProps}
        />
      </div>
    </aside>
  );
};
