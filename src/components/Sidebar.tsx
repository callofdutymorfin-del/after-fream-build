import React from 'react';
import {
  Folder,
  Gauge,
  Home,
  LayoutGrid,
  Layers,
  MonitorPlay,
  Settings,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { TranslationKey } from '../i18n/en';
import type { NavTabId } from '../types/app';

interface NavItemConfig {
  id: NavTabId;
  labelKey: TranslationKey;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; fill?: string }>;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'home', labelKey: 'navHome', icon: Home },
  { id: 'capture', labelKey: 'navCapture', icon: MonitorPlay },
  { id: 'library', labelKey: 'navLibrary', icon: Folder },
  { id: 'compressor', labelKey: 'navCompressor', icon: Layers },
  { id: 'performance', labelKey: 'navPerformance', icon: Gauge },
  { id: 'shortcuts', labelKey: 'navShortcuts', icon: LayoutGrid },
  { id: 'settings', labelKey: 'navSettings', icon: Settings },
];

export interface SidebarProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, onSelectTab }) => {
  const { t } = useI18n();

  return (
    <aside
      aria-label="Primary navigation"
      className="relative z-10 w-[210px] shrink-0 h-full af-sidebar-surface border-e border-white/[0.06] px-3.5 pt-2 pb-5 flex flex-col justify-between select-none"
    >
      <nav className="flex flex-col gap-1.5" aria-label="Main sections">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const fillHome = isActive && item.id === 'home';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={[
                'group w-full h-[42px] px-3.5 rounded-xl flex items-center gap-3 text-[14px] whitespace-nowrap transition-colors duration-150 cursor-pointer',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70',
                isActive
                  ? 'af-nav-active text-[#F5F3FF] font-semibold'
                  : 'text-[#A5A2BD] font-medium hover:text-[#F5F3FF] hover:bg-white/[0.045]',
              ].join(' ')}
            >
              <Icon
                className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                  isActive ? 'text-white' : 'text-[#928EAE] group-hover:text-[#DDD6FE]'
                }`}
                strokeWidth={1.75}
                fill={fillHome ? 'currentColor' : 'none'}
              />
              <span className="truncate">{t(item.labelKey)}</span>
            </button>
          );
        })}
      </nav>

      {/* Subtle bottom atmospheric highlight inside sidebar */}
      <div
        aria-hidden="true"
        className="pointer-events-none h-24 w-full rounded-2xl bg-gradient-to-t from-[#536DFF]/10 via-[#7C3AED]/5 to-transparent blur-xl"
      />
    </aside>
  );
};
