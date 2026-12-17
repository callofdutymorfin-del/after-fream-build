import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { ToastItem, ToastVariant } from '../../types/app';

export interface ToastNotificationProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const VARIANT_STYLES: Record<
  ToastVariant,
  { icon: React.ReactNode; border: string; accent: string }
> = {
  info: {
    icon: <Info className="w-4 h-4 text-[#A855F7]" strokeWidth={1.75} />,
    border: 'border-[#7C3AED]/45',
    accent: 'text-[#C4B5FD]',
  },
  success: {
    icon: <CheckCircle2 className="w-4 h-4 text-[#22C55E]" strokeWidth={1.75} />,
    border: 'border-[#22C55E]/40',
    accent: 'text-[#86EFAC]',
  },
  warning: {
    icon: <AlertTriangle className="w-4 h-4 text-[#F59E0B]" strokeWidth={1.75} />,
    border: 'border-[#F59E0B]/40',
    accent: 'text-[#FDE68A]',
  },
  error: {
    icon: <XCircle className="w-4 h-4 text-[#F43F5E]" strokeWidth={1.75} />,
    border: 'border-[#F43F5E]/45',
    accent: 'text-[#FDA4AF]',
  },
};

export const ToastNotification: React.FC<ToastNotificationProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
    >
      {toasts.map((toast) => {
        const style = VARIANT_STYLES[toast.variant];
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 rounded-xl bg-[#141329]/95 border ${style.border} px-3.5 py-3 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.85)] backdrop-blur-xl`}
          >
            <span className="mt-0.5 shrink-0">{style.icon}</span>
            <div className="flex-1 min-w-0">
              <p className={`text-[13px] font-medium leading-snug ${style.accent}`}>
                {toast.title}
              </p>
              {toast.description && (
                <p className="text-xs text-[#A5A2BD] mt-0.5 leading-relaxed">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label={`Dismiss ${toast.title}`}
              className="text-[#77748F] hover:text-[#F5F3FF] p-0.5 rounded-md transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
