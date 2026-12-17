import React from 'react';

export interface ProgressBarProps {
  value: number | null;
  label?: string;
  showValue?: boolean;
  tone?: 'purple' | 'success' | 'warning' | 'recording';
  indeterminate?: boolean;
  className?: string;
}

const FILL_CLASSES = {
  purple: 'from-[#7C3AED] via-[#9333FF] to-[#536DFF]',
  success: 'from-[#16A34A] to-[#22C55E]',
  warning: 'from-[#D97706] to-[#F59E0B]',
  recording: 'from-[#E11D48] to-[#F43F5E]',
};

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  label,
  showValue = false,
  tone = 'purple',
  indeterminate = false,
  className = '',
}) => {
  const clamped =
    value === null || !Number.isFinite(value) ? 0 : Math.max(0, Math.min(100, value));

  return (
    <div className={`w-full ${className}`}>
      {(label || showValue) && (
        <div className="flex items-center justify-between text-xs mb-1.5">
          {label && <span className="text-[#A5A2BD]">{label}</span>}
          {showValue && (
            <span className="font-mono tabular-nums text-[#F5F3FF]">
              {value === null ? '—' : `${Math.round(clamped)}%`}
            </span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label ?? 'Progress'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={indeterminate || value === null ? undefined : Math.round(clamped)}
        className="relative h-1.5 w-full rounded-full bg-[#1C1A33] overflow-hidden border border-white/[0.04]"
      >
        {indeterminate ? (
          <div
            className={`absolute inset-y-0 w-2/5 rounded-full bg-gradient-to-r ${FILL_CLASSES[tone]} af-splash-shimmer`}
          />
        ) : (
          <div
            className={`h-full rounded-full bg-gradient-to-r ${FILL_CLASSES[tone]} transition-[width] duration-200 ease-out`}
            style={{ width: `${clamped}%` }}
          />
        )}
      </div>
    </div>
  );
};
