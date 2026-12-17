import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Crosshair,
  Gamepad2,
  Monitor,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { LtrToken, useI18n } from '../i18n';
import { nativeBridge } from '../services/nativeBridge';
import type {
  ActiveGameSession,
  CaptureModeId,
  DetectedGameInfo,
  GameCaptureMethod,
  GameCompatibilityLabel,
  LeakTestResult,
  MonitorInfo,
  RegionRect,
  RuntimeEnvironment,
  WindowTargetInfo,
} from '../types/app';
import { applyAspectRatioToRegion } from '../utils/appLogic';
import { Button, Card, Dialog, Dropdown, Input, ProgressBar, StatusBadge, ToggleSwitch } from '../components/ui';

const CAPTURE_ARTWORK: Record<CaptureModeId, string> = {
  game: '/src/assets/images/capture_game_racing_1797512224244.jpg',
  desktop: '/src/assets/images/capture_desktop_alpine_1797512225250.jpg',
  window: '/src/assets/images/capture_window_apps_1797512224579.jpg',
  region: '/src/assets/images/capture_region_crop_1797512226951.jpg',
};

export interface CapturePageProps {
  environment: RuntimeEnvironment;
  selectedMode: CaptureModeId;
  strictIsolationLock: boolean;
  captureCursor: boolean;
  gameCaptureMethod: GameCaptureMethod;
  region: RegionRect;
  activeGameSession: ActiveGameSession;
  onSelectMode: (mode: CaptureModeId) => void;
  onToggleStrictIsolation: (val: boolean) => void;
  onToggleCaptureCursor: (val: boolean) => void;
  onChangeGameMethod: (method: GameCaptureMethod) => void;
  onChangeRegion: (rect: RegionRect) => void;
  onOpenRecordingSettings: () => void;
  onNotify: (title: string, description?: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const CapturePage: React.FC<CapturePageProps> = ({
  environment,
  selectedMode,
  strictIsolationLock,
  captureCursor,
  gameCaptureMethod,
  region,
  activeGameSession,
  onSelectMode,
  onToggleStrictIsolation,
  onToggleCaptureCursor,
  onChangeGameMethod,
  onChangeRegion,
  onOpenRecordingSettings,
  onNotify,
}) => {
  const { t, isRtl } = useI18n();
  const [targetPickerOpen, setTargetPickerOpen] = useState(false);
  const [leakTestProgress, setLeakTestProgress] = useState<number | null>(null);
  const [leakTestResult, setLeakTestResult] = useState<LeakTestResult | null>(null);
  const [draftRegion, setDraftRegion] = useState<RegionRect>(region);
  const [regionPreviewActive, setRegionPreviewActive] = useState(false);
  const [selectedDisplay, setSelectedDisplay] = useState('primary');
  const [selectedGameHwnd, setSelectedGameHwnd] = useState<number | null>(null);
  const [selectedWindowHwnd, setSelectedWindowHwnd] = useState<number | null>(null);
  const [detectedGames, setDetectedGames] = useState<DetectedGameInfo[]>([]);
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [windowsList, setWindowsList] = useState<WindowTargetInfo[]>([]);
  const [refreshingList, setRefreshingList] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setDraftRegion(region);
  }, [region]);

  const loadNativeSources = useCallback(async () => {
    setRefreshingList(true);
    try {
      const [games, mons, wins] = await Promise.all([
        nativeBridge.listDetectedGames(),
        nativeBridge.listMonitors(),
        nativeBridge.listWindows(),
      ]);
      setDetectedGames(games);
      if (games.length > 0 && selectedGameHwnd === null) {
        setSelectedGameHwnd(games[0].hwnd);
      }
      setMonitors(mons);
      if (mons.length > 0) {
        const primary = mons.find((m) => m.isPrimary) ?? mons[0];
        setSelectedDisplay(primary.id);
      }
      setWindowsList(wins);
      if (wins.length > 0 && selectedWindowHwnd === null) {
        setSelectedWindowHwnd(wins[0].hwnd);
      }
    } finally {
      setRefreshingList(false);
    }
  }, [selectedGameHwnd, selectedWindowHwnd]);

