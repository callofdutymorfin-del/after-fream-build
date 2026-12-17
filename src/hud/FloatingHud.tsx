import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Mic,
  MicOff,
  Minimize2,
  MoreHorizontal,
  Pause,
  Play,
  RotateCcw,
  Settings,
  ShieldCheck,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { StatusBadge, ToggleSwitch } from '../components/ui';
import { LtrToken, useI18n } from '../i18n';
import type {
  AudioLevelsPayload,
  AudioSettings,
  HudExclusionStatus,
  HudSettings,
  RecordingState,
} from '../types/app';
import { formatElapsedSeconds, resolveHudVisualState } from '../utils/appLogic';

export type HudEphemeralEvent = 'screenshot-captured' | 'replay-saved' | 'recording-error' | null;

export interface FloatingHudProps {
  open: boolean;
  standaloneWindow?: boolean;
  recording: RecordingState;
  audio: AudioSettings;
  audioLevels?: AudioLevelsPayload | null;
  hudSettings: HudSettings;
  exclusionStatus?: HudExclusionStatus | null;
  ephemeralEvent?: HudEphemeralEvent;
  onTogglePause: () => void;
  onToggleRecording: () => void;
  onTriggerScreenshot: () => void;
  onTriggerReplay: () => void;
  onToggleMic: (enabled: boolean) => void;
  onToggleSystemAudio: (enabled: boolean) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

const POSITION_CLASSES: Record<HudSettings['position'], string> = {
  'top-left': 'top-5 start-5 items-start',
  'top-right': 'top-5 end-5 items-end',
  'bottom-left': 'bottom-5 start-5 items-start',
  'bottom-right': 'bottom-5 end-5 items-end',
};

const SCALE_CLASSES: Record<HudSettings['size'], string> = {
  compact: 'scale-90',
  standard: 'scale-100',
  large: 'scale-105',
};

/**
 * Stage 6.1: Dynamic Island Floating Recording HUD.
 * Supports both in-app overlay preview and standalone transparent Tauri window (`label: "hud"`).
 * Implements all 8 independent visual states:
 * 1. idle | 2. recording | 3. paused | 4. screenshot-captured
 * 5. replay-saved | 6. recording-error | 7. minimized | 8. expanded
 */
export const FloatingHud: React.FC<FloatingHudProps> = ({
  open,
  standaloneWindow = false,
  recording,
  audio,
  audioLevels = null,
  hudSettings,
  exclusionStatus = null,
  ephemeralEvent = null,
  onTogglePause,
  onToggleRecording,
  onTriggerScreenshot,
  onTriggerReplay,
  onToggleMic,
  onToggleSystemAudio,
  onOpenSettings,
  onClose,
}) => {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(true);
  const [minimized, setMinimized] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  // Auto-hide timeout collapses/minimizes HUD cleanly when idle if configured (>0s)
  useEffect(() => {
    if (!open || hudSettings.autoHideSeconds <= 0 || recording.phase !== 'idle') return;
    const timer = window.setTimeout(() => {
      setExpanded(false);
      setMinimized(true);
    }, hudSettings.autoHideSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [open, hudSettings.autoHideSeconds, recording.phase, expanded]);

  if (!open) return null;

  const isRecording = recording.phase === 'recording';
  const isPaused = recording.phase === 'paused';

  const visualState = resolveHudVisualState({
    phase: recording.phase,
    expanded: expanded && !minimized,
    minimized,
    ephemeralEvent,
  });

  const motionClass = hudSettings.smoothAnimations ? 'transition-all duration-200 ease-out' : '';
  const containerPosClass = standaloneWindow
    ? 'relative p-3 flex flex-col items-start'
    : `fixed z-40 flex flex-col ${POSITION_CLASSES[hudSettings.position]}`;

  const micLevelPct = audio.micEnabled && !audio.micMuted ? Math.round(audioLevels?.micRmsPercent ?? 0) : 0;
  const sysLevelPct =
    audio.systemAudioEnabled && !audio.systemMuted ? Math.round(audioLevels?.systemRmsPercent ?? 0) : 0;

  return (
    <div
      role="region"
      aria-label="Floating Recording HUD"
      data-testid="af-floating-hud"
      data-hud-state={visualState}
      style={{ opacity: hudSettings.opacity / 100 }}
      className={`${containerPosClass} gap-2.5 select-none origin-top-left ${SCALE_CLASSES[hudSettings.size]} ${motionClass}`}
    >
      {/* State 7: Minimized Ultra-Compact Dynamic Island Pill */}
      {minimized ? (
        <button
          type="button"
          onClick={() => setMinimized(false)}
          aria-label="Restore HUD"
          className={`h-9 px-3 rounded-full bg-[#100F24]/95 border border-[#3B3363] shadow-[0_14px_32px_-8px_rgba(0,0,0,0.9),0_0_20px_-6px_rgba(124,58,237,0.5)] backdrop-blur-xl flex items-center gap-2 cursor-pointer hover:border-[#9333FF] ${motionClass}`}
        >
          <BrandLogo size={18} />
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              isRecording
                ? 'bg-[#F43F5E] shadow-[0_0_8px_#F43F5E] animate-pulse'
                : isPaused
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#77748F]'
            }`}
          />
          <span className="font-mono text-xs font-semibold tabular-nums text-[#F5F3FF]">
            <LtrToken>{formatElapsedSeconds(recording.elapsedSeconds)}</LtrToken>
          </span>
        </button>
      ) : (
        <>
          {/* Collapsed Header Pill (States 1-6: Idle, Recording, Paused, Screenshot, Replay, Error) */}
          <div
            className={`h-12 px-3 rounded-2xl bg-[#100F24]/95 backdrop-blur-xl flex items-center gap-2.5 shadow-[0_16px_42px_-10px_rgba(0,0,0,0.9),0_0_24px_-8px_rgba(124,58,237,0.45)] ${motionClass} ${
              visualState === 'recording-error'
                ? 'border border-[#F43F5E]/80 shadow-[0_0_24px_-6px_rgba(244,63,94,0.65)]'
                : visualState === 'screenshot-captured'
                  ? 'border border-[#22C55E]/75 shadow-[0_0_24px_-6px_rgba(34,197,94,0.55)]'
                  : visualState === 'replay-saved'
                    ? 'border border-[#A855F7]/85 shadow-[0_0_28px_-6px_rgba(168,85,247,0.75)]'
                    : 'border border-[#3B3363]'
            }`}
          >
            <BrandLogo size={24} />

            {/* Ephemeral State Feedback Chips (States 4, 5, 6) */}
            {visualState === 'screenshot-captured' ? (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#4ADE80] pe-1">
                <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>{t('hudStateScreenshot')}</span>
              </div>
            ) : visualState === 'replay-saved' ? (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#D8B4FE] pe-1">
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={2.25} />
                <span>{t('hudStateReplay')}</span>
              </div>
            ) : visualState === 'recording-error' ? (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FDA4AF] pe-1">
                <AlertCircle className="w-3.5 h-3.5 text-[#F43F5E]" strokeWidth={2.25} />
                <span>{t('hudStateError')}</span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`h-2.5 w-2.5 rounded-full ${
                    isRecording
                      ? 'bg-[#F43F5E] shadow-[0_0_10px_#F43F5E] animate-pulse'
                      : isPaused
                        ? 'bg-[#F59E0B] shadow-[0_0_8px_#F59E0B]'
                        : 'bg-[#77748F]'
                  }`}
                />
                <span className="font-mono text-sm font-semibold tabular-nums text-[#F5F3FF]">
                  <LtrToken>{formatElapsedSeconds(recording.elapsedSeconds)}</LtrToken>
                </span>
                {isPaused && (
                  <button
                    type="button"
                    onClick={onTogglePause}
                    aria-label={t('compActionResume')}
                    className="px-1.5 py-0.5 rounded bg-[#F59E0B]/20 border border-[#F59E0B]/50 text-[10px] font-semibold text-[#FDE68A] hover:bg-[#F59E0B]/30 cursor-pointer"
                  >
                    {t('compActionResume')}
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => onToggleMic(!audio.micEnabled)}
              aria-label={t('microphone')}
              className={`h-7 w-7 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                audio.micEnabled
                  ? 'text-[#F5F3FF] hover:bg-white/[0.08]'
                  : 'text-[#F43F5E] bg-[#F43F5E]/15'
              }`}
            >
              {audio.micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onTriggerScreenshot}
              aria-label={t('screenshot')}
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#F5F3FF] hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setMinimized(true)}
              aria-label={t('hudMinimize')}
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#A5A2BD] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-label={expanded ? 'Collapse HUD' : 'Expand HUD'}
              aria-expanded={expanded}
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#A5A2BD] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={t('close')}
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#77748F] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* State 8: Expanded Mini Panel matching Top-Right Reference Panel */}
          {expanded && (
            <div
              className={`w-[264px] rounded-[20px] bg-[#100F24]/96 border border-[#3B3363] shadow-[0_24px_56px_-12px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-xl p-3.5 flex flex-col gap-3.5 ${motionClass}`}
            >
              {/* 16:9 Capture Preview Window */}
              <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-[#080812] border border-white/[0.08] flex flex-col items-center justify-center text-center px-3">
                <img
                  src="/src/assets/images/hero_tactical_visor_1797511533604.jpg"
                  alt={t('hudLivePreview')}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-35"
                />
                <div className="relative z-10">
                  <p className="text-[11px] font-semibold text-[#F5F3FF]">{t('hudLivePreview')}</p>
                  <p className="text-[10px] text-[#A5A2BD] mt-0.5 leading-snug">{t('hudPreviewIdle')}</p>
                </div>
              </div>

              {/* 4 Circular Transport Controls: Pause | Red Stop | Camera | More */}
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={onTogglePause}
                  disabled={recording.phase === 'idle'}
                  aria-label={isPaused ? t('compActionResume') : t('compActionPause')}
                  className="h-10 w-10 rounded-full bg-[#1C1A34] border border-[#322B56] inline-flex items-center justify-center text-[#F5F3FF] hover:border-[#7C3AED] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {isPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={onToggleRecording}
                  aria-label={recording.phase === 'idle' ? t('startRecording') : t('stopRecording')}
                  className="h-12 w-12 rounded-full bg-gradient-to-b from-[#FF3B5C] to-[#E11D48] shadow-[0_0_20px_rgba(244,63,94,0.7)] inline-flex items-center justify-center text-white hover:brightness-110 transition-all cursor-pointer"
                >
                  {recording.phase === 'idle' ? (
                    <span className="w-4 h-4 rounded-full bg-white" />
                  ) : (
                    <Square className="w-4 h-4 fill-white" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onTriggerScreenshot}
                  aria-label={t('screenshot')}
                  className="h-10 w-10 rounded-full bg-[#1C1A34] border border-[#322B56] inline-flex items-center justify-center text-[#F5F3FF] hover:border-[#7C3AED] transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setMoreMenuOpen((m) => !m)}
                  aria-label="More HUD options"
                  aria-expanded={moreMenuOpen}
                  className="h-10 w-10 rounded-full bg-[#1C1A34] border border-[#322B56] inline-flex items-center justify-center text-[#F5F3FF] hover:border-[#7C3AED] transition-colors cursor-pointer"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>

              {moreMenuOpen && (
                <div className="rounded-xl bg-[#0B0A19] border border-[#29243F] p-2.5 flex flex-col gap-2 text-[11px] text-[#A5A2BD]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[#E5E3F5] font-medium">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#A855F7]" />
                      {exclusionStatus?.applied || exclusionStatus?.osNote?.includes('automatically')
                        ? t('hudExcludedBadge')
                        : t('hudExcludedFallback')}
                    </span>
                    <StatusBadge
                      label={exclusionStatus?.applied ? 'WDA ON' : 'Preview'}
                      tone={exclusionStatus?.applied ? 'success' : 'neutral'}
                    />
                  </div>
                  <p className="text-[10.5px] leading-snug text-[#77748F]">
                    {exclusionStatus?.osNote ??
                      'Win32 WDA_EXCLUDEFROMCAPTURE hides this window from capture outputs on Windows 10 2004+ / Windows 11.'}
                  </p>
                </div>
              )}

              {/* Audio Toggles + Live Throttled ~25Hz Level Micro-Bars */}
              <div className="flex flex-col gap-3 pt-2 border-t border-white/[0.06]">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2.5 text-xs font-medium text-[#E6E3FA]">
                      <Mic className="w-4 h-4 text-[#A5A2BD]" strokeWidth={1.75} />
                      {t('microphone')}
                    </span>
                    <ToggleSwitch checked={audio.micEnabled} onChange={onToggleMic} />
                  </div>
                  <div className="h-1 w-full rounded-full bg-[#1B1933] overflow-hidden">
                    <div
                      className="h-full bg-[#22C55E] transition-[width] duration-75"
                      style={{ width: `${micLevelPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2.5 text-xs font-medium text-[#E6E3FA]">
                      <Volume2 className="w-4 h-4 text-[#A5A2BD]" strokeWidth={1.75} />
                      {t('systemAudio')}
                    </span>
                    <ToggleSwitch checked={audio.systemAudioEnabled} onChange={onToggleSystemAudio} />
                  </div>
                  <div className="h-1 w-full rounded-full bg-[#1B1933] overflow-hidden">
                    <div
                      className="h-full bg-[#A855F7] transition-[width] duration-75"
                      style={{ width: `${sysLevelPct}%` }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onTriggerReplay}
                  className="w-full pt-2 border-t border-white/[0.06] flex items-center justify-between text-xs font-medium text-[#E6E3FA] hover:text-white cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <RotateCcw className="w-4 h-4 text-[#A5A2BD]" strokeWidth={1.75} />
                    {t('hudSaveReplay')}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#77748F] rtl:rotate-180" />
                </button>

                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="w-full flex items-center justify-between text-xs font-medium text-[#A5A2BD] hover:text-white cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Settings className="w-4 h-4 text-[#A5A2BD]" strokeWidth={1.75} />
                    {t('hudSettings')}
                  </span>
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
