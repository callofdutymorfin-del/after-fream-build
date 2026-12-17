import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
}

export const Dialog: React.FC<DialogProps> = ({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidthClass = 'max-w-md',
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04040B]/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="af-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} rounded-2xl bg-[#131227]/98 border border-[#352E5B] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_24px_64px_-12px_rgba(0,0,0,0.9)] overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
          <div>
            <h2 id="af-dialog-title" className="text-base font-semibold text-[#F5F3FF] tracking-tight">
              {title}
            </h2>
            {description && (
              <p className="text-xs text-[#A5A2BD] mt-1 leading-relaxed">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#A5A2BD] hover:text-[#F5F3FF] hover:bg-white/[0.07] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {children && <div className="px-5 py-2 text-[13px] text-[#A5A2BD]">{children}</div>}

        {footer && (
          <div className="flex items-center justify-end gap-2.5 px-5 py-4 mt-2 border-t border-white/[0.06] bg-[#0E0D1E]/70">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
