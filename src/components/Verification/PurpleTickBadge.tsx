import React from 'react';

interface PurpleTickBadgeProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showTooltip?: boolean;
  className?: string;
  withLabel?: boolean;
  labelPosition?: 'right' | 'bottom';
}

export const PurpleTickBadge: React.FC<PurpleTickBadgeProps> = ({
  size = 'sm',
  showTooltip = true,
  className = '',
  withLabel = false,
  labelPosition = 'right',
}) => {
  const sizeMap = {
    xs: { px: 'w-3.5 h-3.5', svg: 14 },
    sm: { px: 'w-4 h-4', svg: 16 },
    md: { px: 'w-5 h-5', svg: 20 },
    lg: { px: 'w-6 h-6', svg: 24 },
    xl: { px: 'w-8 h-8', svg: 32 },
  };

  const currentSize = sizeMap[size];

  const badgeIcon = (
    <span
      className={`inline-flex items-center justify-center shrink-0 group relative select-none ${className}`}
      title={showTooltip ? 'CONNECT NEPAL Verified Purple Tick' : undefined}
    >
      <svg
        className={`${currentSize.px} drop-shadow-sm transition-transform duration-200 group-hover:scale-110`}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="purpleTickGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop stopColor="#9333ea" />
            <stop offset="0.5" stopColor="#a855f7" />
            <stop offset="1" stopColor="#7c3aed" />
          </linearGradient>
          <filter id="purpleGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="1" stdDeviation="1.5" floodColor="#9333ea" floodOpacity="0.45" />
          </filter>
        </defs>

        {/* 12-point scalloped star verification badge */}
        <path
          d="M12 1.5L14.2 3.8L17.3 3.5L18.4 6.5L21.3 7.8L21 10.9L22.8 13.5L21 16.1L21.3 19.2L18.4 20.5L17.3 23.5L14.2 23.2L12 25.5L9.8 23.2L6.7 23.5L5.6 20.5L2.7 19.2L3 16.1L1.2 13.5L3 10.9L2.7 7.8L5.6 6.5L6.7 3.5L9.8 3.8L12 1.5Z"
          transform="scale(0.88) translate(1.6, 1.2)"
          fill="url(#purpleTickGrad)"
          filter="url(#purpleGlow)"
        />

        {/* Center crisp white checkmark */}
        <path
          d="M7.75 12.25L10.5 15L16.25 9.25"
          stroke="#ffffff"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );

  if (withLabel) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 ${
          labelPosition === 'bottom' ? 'flex-col text-center' : ''
        }`}
      >
        {badgeIcon}
        <span className="text-[11px] font-black uppercase tracking-wider bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent">
          Purple Tick
        </span>
      </div>
    );
  }

  return badgeIcon;
};
