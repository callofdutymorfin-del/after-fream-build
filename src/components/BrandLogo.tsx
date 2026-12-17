import React, { useId } from 'react';

export interface BrandLogoProps {
  size?: number;
  variant?: 'badge' | 'mark';
  glow?: boolean;
  className?: string;
}

/**
 * Original minimal geometric AF vector logo for AFTER FREAM.
 * Sharp from 16px to 1024px, transparent background, purple-to-indigo gradient.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 28,
  variant = 'badge',
  glow = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `af-grad-${uid}`;
  const sheenId = `af-sheen-${uid}`;

  if (variant === 'mark') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A855F7" />
            <stop offset="50%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
        </defs>
        <path
          d="M8 50L21.5 14H28.5L34 29H27.2L25 22.8L19.4 38H28.4L31 44.5H17L14.8 50H8Z"
          fill={`url(#${gradId})`}
        />
        <path
          d="M34 14H55V20.8H41.2V29.5H52.5V36.3H41.2V50H34V14Z"
          fill={`url(#${gradId})`}
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${glow ? 'drop-shadow-[0_0_18px_rgba(147,51,255,0.65)]' : ''} ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A855F7" />
          <stop offset="50%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
        <linearGradient id={sheenId} x1="10" y1="4" x2="40" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect x="4" y="4" width="56" height="56" rx="15" fill={`url(#${gradId})`} />
      <rect x="4" y="4" width="56" height="56" rx="15" fill={`url(#${sheenId})`} />
      <rect
        x="4.75"
        y="4.75"
        width="54.5"
        height="54.5"
        rx="14.25"
        stroke="#FFFFFF"
        strokeOpacity="0.22"
        strokeWidth="1.5"
      />

      {/* Crisp geometric AF monogram */}
      <path
        d="M14.5 46.5L25.2 17.5H30.8L35.1 29.5H29.6L28 24.5L23.4 36.8H30.6L32.6 42H21.5L19.7 46.5H14.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M34.8 17.5H50.2V22.7H40.3V29.8H48.4V35H40.3V46.5H34.8V17.5Z"
        fill="#FFFFFF"
      />
    </svg>
  );
};
