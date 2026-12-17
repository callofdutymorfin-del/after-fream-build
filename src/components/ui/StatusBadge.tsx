import React from 'react';

export type StatusBadgeTone = 'neutral' | 'purple' | 'success' | 'warning' | 'recording';

export interface StatusBadgeProps {
  label: string;
  tone?: StatusBadgeTone;
  icon?: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<StatusBadgeTone, string> = {
  neutral: 'bg-[#19182D]/90 text-[#C4C1D9] border-[#322C52]',
  purple: 'bg-[#7C3AED]/20 text-[#DDD6FE] border-[#7C3AED]/45',
  success: 'bg-[#22C55E]/15 text-[#86EFAC] border-[#22C55E]/35',
  warning: 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35',
  recording: 'bg-[#F43F5E]/20 text-[#FDA4AF] border-[#F43F5E]/45',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone = 'purple',
  icon,
  className = '',
}) => {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border text-[11px] font-medium tracking-wide whitespace-nowrap shrink-0 select-none',
        TONE_CLASSES[tone],
        className,
      ].join(' ')}
    >
      {icon && <span className="shrink-0 inline-flex items-center">{icon}</span>}
      <span>{label}</span>
    </span>
  );
};
