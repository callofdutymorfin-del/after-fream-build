import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  selected?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-[#F5F3FF] border border-[#A855F7]/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_6px_20px_-6px_rgba(124,58,237,0.65)] hover:from-[#8B5CF6] hover:to-[#6F7BFF] active:scale-[0.98]',
  secondary:
    'bg-[#16152B]/90 text-[#F5F3FF] border border-[#2D274C] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:bg-[#1E1C38] hover:border-[#7C3AED]/55 active:scale-[0.98]',
  ghost:
    'bg-transparent text-[#A5A2BD] border border-transparent hover:bg-white/[0.06] hover:text-[#F5F3FF] active:bg-white/[0.1]',
  danger:
    'bg-[#F43F5E]/90 text-white border border-[#FB7185]/45 shadow-[0_6px_18px_-6px_rgba(244,63,94,0.6)] hover:bg-[#F43F5E] active:scale-[0.98]',
  success:
    'bg-[#22C55E]/15 text-[#4ADE80] border border-[#22C55E]/35 hover:bg-[#22C55E]/25 active:scale-[0.98]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-9 px-4 text-[13px] gap-2 rounded-xl',
  lg: 'h-11 px-5 text-sm gap-2.5 rounded-xl',
  icon: 'h-9 w-9 p-0 rounded-xl justify-center',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  selected = false,
  loading = false,
  disabled,
  leftIcon,
  rightIcon,
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-pressed={selected || undefined}
      className={[
        'inline-flex items-center justify-center font-medium whitespace-nowrap shrink-0 select-none',
        'transition-all duration-150 ease-out cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70 focus-visible:ring-offset-1 focus-visible:ring-offset-[#080812]',
        'disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        selected ? 'ring-1 ring-[#A855F7] border-[#A855F7]/80 bg-[#7C3AED]/20 text-[#F5F3FF]' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0 inline-flex">{leftIcon}</span>
      )}
      {children}
      {!loading && rightIcon && <span className="shrink-0 inline-flex">{rightIcon}</span>}
    </button>
  );
};
