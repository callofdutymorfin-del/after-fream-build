import React from 'react';

export interface RingGaugeProps {
  label: string;
  valuePercent: number | null;
  displayValue?: string;
  size?: number;
  strokeWidth?: number;
  accentColor?: string;
  className?: string;
}

export const RingGauge: React.FC<RingGaugeProps> = ({
  label,
  valuePercent,
  displayValue,
  size = 76,
  strokeWidth = 6,
  accentColor = '#7C3AED',
  className = '',
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const hasValue = valuePercent !== null && Number.isFinite(valuePercent);
  const clamped = hasValue ? Math.max(0, Math.min(100, valuePercent)) : 0;
  const dashOffset = circumference * (1 - clamped / 100);
  const textLabel = displayValue ?? (hasValue ? `${Math.round(clamped)}%` : '—');

  return (
    <div className={`flex flex-col items-center gap-1.5 ${className}`}>
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(165, 162, 189, 0.14)"
            strokeWidth={strokeWidth}
          />
          {hasValue && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={accentColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-300 ease-out"
            />
          )}
        </svg>
        <span className="absolute text-xs font-semibold font-mono tabular-nums text-[#F5F3FF]">
          {textLabel}
        </span>
      </div>
      <span className="text-[11px] font-medium text-[#A5A2BD]">{label}</span>
    </div>
  );
};
