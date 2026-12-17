import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface DropdownOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface DropdownProps {
  label?: string;
  options: DropdownOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  className?: string;
}

export const Dropdown: React.FC<DropdownProps> = ({
  label,
  options,
  value,
  onChange,
  placeholder = 'Select an option',
  disabled = false,
  error,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const selectedOption = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={id} className="text-xs font-medium text-[#A5A2BD]">
          {label}
        </label>
      )}
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={[
          'h-10 w-full px-3.5 rounded-xl bg-[#121225]/95 border text-left text-[13px] text-[#F5F3FF]',
          'flex items-center justify-between gap-2 transition-colors duration-150 cursor-pointer',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70',
          'disabled:opacity-45 disabled:cursor-not-allowed',
          error
            ? 'border-[#F43F5E]/70'
            : open
              ? 'border-[#9333FF]/80 bg-[#19182D]'
              : 'border-[#29243F] hover:border-[#493D7A]',
        ].join(' ')}
      >
        <span className={`truncate ${selectedOption ? 'text-[#F5F3FF]' : 'text-[#77748F]'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#A5A2BD] shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-labelledby={id}
          className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-xl bg-[#16152B]/98 border border-[#322B54] shadow-[0_18px_40px_-10px_rgba(0,0,0,0.85)] backdrop-blur-xl py-1.5 max-h-60 overflow-y-auto"
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  disabled={opt.disabled}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={[
                    'w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-[13px] transition-colors cursor-pointer',
                    'disabled:opacity-40 disabled:cursor-not-allowed',
                    isSelected
                      ? 'bg-[#7C3AED]/25 text-[#F5F3FF] font-medium'
                      : 'text-[#C4C1D9] hover:bg-white/[0.06] hover:text-[#F5F3FF]',
                  ].join(' ')}
                >
                  <span className="truncate">
                    {opt.label}
                    {opt.description && (
                      <span className="block text-[11px] text-[#77748F] font-normal">
                        {opt.description}
                      </span>
                    )}
                  </span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#A855F7] shrink-0" strokeWidth={2} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {error && <span className="text-[11px] text-[#F43F5E]">{error}</span>}
    </div>
  );
};
