import React, { useId } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  leftIcon?: React.ReactNode;
}

export const Input: React.FC<InputProps> = ({
  label,
  helperText,
  error,
  leftIcon,
  className = '',
  id: providedId,
  ...rest
}) => {
  const autoId = useId();
  const id = providedId ?? autoId;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={id} className="text-xs font-medium text-[#A5A2BD]">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3 text-[#77748F] inline-flex">
            {leftIcon}
          </span>
        )}
        <input
          id={id}
          aria-invalid={Boolean(error) || undefined}
          className={[
            'h-10 w-full rounded-xl bg-[#121225]/95 border text-[13px] text-[#F5F3FF] placeholder:text-[#77748F]',
            'transition-colors duration-150',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70',
            'disabled:opacity-45 disabled:cursor-not-allowed',
            leftIcon ? 'pl-9 pr-3.5' : 'px-3.5',
            error
              ? 'border-[#F43F5E]/70 focus-visible:ring-[#F43F5E]/60'
              : 'border-[#29243F] hover:border-[#493D7A] focus-visible:border-[#9333FF]',
          ].join(' ')}
          {...rest}
        />
      </div>
      {error ? (
        <span className="text-[11px] text-[#F43F5E]">{error}</span>
      ) : (
        helperText && <span className="text-[11px] text-[#77748F]">{helperText}</span>
      )}
    </div>
  );
};