  useEffect(() => {
    if (targetPickerOpen) {
      void loadNativeSources();
    }
  }, [targetPickerOpen, loadNativeSources]);

  // 3-second leak test timer wired to nativeBridge.runIsolationLeakTest
  useEffect(() => {
    if (leakTestProgress === null) return;
    if (leakTestProgress >= 100) {
      let cancelled = false;
      const doneTimer = window.setTimeout(() => {
        void (async () => {
          const result = await nativeBridge.runIsolationLeakTest(
            gameCaptureMethod,
            strictIsolationLock,
            selectedGameHwnd ?? activeGameSession.hwnd ?? null
          );
          if (cancelled) return;
          setLeakTestProgress(null);
          setLeakTestResult(result);
          onNotify(
            t('leakTestBtn'),
            result.message,
            result.passed ? 'success' : 'warning'
          );
        })();
      }, 220);
      return () => {
        cancelled = true;
        window.clearTimeout(doneTimer);
      };
    }

    const tick = window.setTimeout(() => {
      setLeakTestProgress((prev) => (prev === null ? null : Math.min(100, prev + 10)));
    }, 300);
    return () => window.clearTimeout(tick);
  }, [
    leakTestProgress,
    gameCaptureMethod,
    strictIsolationLock,
    selectedGameHwnd,
    activeGameSession.hwnd,
    onNotify,
    t,
  ]);

  const compatibilityState: GameCompatibilityLabel = useMemo(() => {
    if (activeGameSession.compatibilityLabel) return activeGameSession.compatibilityLabel;
    if (environment === 'web-preview') return 'unavailable';
    if (strictIsolationLock) return 'supported';
    return 'limited';
  }, [activeGameSession.compatibilityLabel, environment, strictIsolationLock]);

  const compatibilityConfig: Record<
    GameCompatibilityLabel,
    { label: string; tone: 'success' | 'warning' | 'recording' | 'neutral' }
  > = {
    supported: { label: t('compatSupported'), tone: 'success' },
    limited: { label: t('compatLimited'), tone: 'warning' },
    unsupported: { label: t('compatUnsupported'), tone: 'recording' },
    unavailable: { label: t('compatUnavailable'), tone: 'neutral' },
  };

  const modes: Array<{
    id: CaptureModeId;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }> = [
    {
      id: 'game',
      title: t('modeGameTitle'),
      desc: t('modeGameDesc'),
      icon: Gamepad2,
    },
    {
      id: 'desktop',
      title: t('modeDesktopTitle'),
      desc: t('modeDesktopDesc'),
      icon: Monitor,
    },
    {
      id: 'window',
      title: t('modeWindowTitle'),
      desc: t('modeWindowDesc'),
      icon: SlidersHorizontal,
    },
    {
      id: 'region',
      title: t('modeRegionTitle'),
      desc: t('modeRegionDesc'),
      icon: Crosshair,
    },
  ];

