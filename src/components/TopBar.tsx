import React from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Globe,
  Loader2,
  Minus,
  Monitor,
  Settings,
  Square,
  X,
} from 'lucide-react';
import { LtrToken, useI18n } from '../i18n';
import type { RuntimeEnvironment } from '../types/app';
import { formatBytes } from '../utils/appLogic';
import { BrandLogo } from './BrandLogo';
import { StatusBadge } from './ui';

export interface ZipDownloadSummary {
  fileCount: number;
  sizeBytes: number;
}

export interface TopBarProps {
  environment: RuntimeEnvironment;
  isMaximized: boolean;
  isPackagingZip?: boolean;
  lastZipSummary?: ZipDownloadSummary | null;
  onDownloadProjectZip?: () => void;
  onOpenSettings: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onRequestClose: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  environment,
  isMaximized,
  isPackagingZip = false,
  lastZipSummary = null,
  onDownloadProjectZip,
  onOpenSettings,
  onMinimize,
  onToggleMaximize,
  onRequestClose,
}) => {
  const { t } = useI18n();
  const isWebPreview = environment !== 'windows-native';

  return (
    <header className="relative z-20 h-[56px] w-full px-4 flex items-center justify-between select-none shrink-0 bg-transparent">
      {/* Left (or Start in RTL): Brand Lockup */}
      <div className="flex items-center gap-2.5 min-w-0">
        <BrandLogo size={26} />
        <span className="text-[15px] font-bold tracking-tight text-[#F5F3FF] whitespace-nowrap shrink-0">
          <LtrToken>AFTER FREAM</LtrToken>
        </span>
      </div>

      {/* Right (or End in RTL): Runtime Pill (+ Preview-Only Complete ZIP Download) + Settings + Window Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        {isWebPreview ? (
          <div className="me-1.5 flex items-center gap-2">
            {lastZipSummary && !isPackagingZip && (
              <span
                data-testid="af-zip-confirmation-readout"
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#14532D]/40 border border-[#22C55E]/35 text-[#86EFAC] whitespace-nowrap"
              >
                <CheckCircle2 className="w-3 h-3 text-[#4ADE80] shrink-0" strokeWidth={2} />
                <LtrToken>
                  {lastZipSummary.fileCount} files · {formatBytes(lastZipSummary.sizeBytes)}
                </LtrToken>
              </span>
            )}

            <div className="inline-flex items-center rounded-full p-[2px] bg-[#16132E]/90 border border-[#7C3AED]/45 shadow-[0_0_18px_rgba(124,58,237,0.22)]">
              <span className="inline-flex items-center gap-1.5 ps-2.5 pe-2 py-1 text-[11px] font-medium text-[#C4B5FD] whitespace-nowrap">
                <Globe className="w-3 h-3 text-[#A855F7]" strokeWidth={2} aria-hidden="true" />
                {t('webPreview')}
              </span>
              <button
                type="button"
                data-testid="af-download-project-zip-btn"
                disabled={isPackagingZip}
                onClick={onDownloadProjectZip}
                aria-label={isPackagingZip ? t('packagingZip') : t('downloadProjectZip')}
                title="Download AFTER-FREAM-complete-project.zip"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-semibold text-white bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#6366F1] hover:brightness-115 active:scale-[0.98] disabled:opacity-65 disabled:cursor-wait transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/80"
              >
                {isPackagingZip ? (
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" strokeWidth={2.2} aria-hidden="true" />
                ) : (
                  <Download className="w-3 h-3 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                )}
                <span>{isPackagingZip ? t('packagingZip') : t('downloadProjectZip')}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="me-1.5">
            <StatusBadge
              label={t('nativeEngine')}
              tone="success"
              icon={<Monitor className="w-3 h-3" strokeWidth={2} aria-hidden="true" />}
            />
          </div>
        )}

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label={t('openSettings')}
          title={t('navSettings')}
          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#A5A2BD] hover:text-[#F5F3FF] hover:bg-white/[0.08] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70"
        >
          <Settings className="w-[15px] h-[15px]" strokeWidth={1.75} aria-hidden="true" />
        </button>

        <div className="h-4 w-px bg-white/[0.08] mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={onMinimize}
          aria-label={t('minimizeWindow')}
          title={t('minimizeWindow')}
          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#A5A2BD] hover:text-[#F5F3FF] hover:bg-white/[0.08] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70"
        >
          <Minus className="w-[14px] h-[14px]" strokeWidth={1.75} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleMaximize}
          aria-label={isMaximized ? t('restoreWindow') : t('maximizeWindow')}
          title={isMaximized ? t('restoreWindow') : t('maximizeWindow')}
          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#A5A2BD] hover:text-[#F5F3FF] hover:bg-white/[0.08] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70"
        >
          {isMaximized ? (
            <Copy className="w-[13px] h-[13px] -scale-x-100" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Square className="w-[13px] h-[13px]" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onRequestClose}
          aria-label={t('closeWindow')}
          title={t('closeWindow')}
          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#A5A2BD] hover:text-white hover:bg-[#F43F5E]/80 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/70"
        >
          <X className="w-[15px] h-[15px]" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
};
