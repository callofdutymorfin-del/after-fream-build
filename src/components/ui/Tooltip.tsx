import React, { useId, useState } from 'react';

export interface TooltipProps {
  content: string;
  children: React.ReactNode;
  placement?: 'top' | 'bottom';
  className?: string;
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  placement = 'top',
  className = '',
}) => {
  const [visible, setVisible] = useState(false);
  const id = useId();

  return (
    <div
      className={`relative inline-flex ${className}`}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
      aria-describedby={visible ? id : undefined}
    >
      {children}
      {visible && (
        <div
          id={id}
          role="tooltip"
          className={[
            'pointer-events-none absolute left-1/2 -translate-x-1/2 z-50 px-2.5 py-1.5 rounded-lg',
            'bg-[#19182D]/98 border border-[#3B3363] text-[11px] leading-snug text-[#F5F3FF] shadow-xl backdrop-blur-md',
            'whitespace-nowrap',
            placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
          ].join(' ')}
        >
          {content}
        </div>
      )}
    </div>
  );
};