  const handleRegionPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = canvasRef.current;
    if (!el) return;
    const bounds = el.getBoundingClientRect();
    const rx = Math.max(0, Math.min(1920, Math.round(((e.clientX - bounds.left) / bounds.width) * 1920)));
    const ry = Math.max(0, Math.min(1080, Math.round(((e.clientY - bounds.top) / bounds.height) * 1080)));
    dragOriginRef.current = { x: rx, y: ry };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleRegionPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current || !canvasRef.current) return;
    const bounds = canvasRef.current.getBoundingClientRect();
    const cx = Math.max(0, Math.min(1920, Math.round(((e.clientX - bounds.left) / bounds.width) * 1920)));
    const cy = Math.max(0, Math.min(1080, Math.round(((e.clientY - bounds.top) / bounds.height) * 1080)));
    const x = Math.min(dragOriginRef.current.x, cx);
    const y = Math.min(dragOriginRef.current.y, cy);
    const width = Math.max(160, Math.abs(cx - dragOriginRef.current.x));
    const height = Math.max(120, Math.abs(cy - dragOriginRef.current.y));
    setDraftRegion((prev) => applyAspectRatioToRegion({ ...prev, x, y, width, height }, prev.aspectLock));
  };

  const handleRegionPointerUp = () => {
    dragOriginRef.current = null;
  };

  const handleRefreshSources = () => {
    void loadNativeSources().then(() => {
      onNotify(
        t('refresh'),
        environment === 'web-preview'
          ? 'Source enumeration updates automatically in the Windows desktop build.'
          : 'Refreshed active capture targets.',
        'info'
      );
    });
  };

  const DirectionalNextIcon = isRtl ? ArrowLeft : ArrowRight;

  return (
    <section
      aria-label={t('captureTitle')}
      className="relative flex-1 h-full overflow-y-auto px-8 pt-6 pb-7 flex flex-col justify-between gap-5"
    >
      {/* Soft top-right violet bloom matching top-center reference panel */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-8 h-64 w-64 rounded-full bg-[#7C3AED]/18 blur-[110px]"
      />

      <div className="relative z-10 flex flex-col gap-5 flex-1">
        {/* Header Row */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold tracking-tight text-[#F5F3FF] leading-tight">
              {t('captureTitle')}
            </h1>
            <p className="text-[13.5px] text-[#A5A2BD] mt-1">{t('captureSubtitle')}</p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />}
            onClick={onOpenRecordingSettings}
          >
            {t('recordingPreferences')}
          </Button>
        </div>

        {/* 4 Tall Vertical Mode Cards Side-by-Side (Exact Match to Top-Center Reference Panel) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 flex-1 min-h-[300px] max-h-[370px]">
          {modes.map((mode) => {
            const Icon = mode.icon;
            const isSelected = selectedMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onSelectMode(mode.id)}
                aria-pressed={isSelected}
                className={[
                  'group relative rounded-[18px] overflow-hidden flex flex-col justify-between text-center pt-7 pb-0 transition-all duration-200 cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]',
                  isSelected
                    ? 'bg-gradient-to-b from-[#251A4D]/95 via-[#181336]/95 to-[#121026] border-2 border-[#9333FF] shadow-[0_0_32px_-8px_rgba(147,51,255,0.75),inset_0_1px_0_rgba(255,255,255,0.22)]'
                    : 'bg-gradient-to-b from-[#15142B]/90 to-[#100F22]/95 border border-[#2B2549] hover:border-[#6D48C7]/70 hover:bg-[#191732]',
                ].join(' ')}
              >
                {/* Top-right purple circle checkmark badge when selected */}
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute top-3 end-3 w-5 h-5 rounded-full bg-gradient-to-br from-[#A855F7] to-[#7C3AED] flex items-center justify-center shadow-[0_0_12px_rgba(168,85,247,0.8)]"
                  >
                    <Check className="w-3 h-3 text-white" strokeWidth={2.75} />
                  </span>
                )}

                {/* Top Icon + Copy */}
                <div className="px-4 flex flex-col items-center">
                  <div
                    className={[
                      'w-12 h-12 rounded-2xl flex items-center justify-center mb-3.5 transition-colors',
                      isSelected
                        ? 'bg-[#7C3AED]/25 text-white shadow-[0_0_24px_-4px_rgba(147,51,255,0.7)]'
                        : 'bg-white/[0.04] text-[#C4C1D9] group-hover:text-white',
                    ].join(' ')}
                  >
                    {mode.id === 'window' ? (
                      <svg
                        width="26"
                        height="26"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <rect x="3" y="4" width="18" height="16" rx="3" />
                        <path d="M3 9h18" />
                        <path d="M9 9v11" />
                      </svg>
                    ) : (
                      <Icon className="w-7 h-7" strokeWidth={1.75} />
                    )}
                  </div>

                  <h2 className="text-[15.5px] font-semibold text-[#F5F3FF] tracking-tight">
                    {mode.title}
                  </h2>
                  <p className="text-[12px] text-[#A5A2BD] mt-1.5 leading-snug max-w-[180px]">
                    {mode.desc}
                  </p>
                </div>

                {/* Rich Visual Footer */}
                <div className="relative mt-5 h-[138px] w-full overflow-hidden border-t border-white/[0.06]">
                  <img
                    src={CAPTURE_ARTWORK[mode.id]}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#0D0C1D]/60 via-transparent to-[#14122B]/70"
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Compact Control Strip beneath the 4 cards when Game Capture is selected */}
        {selectedMode === 'game' && (
          <Card tone="default" padding="sm" className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-[260px] flex-1">
                <div className="w-8 h-8 rounded-xl bg-[#7C3AED]/18 border border-[#9333FF]/35 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-[#C4B5FD]" strokeWidth={1.75} />
                </div>
                <ToggleSwitch
                  checked={strictIsolationLock}
                  onChange={onToggleStrictIsolation}
                  label={t('strictIsolationLabel')}
                  description={t('strictIsolationDesc')}
                  className="flex-1"
                />
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <StatusBadge
                  label={compatibilityConfig[compatibilityState].label}
                  tone={compatibilityConfig[compatibilityState].tone}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  loading={leakTestProgress !== null}
                  leftIcon={<Sparkles className="w-3.5 h-3.5 text-[#C4B5FD]" strokeWidth={1.75} />}
                  onClick={() => setLeakTestProgress(10)}
                >
                  {leakTestProgress !== null ? t('leakTestRunning') : t('leakTestBtn')}
                </Button>
              </div>
            </div>

            {leakTestProgress !== null && (
              <div className="mt-2.5 pt-2.5 border-t border-white/[0.06]">
                <ProgressBar value={leakTestProgress} label={t('leakTestRunning')} showValue />
              </div>
            )}
          </Card>
        )}
      </div>

      {/* Bottom-Right Purple Pill Button: Next → */}
      <div className="relative z-10 flex items-center justify-end pt-1">
        <Button
          variant="primary"
          size="md"
          className="px-6 rounded-full"
          rightIcon={<DirectionalNextIcon className="w-4 h-4" strokeWidth={2} />}
          onClick={() => setTargetPickerOpen(true)}
        >
          {t('next')}
        </Button>
      </div>

      {/* Mode-Specific Target Picker Dialog */}
      <Dialog
        open={targetPickerOpen}
        onClose={() => setTargetPickerOpen(false)}
        maxWidthClass={selectedMode === 'region' ? 'max-w-2xl' : 'max-w-lg'}
        title={
          selectedMode === 'game'
            ? t('targetPickerGameTitle')
            : selectedMode === 'desktop'
              ? t('targetPickerDesktopTitle')
              : selectedMode === 'window'
                ? t('targetPickerWindowTitle')
                : t('targetPickerRegionTitle')
        }
        description={
          selectedMode === 'desktop'
            ? t('targetPickerDesktopDesc')
            : selectedMode === 'region'
              ? t('targetPickerRegionDesc')
              : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setTargetPickerOpen(false)}>
              {t('cancel')}
            </Button>
            {selectedMode === 'region' ? (
              <Button
                variant="primary"
                onClick={() => {
                  onChangeRegion(draftRegion);
                  setTargetPickerOpen(false);
                  onNotify(
                    t('regionConfirmSelection'),
                    `${draftRegion.width}×${draftRegion.height} @ (${draftRegion.x}, ${draftRegion.y})`,
                    'success'
                  );
                }}
              >
                {t('regionConfirmSelection')}
              </Button>
            ) : (
              <Button
                variant="primary"
                onClick={() => {
                  setTargetPickerOpen(false);
                  onNotify(
                    t('confirm'),
                    `${modes.find((m) => m.id === selectedMode)?.title} ready.`,
                    'success'
                  );
                }}
              >
                {t('confirm')}
              </Button>
            )}
          </>
        }
      >
        {selectedMode === 'game' && (
          <div className="flex flex-col gap-4 py-1">
            <Dropdown
              label={t('targetPickerMethodLabel')}
              value={gameCaptureMethod}
              onChange={(v) => onChangeGameMethod(v as GameCaptureMethod)}
              options={[
                { value: 'auto-isolated', label: t('methodAutoIsolated') },
                { value: 'wgc-per-window', label: t('methodWgc') },
                { value: 'native-hook', label: t('methodNativeHook') },
              ]}
            />
            {detectedGames.length > 0 ? (
              <div className="flex flex-col gap-2 max-h-[210px] overflow-y-auto">
                {detectedGames.map((game) => {
                  const active = selectedGameHwnd === game.hwnd;
                  const compat = compatibilityConfig[game.compatibility];
                  return (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => setSelectedGameHwnd(game.hwnd)}
                      className={`rounded-xl p-3 border text-start flex items-center justify-between gap-3 cursor-pointer ${
                        active
                          ? 'bg-[#7C3AED]/15 border-[#9333FF]/80'
                          : 'bg-[#0E0D1F] border-[#29243F] hover:border-[#4B3F7A]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F5F3FF] truncate">{game.title}</p>
                        <p className="text-[11px] text-[#77748F] font-mono mt-0.5">
                          <LtrToken>
                            {game.executable} · {game.graphicsApi} · {game.displayMode}
                          </LtrToken>
                        </p>
                      </div>
                      <StatusBadge label={compat.label} tone={compat.tone} />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl bg-[#0D0C1D] border border-[#29243F] p-4 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" strokeWidth={1.75} />
                <div className="text-xs text-[#A5A2BD] leading-relaxed">
                  <p>{t('targetPickerGameEmpty')}</p>
                </div>
              </div>
            )}
            <div className="flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                loading={refreshingList}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />}
                onClick={handleRefreshSources}
              >
                {t('refresh')}
              </Button>
            </div>
          </div>
        )}

        {selectedMode === 'desktop' && (
          <div className="flex flex-col gap-3 py-1">
            {monitors.length > 0 ? (
              monitors.map((mon) => (
                <button
                  key={mon.id}
                  type="button"
                  onClick={() => setSelectedDisplay(mon.id)}
                  className={`rounded-xl p-3.5 border text-start flex items-center justify-between gap-3 cursor-pointer ${
                    selectedDisplay === mon.id
                      ? 'bg-[#7C3AED]/15 border-[#9333FF]/80'
                      : 'bg-[#0E0D1F] border-[#29243F] hover:border-[#4B3F7A]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Monitor className="w-5 h-5 text-[#C4B5FD]" strokeWidth={1.75} />
                    <div>
                      <p className="text-sm font-semibold text-[#F5F3FF]">{mon.name}</p>
                      <p className="text-xs text-[#77748F] font-mono tabular-nums">
                        <LtrToken>
                          {mon.width}×{mon.height} · {mon.refreshRateHz} Hz
                        </LtrToken>
                      </p>
                    </div>
                  </div>
                  {mon.isPrimary && <StatusBadge label={t('enabled')} tone="purple" />}
                </button>
              ))
            ) : (
              <button
                type="button"
                onClick={() => setSelectedDisplay('primary')}
                className={`rounded-xl p-3.5 border text-start flex items-center justify-between gap-3 cursor-pointer ${
                  selectedDisplay === 'primary'
                    ? 'bg-[#7C3AED]/15 border-[#9333FF]/80'
                    : 'bg-[#0E0D1F] border-[#29243F]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Monitor className="w-5 h-5 text-[#C4B5FD]" strokeWidth={1.75} />
                  <div>
                    <p className="text-sm font-semibold text-[#F5F3FF]">{t('targetPickerPrimaryDisplay')}</p>
                    <p className="text-xs text-[#77748F] font-mono tabular-nums">
                      <LtrToken>
                        {typeof window !== 'undefined'
                          ? `${window.screen.width}×${window.screen.height}`
                          : '1920×1080'}
                      </LtrToken>
                    </p>
                  </div>
                </div>
                <StatusBadge label={t('enabled')} tone="purple" />
              </button>
            )}

            <div className="rounded-xl bg-[#0D0C1D] border border-[#29243F] px-3.5 py-3">
              <ToggleSwitch
                checked={captureCursor}
                onChange={onToggleCaptureCursor}
                label={t('captureCursorLabel')}
                description={t('captureCursorDesc')}
              />
            </div>
          </div>
        )}

        {selectedMode === 'window' && (
          <div className="flex flex-col gap-3 py-1">
            {windowsList.length > 0 ? (
              <div className="flex flex-col gap-2 max-h-[240px] overflow-y-auto">
                {windowsList.map((win) => {
                  const selected = selectedWindowHwnd === win.hwnd;
                  return (
                    <button
                      key={win.hwnd}
                      type="button"
                      onClick={() => setSelectedWindowHwnd(win.hwnd)}
                      className={`rounded-xl p-3 border text-start flex items-center justify-between gap-3 cursor-pointer ${
                        selected
                          ? 'bg-[#7C3AED]/15 border-[#9333FF]/80'
                          : 'bg-[#0E0D1F] border-[#29243F] hover:border-[#4B3F7A]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {win.thumbnailDataUrl ? (
                          <img
                            src={win.thumbnailDataUrl}
                            alt=""
                            className="w-12 h-8 rounded object-cover border border-white/10 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-8 rounded bg-[#19182D] border border-[#2D2847] flex items-center justify-center shrink-0">
                            <Monitor className="w-4 h-4 text-[#A5A2BD]" strokeWidth={1.75} />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#F5F3FF] truncate">{win.title}</p>
                          <p className="text-[11px] text-[#77748F] font-mono">
                            <LtrToken>
                              {win.processName} · {win.width}×{win.height}
                            </LtrToken>
                          </p>
                        </div>
                      </div>
                      {win.isMinimized && (
                        <StatusBadge label={t('windowMinimizedBadge')} tone="warning" />
                      )}
                    </button>
                  );
                })}
                <div className="flex justify-end pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={refreshingList}
                    leftIcon={<RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />}
                    onClick={handleRefreshSources}
                  >
                    {t('refresh')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#0D0C1D] border border-[#29243F] p-5 text-center">
                <p className="text-xs text-[#A5A2BD]">{t('targetPickerWindowEmpty')}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={refreshingList}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  onClick={handleRefreshSources}
                  className="mt-3"
                >
                  {t('refresh')}
                </Button>
              </div>
            )}
          </div>
        )}

        {selectedMode === 'region' && (
          <div className="flex flex-col gap-3.5 py-1">
            {/* Aspect Ratio Presets + Preview Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['free', '16:9', '16:10', '4:3', '1:1', '9:16'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() =>
                      setDraftRegion((prev) => applyAspectRatioToRegion(prev, ratio))
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      draftRegion.aspectLock === ratio
                        ? 'bg-[#7C3AED] text-white'
                        : 'bg-[#19182D] text-[#A5A2BD] hover:text-[#F5F3FF]'
                    }`}
                  >
                    {ratio === 'free' ? t('regionAspectFree') : <LtrToken>{ratio}</LtrToken>}
                  </button>
                ))}
              </div>
              <Button
                variant="secondary"
                size="sm"
                selected={regionPreviewActive}
                onClick={() => setRegionPreviewActive((p) => !p)}
              >
                {t('preview')}
              </Button>
            </div>

            {/* Interactive Drag-to-Select Region Canvas */}
            <div
              ref={canvasRef}
              onPointerDown={handleRegionPointerDown}
              onPointerMove={handleRegionPointerMove}
              onPointerUp={handleRegionPointerUp}
              className="relative w-full aspect-video rounded-xl overflow-hidden border border-[#342C59] bg-[#080812] select-none cursor-crosshair"
            >
              <img
                src={CAPTURE_ARTWORK.desktop}
                alt=""
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover transition-opacity ${
                  regionPreviewActive ? 'opacity-90' : 'opacity-45'
                }`}
              />
              {/* Selected Crop Reticle */}
              <div
                style={{
                  left: `${(draftRegion.x / 1920) * 100}%`,
                  top: `${(draftRegion.y / 1080) * 100}%`,
                  width: `${(draftRegion.width / 1920) * 100}%`,
                  height: `${(draftRegion.height / 1080) * 100}%`,
                }}
                className="absolute border-2 border-[#A855F7] bg-[#7C3AED]/15 shadow-[0_0_0_9999px_rgba(5,5,12,0.52)]"
              >
                <span className="absolute -top-6 left-0 px-2 py-0.5 rounded bg-[#141329]/95 border border-[#7C3AED]/60 text-[10px] font-mono tabular-nums text-[#F5F3FF]">
                  <LtrToken>
                    {draftRegion.width}×{draftRegion.height}
                  </LtrToken>
                </span>
              </div>
            </div>

            {/* Numeric X / Y / W / H inputs */}
            <div className="grid grid-cols-4 gap-2.5" dir="ltr">
              <Input
                label="X"
                type="number"
                value={draftRegion.x}
                onChange={(e) =>
                  setDraftRegion((prev) =>
                    applyAspectRatioToRegion({ ...prev, x: Number(e.target.value) || 0 }, prev.aspectLock)
                  )
                }
              />
              <Input
                label="Y"
                type="number"
                value={draftRegion.y}
                onChange={(e) =>
                  setDraftRegion((prev) =>
                    applyAspectRatioToRegion({ ...prev, y: Number(e.target.value) || 0 }, prev.aspectLock)
                  )
                }
              />
              <Input
                label="W"
                type="number"
                value={draftRegion.width}
                onChange={(e) =>
                  setDraftRegion((prev) =>
                    applyAspectRatioToRegion({ ...prev, width: Number(e.target.value) || 160 }, prev.aspectLock)
                  )
                }
              />
              <Input
                label="H"
                type="number"
                value={draftRegion.height}
                onChange={(e) =>
                  setDraftRegion((prev) =>
                    applyAspectRatioToRegion({ ...prev, height: Number(e.target.value) || 120 }, prev.aspectLock)
                  )
                }
              />
            </div>
          </div>
        )}
      </Dialog>

      {/* 3-Second Isolation Leak Test Result & Preview Dialog */}
      <Dialog
        open={leakTestResult !== null}
        onClose={() => setLeakTestResult(null)}
        title={t('leakTestPreviewTitle')}
        maxWidthClass="max-w-lg"
        footer={
          <Button variant="primary" onClick={() => setLeakTestResult(null)}>
            {t('close')}
          </Button>
        }
      >
        {leakTestResult && (
          <div className="flex flex-col gap-3.5 py-1">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#0D0C1D] border border-[#29243F] px-3.5 py-2.5">
              <span className="text-xs text-[#A5A2BD]">{t('leakTestBackendLabel')}</span>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-[#F5F3FF]">
                  <LtrToken>{leakTestResult.backendUsed}</LtrToken>
                </span>
                <StatusBadge
                  label={leakTestResult.passed ? t('compatSupported') : t('compatUnavailable')}
                  tone={leakTestResult.passed ? 'success' : 'warning'}
                />
              </div>
            </div>

            {leakTestResult.frameDataUrl && (
              <div className="rounded-xl overflow-hidden border border-[#342C59] bg-[#080812]">
                <img
                  src={leakTestResult.frameDataUrl}
                  alt={t('leakTestPreviewTitle')}
                  className="w-full h-44 object-contain"
                />
              </div>
            )}

            <p className="text-xs text-[#E5E3F5] leading-relaxed">{leakTestResult.message}</p>

            <div className="rounded-xl bg-[#7C3AED]/10 border border-[#7C3AED]/30 px-3.5 py-2.5 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#C4B5FD] shrink-0 mt-0.5" strokeWidth={1.75} />
              <p className="text-[11.5px] text-[#C4C1D9] leading-relaxed">
                {t('leakTestZeroBleedNote')}
              </p>
            </div>
          </div>
        )}
      </Dialog>
    </section>
  );
};
