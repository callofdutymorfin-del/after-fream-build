import React from 'react';
import { Camera, Gamepad2, HardDrive, RotateCcw } from 'lucide-react';
import { LtrToken, useI18n } from '../i18n';
import type { TranslationKey } from '../i18n/en';
import type {
  ActiveGameSession,
  CaptureProfile,
  CompatibilityStatus,
  NavTabId,
  QualityPresetId,
  RecordingState,
  StorageReadout,
  TelemetryHistory,
} from '../types/app';
import {
  formatElapsedSeconds,
  formatMetricValue,
  formatStorageReadout,
} from '../utils/appLogic';
import { SparklineChart, Tooltip } from './ui';

const COMPATIBILITY_DOT_CLASSES: Record<CompatibilityStatus, string> = {
  idle: 'bg-[#77748F]',
  ready: 'bg-[#22C55E] shadow-[0_0_8px_rgba(34,197,94,0.8)]',
  warning: 'bg-[#F59E0B] shadow-[0_0_8px_rgba(245,158,11,0.75)]',
  unsupported: 'bg-[#F43F5E] shadow-[0_0_8px_rgba(244,63,94,0.75)]',
};

const PRESET_LABEL_KEYS: Record<QualityPresetId, TranslationKey> = {
  eco: 'presetEco',
  balanced: 'presetBalanced',
  high: 'presetHigh',
  ultra: 'presetUltra',
  custom: 'presetCustom',
};

