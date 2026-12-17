import React, { useId } from 'react';

export interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  className?: string;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className = '',
}) => {
  const id = useId();

  return (
    <div className={`flex items-center justify-between gap-4 ${className}`}>
      {(label || description) && (
        <label
          htmlFor={id}
          className={`flex flex-col select-none ${disabled ? 'opacity-50' : 'cursor-pointer'}`}
        >
          {label && <span className="text-[13px] font-medium text-[#F5F3FF]">{label}</span>}
          {description && <span className="text-xs text-[#77748F] mt-0.5">{description}</span>}
        </label>
      )}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={!label ? 'Toggle option' : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={[
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70 focus-visible:ring-offset-1 focus-visible:ring-offset-[#080812]',
          'disabled:opacity-45 disabled:cursor-not-allowed',
          checked
            ? 'bg-gradient-to-r from-[#7C3AED] to-[#9333FF] shadow-[0_0_16px_-4px_rgba(147,51,255,0.75)]'
            : 'bg-[#211E38] border border-[#342E57]',
        ].join(' ')}
      >
        <span
          className={[
            'pointer-events-none block h-5 w-5 rounded-full bg-[#F5F3FF] shadow-sm transition-transform duration-200',
            checked ? 'ltr:translate-x-5 rtl:-translate-x-5' : 'translate-x-0',
          ].join(' ')}
        />
      </button>
    </div>
  );
};
