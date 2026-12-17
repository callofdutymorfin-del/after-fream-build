import React from 'react';
import { BrandLogo } from './BrandLogo';

export interface SplashScreenProps {
  visible: boolean;
  fadingOut: boolean;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ visible, fadingOut }) => {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="Initializing AFTER FREAM"
      className={[
        'fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#080812]',
        'transition-opacity duration-300 ease-out',
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100',
      ].join(' ')}
    >
      {/* Subtle radial purple bloom behind logo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-64 w-64 rounded-full bg-[#7C3AED]/20 blur-[90px]"
      />

      <div className="relative flex flex-col items-center gap-4">
        <BrandLogo size={68} glow />
        <div className="text-center">
          <p className="text-xl font-bold tracking-tight text-[#F5F3FF]">AFTER FREAM</p>
          <p className="text-xs text-[#A5A2BD] mt-1 tracking-wide">Record · Replay · Share</p>
        </div>

        {/* Subtle progress pulse */}
        <div className="mt-2 h-1 w-36 rounded-full bg-[#19182D] overflow-hidden border border-white/[0.05]">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#7C3AED] via-[#A855F7] to-[#536DFF] af-splash-shimmer" />
        </div>
      </div>
    </div>
  );
};