export interface HomeViewProps {
  gameSession: ActiveGameSession;
  captureProfile: CaptureProfile;
  recording: RecordingState;
  storage: StorageReadout;
  telemetry: TelemetryHistory;
  onToggleRecording: () => void;
  onTriggerReplay: () => void;
  onTriggerScreenshot: () => void;
  onOpenRecordingSettings: () => void;
  onNavigate: (tab: NavTabId) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  gameSession,
  captureProfile,
  recording,
  storage,
  telemetry,
  onToggleRecording,
  onTriggerReplay,
  onTriggerScreenshot,
  onOpenRecordingSettings,
  onNavigate,
}) => {
  const { t } = useI18n();

  const isRecording = recording.phase === 'recording' || recording.phase === 'paused';
  const presetLabel = t(PRESET_LABEL_KEYS[captureProfile.preset]);
  const storageDisplay = formatStorageReadout(storage);

  const cpuText = formatMetricValue(telemetry.latest?.cpuPercent, '%');
  const gpuText = formatMetricValue(telemetry.latest?.gpuPercent, '%');
  const ramText = formatMetricValue(telemetry.latest?.ramUsedGb, ' GB', 1);

  return (
    <section
      aria-label="Home workspace"
      className="relative flex-1 h-full overflow-hidden flex flex-col justify-between px-9 pt-6 pb-7"
    >
      {/* 1. Atmospheric Hero Header Text */}
      <div className="relative z-10 pt-3 max-w-[460px]">
        <h1 className="text-[42px] font-bold tracking-tight text-[#F5F3FF] leading-[1.12] [text-wrap:balance]">
          <LtrToken>AFTER FREAM</LtrToken>
        </h1>
        <p className="mt-1.5 text-[20px] font-medium text-[#C4B5FD] tracking-tight">
          {t('tagline')}
        </p>
        <p className="mt-4 text-[14px] leading-relaxed text-[#A5A2BD] max-w-[360px]">
          {t('heroDescription')}
        </p>
      </div>

      {/* 2. Primary Action Row (Current Game | Circular Record | Replay & Screenshot) */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[minmax(230px,1fr)_auto_minmax(220px,1fr)] items-center gap-6 my-auto py-4">
        {/* Start: Current Game Glass Card */}
        <div className="flex justify-start">
          <button
            type="button"
            onClick={() => onNavigate('capture')}
            aria-label={`${t('currentGame')}: ${gameSession.title ?? t('noGameDetected')}`}
            className="group w-full max-w-[276px] min-w-[230px] text-start bg-[#111024]/85 border border-[#2C264A] rounded-2xl p-3 flex items-center gap-3.5 backdrop-blur-md af-glass-card-interactive cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70"
          >
            {/* Thumbnail Slot */}
            <div className="w-[54px] h-[54px] rounded-xl bg-gradient-to-br from-[#1C1A36] to-[#121126] border border-white/[0.08] flex items-center justify-center shrink-0 overflow-hidden shadow-inner">
              {gameSession.coverUrl ? (
                <img
                  src={gameSession.coverUrl}
                  alt={gameSession.title ?? 'Active game cover'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Gamepad2
                  className="w-6 h-6 text-[#938EB2] group-hover:text-[#C4B5FD] transition-colors"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              )}
            </div>

            {/* Metadata */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${COMPATIBILITY_DOT_CLASSES[gameSession.compatibility]}`}
                />
                <span className="text-[11px] font-medium text-[#A5A2BD] truncate">
                  {t('currentGame')}
                </span>
              </div>
              <p className="text-[15px] font-semibold text-[#F5F3FF] truncate mt-0.5 leading-snug">
                {gameSession.title ?? t('noGameDetected')}
              </p>
              <p className="text-[11.5px] text-[#77748F] font-mono tabular-nums mt-0.5">
                <LtrToken>
                  {captureProfile.resolutionLabel} • {captureProfile.fps} FPS
                </LtrToken>
              </p>
            </div>
          </button>
        </div>

        {/* Center: Iconic Circular Record Button */}
        <div className="flex flex-col items-center justify-center">
          <div className="relative flex items-center justify-center">
            {recording.phase === 'recording' && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-[-6px] rounded-full border-2 border-[#F43F5E]/70 af-animate-record-pulse"
              />
            )}

            <button
              type="button"
              onClick={onToggleRecording}
              aria-pressed={isRecording}
              aria-label={isRecording ? t('stopRecording') : t('startRecording')}
              className={[
                'group relative w-[116px] h-[116px] rounded-full p-[3px] transition-transform duration-150 ease-out cursor-pointer',
                'hover:scale-[1.03] active:scale-[0.97]',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] focus-visible:ring-offset-4 focus-visible:ring-offset-[#080812]',
                isRecording ? 'af-record-ring-active' : 'af-record-ring',
              ].join(' ')}
            >
              <span className="w-full h-full rounded-full bg-[#0C0B1B] flex items-center justify-center shadow-[inset_0_2px_10px_rgba(0,0,0,0.8)]">
                <span
                  className={[
                    'w-[66px] h-[66px] rounded-full flex items-center justify-center transition-all duration-200',
                    isRecording
                      ? 'bg-[#E11D48] shadow-[0_0_26px_rgba(244,63,94,0.85),inset_0_1px_1px_rgba(255,255,255,0.35)]'
                      : 'bg-gradient-to-b from-[#FF3B5C] to-[#E11D48] shadow-[0_0_24px_rgba(244,63,94,0.7),inset_0_1px_2px_rgba(255,255,255,0.38)] group-hover:brightness-110',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'bg-white transition-all duration-200 ease-out shadow-sm',
                      isRecording ? 'w-[20px] h-[20px] rounded-[5px]' : 'w-[18px] h-[18px] rounded-full',
                    ].join(' ')}
                  />
                </span>
              </span>
            </button>
          </div>

          <div className="mt-3.5 flex flex-col items-center">
            <span className="text-[14px] font-semibold tracking-tight text-[#F5F3FF]">
              {isRecording ? t('stopRecording') : t('startRecording')}
            </span>
            <div className="h-[18px] mt-0.5 flex items-center justify-center">
              {isRecording && (
                <span
                  data-testid="recording-timer"
                  className="text-xs font-mono font-medium tabular-nums text-[#FDA4AF] tracking-wider"
                >
                  <LtrToken>{formatElapsedSeconds(recording.elapsedSeconds)}</LtrToken>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* End: Pair of Sleek Glass Square Buttons (Replay & Screenshot) */}
        <div className="flex items-center justify-end gap-3.5">
          <button
            type="button"
            onClick={onTriggerReplay}
            className="group w-[108px] h-[94px] rounded-2xl af-glass-card af-glass-card-interactive flex flex-col items-center justify-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70"
          >
            <RotateCcw
              className="w-[24px] h-[24px] text-[#E9E6FF] group-hover:text-white group-hover:-rotate-12 transition-all duration-150"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span className="text-[13px] font-medium text-[#E5E2F8] group-hover:text-white">
              {t('replay')}
            </span>
          </button>

          <button
            type="button"
            onClick={onTriggerScreenshot}
            className="group w-[108px] h-[94px] rounded-2xl af-glass-card af-glass-card-interactive flex flex-col items-center justify-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70"
          >
            <Camera
              className="w-[24px] h-[24px] text-[#E9E6FF] group-hover:text-white group-hover:scale-105 transition-all duration-150"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span className="text-[13px] font-medium text-[#E5E2F8] group-hover:text-white">
              {t('screenshot')}
            </span>
          </button>
        </div>
      </div>

      {/* 3. Bottom 3-Card Status Strip */}
      <div className="relative z-10 grid grid-cols-1 md:grid-cols-[1fr_1fr_1.28fr] gap-4 pt-2">
        {/* Card 1: Quality Preset -> Opens Recording Settings */}
        <button
          type="button"
          onClick={onOpenRecordingSettings}
          aria-label={`${t('qualityPreset')}: ${presetLabel}`}
          className="h-[82px] px-4 rounded-2xl af-glass-card af-glass-card-interactive flex items-center gap-3.5 text-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70"
        >
          <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/18 border border-[#9333FF]/35 flex items-center justify-center shrink-0 shadow-[0_0_20px_-6px_rgba(147,51,255,0.75)]">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 2.5L21 12L12 21.5L3 12L12 2.5Z"
                fill="url(#af-preset-gem)"
                stroke="#E9D5FF"
                strokeOpacity="0.6"
                strokeWidth="1.2"
              />
              <path d="M12 2.5L15.5 12L12 21.5L8.5 12L12 2.5Z" fill="#FFFFFF" fillOpacity="0.22" />
              <defs>
                <linearGradient id="af-preset-gem" x1="3" y1="2.5" x2="21" y2="21.5" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#C084FC" />
                  <stop offset="0.55" stopColor="#7C3AED" />
                  <stop offset="1" stopColor="#536DFF" />
                </linearGradient>
              </defs>
            </svg>
          </div>
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-[#A5A2BD]">{t('qualityPreset')}</p>
            <p className="text-[16px] font-semibold text-[#F5F3FF] mt-0.5 truncate">
              {presetLabel}
            </p>
          </div>
        </button>

        {/* Card 2: Storage */}
        <Tooltip
          content={
            storageDisplay.available
              ? t('storageTooltipNative')
              : t('storageTooltipPreview')
          }
          className="w-full"
        >
          <div
            tabIndex={0}
            aria-label={`${t('storage')}: ${storageDisplay.valueText}`}
            className="w-full h-[82px] px-4 rounded-2xl af-glass-card af-glass-card-interactive flex items-center gap-3.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70"
          >
            <div className="w-10 h-10 rounded-xl bg-[#1A1934] border border-white/[0.08] flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5 text-[#B4B0CE]" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-[#A5A2BD]">{t('storage')}</p>
              <p className="text-[16px] font-semibold font-mono tabular-nums text-[#F5F3FF] mt-0.5 flex items-baseline gap-1.5">
                <LtrToken>{storageDisplay.valueText}</LtrToken>
                {storageDisplay.unitLabel && (
                  <span className="text-xs font-sans font-normal text-[#A5A2BD]">
                    {storageDisplay.unitLabel}
                  </span>
                )}
              </p>
            </div>
          </div>
        </Tooltip>

        {/* Card 3: Compact Mini Performance Graph */}
        <button
          type="button"
          onClick={() => onNavigate('performance')}
          aria-label={`${t('perfTitle')}: CPU ${cpuText}, GPU ${gpuText}, RAM ${ramText}`}
          className="h-[82px] px-4 py-2.5 rounded-2xl af-glass-card af-glass-card-interactive flex flex-col justify-between text-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/70"
        >
          <div className="w-full flex items-center justify-between gap-2 text-[11.5px] font-mono tabular-nums" dir="ltr">
            <span className="text-[#A5A2BD]">
              CPU <strong className="font-semibold text-[#F5F3FF]">{cpuText}</strong>
            </span>
            <span className="text-[#A5A2BD]">
              GPU <strong className="font-semibold text-[#F5F3FF]">{gpuText}</strong>
            </span>
            <span className="text-[#A5A2BD]">
              RAM <strong className="font-semibold text-[#F5F3FF]">{ramText}</strong>
            </span>
          </div>

          <SparklineChart
            primarySeries={telemetry.cpuSeries}
            secondarySeries={telemetry.gpuSeries}
            height={32}
            width={240}
            ariaLabel="Compact CPU and GPU usage sparkline"
          />
        </button>
      </div>
    </section>
  );
};
