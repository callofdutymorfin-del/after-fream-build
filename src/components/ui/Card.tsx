import React from 'react';

export type CardTone = 'default' | 'elevated' | 'selected' | 'success' | 'error';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: CardTone;
  interactive?: boolean;
  disabled?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const TONE_CLASSES: Record<CardTone, string> = {
  default: 'af-glass-card',
  elevated:
    'bg-[#19182D]/95 border border-[#352E5B] shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_16px_38px_-16px_rgba(0,0,0,0.75)]',
  selected:
    'bg-gradient-to-b from-[#231B45]/95 to-[#15122C]/95 border border-[#9333FF]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_0_28px_-8px_rgba(147,51,255,0.55)]',
  success:
    'bg-[#121D22]/90 border border-[#22C55E]/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]',
  error:
    'bg-[#221320]/90 border border-[#F43F5E]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]',
};

const PADDING_CLASSES = {
  none: 'p-0',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5',
};

export const Card: React.FC<CardProps> = ({
  tone = 'default',
  interactive = false,
  disabled = false,
  padding = 'md',
  className = '',
  children,
  ...rest
}) => {
  return (
    <div
      aria-disabled={disabled || undefined}
      className={[
        'rounded-2xl backdrop-blur-md',
        TONE_CLASSES[tone],
        PADDING_CLASSES[padding],
        interactive && !disabled ? 'af-glass-card-interactive cursor-pointer' : '',
        disabled ? 'opacity-50 pointer-events-none' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </div>
  );
};
