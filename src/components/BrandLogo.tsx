import React from 'react';

interface ConnectNepalLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'w-9 h-9',
  md: 'w-11 h-11',
  lg: 'w-14 h-14',
  xl: 'w-16 h-16',
};

/**
 * Custom CONNECT NEPAL brand mark combining the chat speech-bubble logo
 * with the iconic double-pennant Flag of Nepal (crimson, royal blue border,
 * white crescent moon and 12-rayed sun).
 */
export const ConnectNepalLogo: React.FC<ConnectNepalLogoProps> = ({
  size = 'md',
  className = '',
}) => {
  const gradId = React.useId();

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
      aria-label="CONNECT NEPAL Logo"
    >
      <svg
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-md"
      >
        <defs>
          <linearGradient id={`${gradId}-bg`} x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#003893" />
            <stop offset="55%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#312e81" />
          </linearGradient>
          <linearGradient id={`${gradId}-crimson`} x1="36" y1="24" x2="88" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ef233c" />
            <stop offset="100%" stopColor="#c8102e" />
          </linearGradient>
        </defs>

        {/* Rounded App Emblem Container */}
        <rect x="4" y="4" width="112" height="112" rx="28" fill={`url(#${gradId}-bg)`} />
        <rect
          x="5.5"
          y="5.5"
          width="109"
          height="109"
          rx="26.5"
          stroke="#ffffff"
          strokeOpacity="0.18"
          strokeWidth="2"
        />

        {/* Crisp White Chat Speech Bubble Silhouette */}
        <path
          d="M28 24H92C98.6274 24 104 29.3726 104 36V76C104 82.6274 98.6274 88 92 88H52L32 103V88H28C21.3726 88 16 82.6274 16 76V36C16 29.3726 21.3726 24 28 24Z"
          fill="#ffffff"
        />

        {/* Nepal Double-Pennant Flag integrated inside the Chat Bubble */}
        <g transform="translate(30, 31)">
          {/* Royal Blue Outer Border */}
          <path
            d="M2 1.5 L42 22.5 L20.5 22.5 L44 48.5 L2 48.5 Z"
            fill={`url(#${gradId}-crimson)`}
            stroke="#003893"
            strokeWidth="3.6"
            strokeLinejoin="round"
          />

          {/* Upper Pennant: White Crescent Moon */}
          <path
            d="M14.5 12.2 C12 12.2 10.1 14 10.1 16.3 C10.1 18.6 12 20.4 14.5 20.4 C16.3 20.4 17.8 19.4 18.5 17.9 C17.5 18.6 16.2 18.9 14.9 18.7 C13.2 18.4 12.2 17.1 12.4 15.5 C12.5 14.4 13.3 13.4 14.4 13 C14.5 12.7 14.5 12.4 14.5 12.2 Z"
            fill="#ffffff"
          />
          <circle cx="15.3" cy="16.4" r="1.5" fill="#ffffff" />

          {/* Lower Pennant: White 12-Rayed Sun */}
          <g transform="translate(15.5, 37.5)">
            <circle cx="0" cy="0" r="3.4" fill="#ffffff" />
            <path
              d="M0 -6.4 L1.1 -3.6 L3.8 -5.4 L2.8 -2.6 L6 -2.6 L3.4 -0.8 L6 1.2 L3 1.4 L4.4 4.4 L1.6 3.1 L0.6 6.2 L-0.7 3.3 L-3.6 5.2 L-2.6 2.3 L-5.9 2.3 L-3.3 0.5 L-5.9 -1.5 L-2.9 -1.7 L-4.3 -4.6 L-1.5 -3.2 Z"
              fill="#ffffff"
            />
          </g>
        </g>

        {/* Messaging Signal Dots on the Right inside the Bubble */}
        <circle cx="84" cy="48" r="3.6" fill="#003893" />
        <circle cx="84" cy="60" r="3.6" fill="#dc143c" />
        <circle cx="84" cy="72" r="3.6" fill="#003893" fillOpacity="0.65" />
      </svg>
    </div>
  );
};

/**
 * Compact inline Nepal flag SVG for footer attribution ("Developed by Nepali Developer")
 */
export const NepalFlagIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 28 34"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`inline-block shrink-0 ${className}`}
    aria-hidden="true"
  >
    <path
      d="M3 2 L24 14 L12 14 L25 31 L3 31 Z"
      fill="#DC143C"
      stroke="#003893"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <path
      d="M9.6 8.6 C8.3 8.6 7.3 9.6 7.3 10.9 C7.3 12.1 8.3 13.1 9.6 13.1 C10.6 13.1 11.4 12.5 11.8 11.7 C11.1 12.1 10.3 12.2 9.6 11.9 C8.8 11.6 8.5 10.9 8.7 10.1 C8.8 9.5 9.2 9 9.6 8.6 Z"
      fill="#ffffff"
    />
    <circle cx="10.2" cy="23.5" r="2.6" fill="#ffffff" />
  </svg>
);
