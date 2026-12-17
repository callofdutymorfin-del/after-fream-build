import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Cpu,
  Crown,
  Download,
  Keyboard,
  Leaf,
  Mic,
  MicOff,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LtrToken, useI18n } from '../i18n';
import { nativeBridge } from '../services/nativeBridge';
import type {
  AdvancedSettings,
  AudioDeviceDescriptor,
  AudioLevelsPayload,
  AudioSettings,
  EncoderProbeReport,
  GameCaptureMethod,
  HardwareEncoderId,
  QualityPresetId,
  RateControlId,
  ShortcutBinding,
  VideoCodecId,
  VideoContainerId,
  VideoSettings,
} from '../types/app';
import {
  applyPresetToVideoSettings,
  createDefaultEncoderProbeReport,
  createDefaultVideoSettings,
  deriveCaptureProfileFromVideo,
} from '../utils/appLogic';
import { Button, Card, Dropdown, Input, ProgressBar, StatusBadge, ToggleSwitch } from '../components/ui';
import { ShortcutsPage } from './ShortcutsPage';

const PREVIEW_ART_SRC = '/src/assets/images/settings_video_preview_1797512225814.jpg';

export type RecordingSettingsTabId = 'video' | 'audio' | 'hotkeys' | 'advanced';

export interface RecordingSettingsModalProps {
  open?: boolean;
  embedded?: boolean;
  initialTab?: RecordingSettingsTabId;
  video: VideoSettings;
  audio: AudioSettings;
  audioLevels?: AudioLevelsPayload | null;
  shortcuts: ShortcutBinding[];
  advanced: AdvancedSettings;
  onApplyVideo: (next: VideoSettings) => void;
  onChangeAudio: (next: AudioSettings) => void;
  onChangeShortcuts: (next: ShortcutBinding[]) => void;
  onChangeAdvanced: (next: AdvancedSettings) => void;
  onClose?: () => void;
  onNotify: (title: string, description?: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const RecordingSettingsModal: React.FC<RecordingSettingsModalProps> = ({
  open = true,
  embedded = false,
  initialTab = 'video',
  video,
  audio,
  audioLevels = null,
  shortcuts,
  advanced,
  onApplyVideo,
  onChangeAudio,
  onChangeShortcuts,
  onChangeAdvanced,
  onClose,
  onNotify,
}) => {
  const { t, isRtl } = useI18n();
  const [subTab, setSubTab] = useState<RecordingSettingsTabId>(initialTab);
  const [draftVideo, setDraftVideo] = useState<VideoSettings>(video);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  // Stage 5.1: Live Hardware Encoder Probe State
  const [encoderReport, setEncoderReport] = useState<EncoderProbeReport>(() =>
    createDefaultEncoderProbeReport()
  );
  const [probingEncoders, setProbingEncoders] = useState(false);

  // Stage 5.3: WASAPI Audio Device List
  const [audioDevices, setAudioDevices] = useState<AudioDeviceDescriptor[]>([
    { id: 'default-render', name: 'Default System Output', isDefault: true, kind: 'render' },
    { id: 'default-capture', name: 'Default Microphone', isDefault: true, kind: 'capture' },
  ]);

  // On-demand Web Audio API Microphone Test (ONLY requests permission when clicked!)
  const [micTesting, setMicTesting] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    setDraftVideo(video);
  }, [video, open]);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab, open]);

  const handleProbeEncoders = async (notifyUser = false) => {
    setProbingEncoders(true);
    try {
      const report = await nativeBridge.probeEncoders();
      setEncoderReport(report);
      if (notifyUser) {
        const hwCount = report.codecs.filter((c) => c.nvenc || c.qsv || c.amf).length;
        onNotify(
          t('encoderProbeTitle'),
          hwCount > 0
            ? `${report.gpuName ?? 'GPU'}: ${hwCount}/3 codecs hardware-accelerated.`
            : 'No hardware video encoders detected in this runtime; software fallback remains available.',
          hwCount > 0 ? 'success' : 'info'
        );
      }
    } finally {
      setProbingEncoders(false);
    }
  };

  useEffect(() => {
    if (!open && !embedded) return;
    let active = true;
    void nativeBridge.probeEncoders().then((report) => {
      if (active) setEncoderReport(report);
    });
    void nativeBridge.listAudioDevices().then((devices) => {
      if (active && devices.length > 0) setAudioDevices(devices);
    });
    return () => {
      active = false;
    };
  }, [open, embedded]);

  const stopMicTest = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    micStreamRef.current?.getTracks().forEach((track) => track.stop());
    micStreamRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setMicTesting(false);
    setMicLevel(0);
  };

  useEffect(() => {
    return () => stopMicTest();
  }, []);

  const handleToggleMicTest = async () => {
    if (micTesting) {
      stopMicTest();
      return;
    }
    setMicError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError(t('micTestDenied'));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      micStreamRef.current = stream;
      audioCtxRef.current = ctx;
      setMicTesting(true);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i += 1) {
          const deviation = Math.abs(data[i] - 128) / 128;
          if (deviation > peak) peak = deviation;
        }
        setMicLevel(Math.min(100, Math.round(peak * 180)));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setMicError(t('micTestDenied'));
      stopMicTest();
    }
  };

  if (!open && !embedded) return null;

  const BackIcon = isRtl ? ArrowRight : ArrowLeft;
  const activeProfile = deriveCaptureProfileFromVideo(draftVideo);

  const subTabs: Array<{
    id: RecordingSettingsTabId;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }> = [
    { id: 'video', label: t('recTabVideo'), icon: Video },
    { id: 'audio', label: t('recTabAudio'), icon: Volume2 },
    { id: 'hotkeys', label: t('recTabHotkeys'), icon: Keyboard },
    { id: 'advanced', label: t('recTabAdvanced'), icon: Sliders },
  ];

  const handleSelectPreset = (preset: QualityPresetId) => {
    setDraftVideo((prev) => applyPresetToVideoSettings(prev, preset));
  };

  const handleApply = () => {
    onApplyVideo(draftVideo);
    onNotify(
      t('recSettingsTitle'),
      `${activeProfile.resolutionLabel} • ${activeProfile.fps} FPS (${draftVideo.preset})`,
      'success'
    );
    if (!embedded) onClose?.();
  };

  const handleReset = () => {
    const defaults = createDefaultVideoSettings();
    setDraftVideo(defaults);
    onApplyVideo(defaults);
    onNotify(t('reset'), 'Video settings restored to Balanced defaults.', 'info');
  };

  const handleExportDiagnostics = () => {
    const report = {
      app: 'AFTER FREAM',
      exportedAt: new Date().toISOString(),
      video: draftVideo,
      audio,
      advanced,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'after-fream-diagnostics.json';
    a.click();
    URL.revokeObjectURL(url);
    onNotify(t('exportDiagnostics'), 'Saved after-fream-diagnostics.json', 'success');
  };

  const body = (
    <div className={`flex flex-col ${embedded ? 'h-full' : 'h-full'} overflow-hidden`}>
      {/* Header matching middle-left reference panel */}
      {!embedded && (
        <div className="flex items-center justify-between gap-4 px-7 pt-5 pb-4 border-b border-white/[0.06] shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label={t('back')}
              className="h-9 w-9 rounded-xl bg-[#16152B] border border-[#2C264A] inline-flex items-center justify-center text-[#C4C1D9] hover:text-white hover:border-[#7C3AED]/60 transition-colors cursor-pointer"
            >
              <BackIcon className="w-4 h-4" strokeWidth={1.75} />
            </button>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-[#F5F3FF]">
                {t('recSettingsTitle')}
              </h2>
              <p className="text-xs text-[#A5A2BD] mt-0.5">{t('recSettingsSubtitle')}</p>
            </div>
          </div>
        </div>
      )}

      {/* Split Workspace: 4 Left Sub-Tabs + Active Panel */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {!embedded && (
          <nav
            aria-label="Recording Settings sections"
            className="w-[168px] shrink-0 border-e border-white/[0.06] px-3 py-4 flex flex-col gap-1.5 bg-[#0C0B1B]/65"
          >
            {subTabs.map((item) => {
              const Icon = item.icon;
              const isActive = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id)}
                  className={[
                    'w-full h-10 px-3 rounded-xl flex items-center gap-2.5 text-[13.5px] transition-colors cursor-pointer',
                    isActive
                      ? 'af-nav-active text-white font-semibold'
                      : 'text-[#A5A2BD] hover:text-[#F5F3FF] hover:bg-white/[0.05]',
                  ].join(' ')}
                >
                  <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Right Pane */}
        <div className="flex-1 min-w-0 overflow-y-auto px-6 py-5 flex flex-col justify-between gap-5">
          {subTab === 'video' && (
            <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_0.85fr] gap-5 items-start">
              {/* Left Controls Column */}
              <div className="flex flex-col gap-5">
                {/* Top 2 Dropdowns: Resolution & FPS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Dropdown
                    label={t('resolution')}
                    value={draftVideo.resolution}
                    onChange={(val) =>
                      setDraftVideo((prev) => ({
                        ...prev,
                        resolution: val as VideoSettings['resolution'],
                        preset: 'custom',
                      }))
                    }
                    options={[
                      { value: '720p', label: '720p (1280×720)' },
                      { value: '1080p', label: '1080p (1920×1080)' },
                      { value: '1440p', label: '1440p (2560×1440)' },
                      { value: '4k', label: '4K (3840×2160)' },
                      { value: 'native', label: 'Native Display' },
                      { value: 'custom', label: 'Custom' },
                    ]}
                  />
                  <Dropdown
                    label={t('fpsLabel')}
                    value={draftVideo.fps}
                    onChange={(val) =>
                      setDraftVideo((prev) => ({
                        ...prev,
                        fps: val as VideoSettings['fps'],
                        preset: 'custom',
                      }))
                    }
                    options={[
                      { value: '24', label: '24 FPS' },
                      { value: '30', label: '30 FPS' },
                      { value: '48', label: '48 FPS' },
                      { value: '60', label: '60 FPS' },
                      { value: '90', label: '90 FPS' },
                      { value: '120', label: '120 FPS' },
                      { value: '144', label: '144 FPS' },
                      { value: '165', label: '165 FPS' },
                      { value: '240', label: '240 FPS' },
                      { value: 'custom', label: 'Custom' },
                    ]}
                  />
                </div>

                {draftVideo.resolution === 'custom' && (
                  <div className="grid grid-cols-2 gap-3" dir="ltr">
                    <Input
                      label="Width (px)"
                      type="number"
                      value={draftVideo.customWidth}
                      onChange={(e) =>
                        setDraftVideo((p) => ({ ...p, customWidth: Number(e.target.value) || 1920 }))
                      }
                    />
                    <Input
                      label="Height (px)"
                      type="number"
                      value={draftVideo.customHeight}
                      onChange={(e) =>
                        setDraftVideo((p) => ({ ...p, customHeight: Number(e.target.value) || 1080 }))
                      }
                    />
                  </div>
                )}

                {draftVideo.fps === 'custom' && (
                  <div dir="ltr">
                    <Input
                      label="Custom FPS"
                      type="number"
                      value={draftVideo.customFps}
                      onChange={(e) =>
                        setDraftVideo((p) => ({ ...p, customFps: Number(e.target.value) || 60 }))
                      }
                    />
                  </div>
                )}

                {/* Quality Preset 3-Card Hero Row + Compact High Quality / Custom Pills */}
                <div>
                  <p className="text-xs font-medium text-[#A5A2BD] mb-2.5">{t('qualityPreset')}</p>
                  <div className="grid grid-cols-3 gap-3">
                    {/* ECO / Performance */}
                    <button
                      type="button"
                      onClick={() => handleSelectPreset('eco')}
                      aria-pressed={draftVideo.preset === 'eco'}
                      className={[
                        'relative rounded-2xl p-3.5 flex flex-col items-center justify-center text-center gap-2 transition-all cursor-pointer',
                        draftVideo.preset === 'eco'
                          ? 'bg-gradient-to-b from-[#1A2D28] to-[#111921] border-2 border-[#22C55E] shadow-[0_0_24px_-8px_rgba(34,197,94,0.65)]'
                          : 'bg-[#121225]/90 border border-[#29243F] hover:border-[#22C55E]/50',
                      ].join(' ')}
                    >
                      {draftVideo.preset === 'eco' && (
                        <span className="absolute top-2.5 end-2.5 w-4 h-4 rounded-full bg-[#22C55E] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 text-[#05130A]" strokeWidth={3} />
                        </span>
                      )}
                      <Leaf className="w-6 h-6 text-[#22C55E]" strokeWidth={1.75} />
                      <div>
                        <p className="text-xs font-bold tracking-wide text-[#4ADE80]">
                          {t('presetEco')}
                        </p>
                        <p className="text-[11px] text-[#A5A2BD] mt-0.5">{t('ecoSub')}</p>
                      </div>
                    </button>

                    {/* BALANCED (Recommended default matching reference) */}
                    <button
                      type="button"
                      onClick={() => handleSelectPreset('balanced')}
                      aria-pressed={draftVideo.preset === 'balanced'}
                      className={[
                        'relative rounded-2xl p-3.5 flex flex-col items-center justify-center text-center gap-2 transition-all cursor-pointer',
                        draftVideo.preset === 'balanced'
                          ? 'bg-gradient-to-b from-[#2A1D56] to-[#171232] border-2 border-[#9333FF] shadow-[0_0_28px_-6px_rgba(147,51,255,0.75)]'
                          : 'bg-[#121225]/90 border border-[#29243F] hover:border-[#9333FF]/55',
                      ].join(' ')}
                    >
                      {draftVideo.preset === 'balanced' && (
                        <span className="absolute top-2.5 end-2.5 w-4 h-4 rounded-full bg-[#9333FF] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />
                        </span>
                      )}
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path
                          d="M12 2.5L21 12L12 21.5L3 12L12 2.5Z"
                          fill="#A855F7"
                          stroke="#E9D5FF"
                          strokeWidth="1.2"
                        />
                      </svg>
                      <div>
                        <p className="text-xs font-bold tracking-wide text-[#F5F3FF]">
                          {t('presetBalanced')}
                        </p>
                        <p className="text-[11px] text-[#C4B5FD] mt-0.5">{t('balancedSub')}</p>
                      </div>
                    </button>

                    {/* ULTRA */}
                    <button
                      type="button"
                      onClick={() => handleSelectPreset('ultra')}
                      aria-pressed={draftVideo.preset === 'ultra'}
                      className={[
                        'relative rounded-2xl p-3.5 flex flex-col items-center justify-center text-center gap-2 transition-all cursor-pointer',
                        draftVideo.preset === 'ultra'
                          ? 'bg-gradient-to-b from-[#2F2517] to-[#18141C] border-2 border-[#F59E0B] shadow-[0_0_24px_-8px_rgba(245,158,11,0.65)]'
                          : 'bg-[#121225]/90 border border-[#29243F] hover:border-[#F59E0B]/55',
                      ].join(' ')}
                    >
                      {draftVideo.preset === 'ultra' && (
                        <span className="absolute top-2.5 end-2.5 w-4 h-4 rounded-full bg-[#F59E0B] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 text-[#140E02]" strokeWidth={3} />
                        </span>
                      )}
                      <Crown className="w-6 h-6 text-[#F59E0B]" strokeWidth={1.75} />
                      <div>
                        <p className="text-xs font-bold tracking-wide text-[#FDE68A]">
                          {t('presetUltra')}
                        </p>
                        <p className="text-[11px] text-[#A5A2BD] mt-0.5">{t('ultraSub')}</p>
                      </div>
                    </button>
                  </div>

                  {/* Secondary Compact Selector Pills for High Quality & Custom (All 5 Spec Presets) */}
                  <div className="mt-2.5 flex items-center gap-2">
                    {(['high', 'custom'] as const).map((pid) => {
                      const active = draftVideo.preset === pid;
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => handleSelectPreset(pid)}
                          aria-pressed={active}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#7C3AED]/25 border-[#A855F7] text-[#F5F3FF]'
                              : 'bg-[#121225] border-[#29243F] text-[#A5A2BD] hover:text-[#F5F3FF]'
                          }`}
                        >
                          {pid === 'high' ? t('presetHigh') : t('presetCustom')} ·{' '}
                          <span className="text-[11px] opacity-80">
                            {pid === 'high' ? t('highSub') : t('customSub')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Expandable Advanced Options Accordion */}
                <div className="rounded-2xl bg-[#121225]/90 border border-[#29243F] overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={advancedOpen}
                    onClick={() => setAdvancedOpen((prev) => !prev)}
                    className="w-full px-4 py-3 flex items-center justify-between text-[13px] font-medium text-[#F5F3FF] hover:bg-white/[0.03] transition-colors cursor-pointer"
                  >
                    <span>{t('advancedOptions')}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#A5A2BD] transition-transform duration-150 ${
                        advancedOpen ? 'rotate-180' : ''
                      }`}
                      strokeWidth={1.75}
                    />
                  </button>

                  {advancedOpen && (
                    <div className="px-4 pb-4 pt-2 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <Dropdown
                        label={t('codec')}
                        value={draftVideo.codec}
                        onChange={(v) =>
                          setDraftVideo((p) => ({ ...p, codec: v as VideoCodecId, preset: 'custom' }))
                        }
                        options={[
                          { value: 'h264', label: 'H.264 / AVC', description: 'Universal compatibility' },
                          { value: 'h265', label: 'H.265 / HEVC', description: 'High efficiency (modern GPUs)' },
                          { value: 'av1', label: 'AV1', description: 'Next-gen (RTX 40 / Arc / RX 7000)' },
                        ]}
                      />
                      <Dropdown
                        label={t('hardwareEncoder')}
                        value={draftVideo.hardwareEncoder}
                        onChange={(v) => {
                          const selected = v as HardwareEncoderId;
                          const isHwAvailable =
                            selected === 'auto' ||
                            selected === 'software' ||
                            (selected === 'nvenc' && encoderReport.nvencAvailable) ||
                            (selected === 'qsv' && encoderReport.qsvAvailable) ||
                            (selected === 'amf' && encoderReport.amfAvailable);
                          if (!isHwAvailable) {
                            onNotify(
                              t('hardwareEncoder'),
                              `${selected.toUpperCase()} is unavailable on this GPU/runtime. Keeping Auto safe selection.`,
                              'warning'
                            );
                            setDraftVideo((p) => ({ ...p, hardwareEncoder: 'auto' }));
                            return;
                          }
                          setDraftVideo((p) => ({ ...p, hardwareEncoder: selected }));
                        }}
                        options={[
                          { value: 'auto', label: 'Auto (Recommended)' },
                          {
                            value: 'nvenc',
                            label: encoderReport.nvencAvailable
                              ? 'NVIDIA NVENC (Ready)'
                              : 'NVIDIA NVENC (Unavailable)',
                          },
                          {
                            value: 'qsv',
                            label: encoderReport.qsvAvailable
                              ? 'Intel Quick Sync (Ready)'
                              : 'Intel Quick Sync (Unavailable)',
                          },
                          {
                            value: 'amf',
                            label: encoderReport.amfAvailable
                              ? 'AMD AMF (Ready)'
                              : 'AMD AMF (Unavailable)',
                          },
                          { value: 'software', label: 'Software (x264/x265/SVT-AV1)' },
                        ]}
                      />
                      <Input
                        label={t('bitrateKbps')}
                        type="number"
                        value={draftVideo.bitrateKbps}
                        onChange={(e) =>
                          setDraftVideo((p) => ({
                            ...p,
                            bitrateKbps: Number(e.target.value) || 8000,
                            preset: 'custom',
                          }))
                        }
                      />
                      <Input
                        label={t('keyframeInterval')}
                        type="number"
                        value={draftVideo.gopSeconds}
                        onChange={(e) =>
                          setDraftVideo((p) => ({ ...p, gopSeconds: Number(e.target.value) || 2 }))
                        }
                      />
                      <Dropdown
                        label={t('rateControl')}
                        value={draftVideo.rateControl}
                        onChange={(v) => setDraftVideo((p) => ({ ...p, rateControl: v as RateControlId }))}
                        options={[
                          { value: 'CBR', label: 'CBR' },
                          { value: 'VBR', label: 'VBR' },
                          { value: 'CQP', label: 'CQP' },
                        ]}
                      />
                      <Dropdown
                        label={t('encoderPreset')}
                        value={draftVideo.encoderPreset}
                        onChange={(v) =>
                          setDraftVideo((p) => ({
                            ...p,
                            encoderPreset: v as VideoSettings['encoderPreset'],
                          }))
                        }
                        options={[
                          { value: 'ultrafast', label: 'Ultrafast' },
                          { value: 'fast', label: 'Fast' },
                          { value: 'balanced', label: 'Balanced' },
                          { value: 'quality', label: 'Quality' },
                          { value: 'max-quality', label: 'Max Quality' },
                        ]}
                      />
                      <Dropdown
                        label={t('profile')}
                        value={draftVideo.profile}
                        onChange={(v) =>
                          setDraftVideo((p) => ({ ...p, profile: v as VideoSettings['profile'] }))
                        }
                        options={[
                          { value: 'baseline', label: 'Baseline' },
                          { value: 'main', label: 'Main' },
                          { value: 'high', label: 'High' },
                        ]}
                      />
                      <Dropdown
                        label={t('colorFormat')}
                        value={draftVideo.colorFormat}
                        onChange={(v) =>
                          setDraftVideo((p) => ({ ...p, colorFormat: v as VideoSettings['colorFormat'] }))
                        }
                        options={[
                          { value: 'NV12', label: 'NV12 (Recommended)' },
                          { value: 'I420', label: 'I420' },
                          { value: 'P010', label: 'P010 (10-bit HDR)' },
                        ]}
                      />
                      <Dropdown
                        label={t('colorDepth')}
                        value={draftVideo.colorDepth}
                        onChange={(v) =>
                          setDraftVideo((p) => ({ ...p, colorDepth: v as VideoSettings['colorDepth'] }))
                        }
                        options={[
                          { value: '8-bit', label: '8-bit' },
                          { value: '10-bit', label: '10-bit (where supported)' },
                        ]}
                      />
                      <Dropdown
                        label={t('frameRateMode')}
                        value={draftVideo.frameRateMode}
                        onChange={(v) =>
                          setDraftVideo((p) => ({
                            ...p,
                            frameRateMode: v as VideoSettings['frameRateMode'],
                          }))
                        }
                        options={[
                          { value: 'CFR', label: 'CFR (Constant Frame Rate)' },
                          { value: 'VFR', label: 'VFR (Variable Frame Rate)' },
                        ]}
                      />
                      <Dropdown
                        label={t('outputContainer')}
                        value={draftVideo.container}
                        onChange={(v) =>
                          setDraftVideo((p) => ({ ...p, container: v as VideoContainerId }))
                        }
                        options={[
                          { value: 'mp4', label: 'MP4' },
                          { value: 'mkv', label: 'MKV (Crash-resilient)' },
                        ]}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Right Tall Rounded Visual Preview Panel matching middle-left reference */}
              <div className="flex flex-col gap-3">
                <div className="relative rounded-2xl overflow-hidden border border-[#342D5C] bg-[#0C0B1B] aspect-[16/11] max-h-[228px] w-full shadow-[0_18px_40px_-14px_rgba(0,0,0,0.8)]">
                  <img
                    src={PREVIEW_ART_SRC}
                    alt={t('previewFraming')}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#080812]/90 via-transparent to-[#080812]/35" />
                  <div className="absolute top-3 start-3 flex items-center gap-1.5">
                    <StatusBadge
                      label={`${activeProfile.resolutionLabel} · ${activeProfile.fps} FPS`}
                      tone="purple"
                    />
                  </div>
                  <div className="absolute bottom-3 inset-x-3 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#DDD6FE]">
                    <LtrToken>{draftVideo.codec.toUpperCase()}</LtrToken>
                    <LtrToken>{Math.round(draftVideo.bitrateKbps / 1000)} Mbps</LtrToken>
                    <LtrToken>{draftVideo.container.toUpperCase()}</LtrToken>
                  </div>
                </div>

                {/* Stage 5.1: Hardware Encoder Availability Card */}
                <Card
                  tone="default"
                  padding="sm"
                  className="flex flex-col gap-2"
                  data-testid="af-encoder-probe-card"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Cpu className="w-3.5 h-3.5 text-[#C4B5FD] shrink-0" strokeWidth={1.75} />
                      <span className="text-[11px] font-semibold text-[#F5F3FF] truncate">
                        {t('encoderProbeTitle')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleProbeEncoders(true)}
                      disabled={probingEncoders}
                      className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#19182D] border border-[#2D274C] text-[10.5px] font-medium text-[#C4B5FD] hover:text-white hover:border-[#7C3AED] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3 h-3 shrink-0 ${probingEncoders ? 'animate-spin' : ''}`}
                        strokeWidth={1.75}
                      />
                      <span>{probingEncoders ? t('encoderProbing') : t('encoderProbeBtn')}</span>
                    </button>
                  </div>

                  {encoderReport.gpuName && (
                    <p className="text-[10.5px] text-[#A5A2BD] truncate font-mono">
                      <LtrToken>{encoderReport.gpuName}</LtrToken>
                    </p>
                  )}

                  <div className="flex flex-col gap-1.5">
                    {encoderReport.codecs.map((c) => {
                      const hasHw = c.nvenc || c.qsv || c.amf;
                      return (
                        <div
                          key={c.codec}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#0D0C1D] border border-white/[0.05] px-2.5 py-1.5"
                        >
                          <span className="text-[11px] font-mono text-[#E6E3FA]">
                            <LtrToken>{c.label}</LtrToken>
                          </span>
                          <StatusBadge
                            label={
                              hasHw
                                ? `${t('encoderHardwareReady')} · ${c.recommendedBackend.toUpperCase()}`
                                : t('encoderSoftwareOnly')
                            }
                            tone={hasHw ? 'success' : 'neutral'}
                          />
                        </div>
                      );
                    })}
                  </div>
                </Card>
              </div>
            </div>
          )}

          {subTab === 'audio' && (
            <div className="flex flex-col gap-4 max-w-2xl">
              {/* System Audio Card */}
              <Card tone="default" padding="md" className="flex flex-col gap-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Volume2 className="w-4 h-4 text-[#C4B5FD]" strokeWidth={1.75} />
                    <span className="text-sm font-semibold text-[#F5F3FF]">{t('systemAudio')}</span>
                  </div>
                  <ToggleSwitch
                    checked={audio.systemAudioEnabled}
                    onChange={(v) => onChangeAudio({ ...audio, systemAudioEnabled: v })}
                  />
                </div>
                <Dropdown
                  label={t('inputDevice')}
                  disabled={!audio.systemAudioEnabled}
                  value={audio.systemDevice}
                  onChange={(v) => onChangeAudio({ ...audio, systemDevice: v })}
                  options={(() => {
                    const renderDevices = audioDevices.filter((d) => d.kind === 'render');
                    const opts = renderDevices.map((d) => ({ value: d.name, label: d.name }));
                    if (!opts.some((o) => o.value === audio.systemDevice)) {
                      opts.unshift({ value: audio.systemDevice, label: audio.systemDevice });
                    }
                    return opts;
                  })()}
                />
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onChangeAudio({ ...audio, systemMuted: !audio.systemMuted })}
                    aria-label={audio.systemMuted ? t('unmute') : t('mute')}
                    className="h-8 w-8 rounded-lg bg-[#19182D] border border-[#2D274C] inline-flex items-center justify-center text-[#C4C1D9] cursor-pointer"
                  >
                    {audio.systemMuted ? <VolumeX className="w-4 h-4 text-[#F43F5E]" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={!audio.systemAudioEnabled || audio.systemMuted}
                    value={audio.systemVolume}
                    onChange={(e) => onChangeAudio({ ...audio, systemVolume: Number(e.target.value) })}
                    className="flex-1 accent-[#7C3AED]"
                    aria-label={t('volume')}
                  />
                  <span className="w-10 text-end font-mono text-xs tabular-nums text-[#F5F3FF]">
                    {audio.systemMuted ? '0%' : `${audio.systemVolume}%`}
                  </span>
                </div>
              </Card>

              {/* Microphone Card + Real On-Demand Web Audio API Test */}
              <Card tone="default" padding="md" className="flex flex-col gap-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Mic className="w-4 h-4 text-[#C4B5FD]" strokeWidth={1.75} />
                    <span className="text-sm font-semibold text-[#F5F3FF]">{t('microphone')}</span>
                  </div>
                  <ToggleSwitch
                    checked={audio.micEnabled}
                    onChange={(v) => {
                      if (!v && micTesting) stopMicTest();
                      onChangeAudio({ ...audio, micEnabled: v });
                    }}
                  />
                </div>
                <Dropdown
                  label={t('inputDevice')}
                  disabled={!audio.micEnabled}
                  value={audio.micDevice}
                  onChange={(v) => onChangeAudio({ ...audio, micDevice: v })}
                  options={(() => {
                    const captureDevices = audioDevices.filter((d) => d.kind === 'capture');
                    const opts = captureDevices.map((d) => ({ value: d.name, label: d.name }));
                    if (!opts.some((o) => o.value === audio.micDevice)) {
                      opts.unshift({ value: audio.micDevice, label: audio.micDevice });
                    }
                    return opts;
                  })()}
                />
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onChangeAudio({ ...audio, micMuted: !audio.micMuted })}
                    aria-label={audio.micMuted ? t('unmute') : t('mute')}
                    className="h-8 w-8 rounded-lg bg-[#19182D] border border-[#2D274C] inline-flex items-center justify-center text-[#C4C1D9] cursor-pointer"
                  >
                    {audio.micMuted ? <MicOff className="w-4 h-4 text-[#F43F5E]" /> : <Mic className="w-4 h-4" />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={!audio.micEnabled || audio.micMuted}
                    value={audio.micVolume}
                    onChange={(e) => onChangeAudio({ ...audio, micVolume: Number(e.target.value) })}
                    className="flex-1 accent-[#7C3AED]"
                    aria-label={t('volume')}
                  />
                  <span className="w-10 text-end font-mono text-xs tabular-nums text-[#F5F3FF]">
                    {audio.micMuted ? '0%' : `${audio.micVolume}%`}
                  </span>
                </div>

                {/* Live Microphone Level Meter & Explicit Test Button */}
                <div className="pt-2 border-t border-white/[0.06] flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[#A5A2BD]">
                      {micError ?? (micTesting ? 'Live Web Audio input meter active' : t('micTestIdle'))}
                    </span>
                    <Button
                      variant={micTesting ? 'danger' : 'secondary'}
                      size="sm"
                      disabled={!audio.micEnabled}
                      onClick={handleToggleMicTest}
                    >
                      {micTesting ? t('micTestStop') : t('micTestStart')}
                    </Button>
                  </div>
                  <ProgressBar
                    value={
                      micTesting
                        ? micLevel
                        : audio.micEnabled && !audio.micMuted
                          ? Math.round(audioLevels?.micRmsPercent ?? 0)
                          : 0
                    }
                    tone={(micTesting ? micLevel : audioLevels?.micRmsPercent ?? 0) > 82 ? 'recording' : 'success'}
                  />
                </div>
              </Card>

              {/* Multi-Track & Format Options */}
              <Card tone="default" padding="md" className="flex flex-col gap-3.5">
                <ToggleSwitch
                  checked={audio.monitoringEnabled}
                  onChange={(v) => onChangeAudio({ ...audio, monitoringEnabled: v })}
                  label={t('audioMonitoring')}
                />
                <ToggleSwitch
                  checked={audio.multiTrackEnabled}
                  onChange={(v) => onChangeAudio({ ...audio, multiTrackEnabled: v })}
                  label={t('multiTrackAudio')}
                  description={t('multiTrackDesc')}
                />
                <ToggleSwitch
                  checked={audio.includeMixedTrack}
                  onChange={(v) => onChangeAudio({ ...audio, includeMixedTrack: v })}
                  label={t('includeMixedTrack')}
                  description={t('includeMixedTrackDesc')}
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <Dropdown
                    label={t('audioBitrate')}
                    value={String(audio.audioBitrateKbps)}
                    onChange={(v) =>
                      onChangeAudio({
                        ...audio,
                        audioBitrateKbps: Number(v) as AudioSettings['audioBitrateKbps'],
                      })
                    }
                    options={[
                      { value: '128', label: '128 Kbps' },
                      { value: '192', label: '192 Kbps' },
                      { value: '256', label: '256 Kbps' },
                      { value: '320', label: '320 Kbps' },
                    ]}
                  />
                  <Dropdown
                    label={t('audioFormat')}
                    value={audio.audioFormat}
                    onChange={(v) =>
                      onChangeAudio({ ...audio, audioFormat: v as AudioSettings['audioFormat'] })
                    }
                    options={[
                      { value: 'AAC', label: 'AAC' },
                      { value: 'Opus', label: 'Opus' },
                      { value: 'FLAC', label: 'FLAC' },
                    ]}
                  />
                  <Input
                    label={t('syncOffset')}
                    type="number"
                    value={audio.syncOffsetMs}
                    onChange={(e) =>
                      onChangeAudio({ ...audio, syncOffsetMs: Number(e.target.value) || 0 })
                    }
                  />
                </div>
              </Card>
            </div>
          )}

          {subTab === 'hotkeys' && (
            <ShortcutsPage
              shortcuts={shortcuts}
              onChangeShortcuts={onChangeShortcuts}
              embedded
              onNotify={onNotify}
            />
          )}

          {subTab === 'advanced' && (
            <div className="flex flex-col gap-4 max-w-2xl">
              <Card tone="default" padding="md" className="flex flex-col gap-4">
                <Dropdown
                  label={t('targetPickerMethodLabel')}
                  value={advanced.gameCaptureMethod}
                  onChange={(v) =>
                    onChangeAdvanced({ ...advanced, gameCaptureMethod: v as GameCaptureMethod })
                  }
                  options={[
                    { value: 'auto-isolated', label: t('methodAutoIsolated') },
                    { value: 'wgc-per-window', label: t('methodWgc') },
                    { value: 'native-hook', label: t('methodNativeHook') },
                  ]}
                />
                <ToggleSwitch
                  checked={advanced.strictIsolationLock}
                  onChange={(v) => onChangeAdvanced({ ...advanced, strictIsolationLock: v })}
                  label={t('strictIsolationLabel')}
                  description={t('strictIsolationDesc')}
                />
                <ToggleSwitch
                  checked={advanced.crashRecoveryEnabled}
                  onChange={(v) => onChangeAdvanced({ ...advanced, crashRecoveryEnabled: v })}
                  label={t('crashRecovery')}
                  description={t('crashRecoveryDesc')}
                />
              </Card>

              <Card tone="default" padding="md">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-[#A855F7] shrink-0 mt-0.5" strokeWidth={1.75} />
                  <div>
                    <p className="text-sm font-semibold text-[#F5F3FF]">{t('antiCheatNoteTitle')}</p>
                    <p className="text-xs text-[#A5A2BD] mt-1 leading-relaxed">
                      {t('antiCheatNoteBody')}
                    </p>
                  </div>
                </div>
              </Card>

              <Card tone="default" padding="md" className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#F5F3FF]">{t('diagnosticsLogs')}</p>
                  <p className="text-xs text-[#77748F] mt-0.5">
                    JSON snapshot of active AFTER FREAM configuration
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Download className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  onClick={handleExportDiagnostics}
                >
                  {t('exportDiagnostics')}
                </Button>
              </Card>
            </div>
          )}

          {/* Bottom-Right Apply & Reset Buttons matching reference */}
          {subTab === 'video' && (
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/[0.06]">
              <Button variant="primary" className="px-6 rounded-full" onClick={handleApply}>
                {t('apply')}
              </Button>
              <Button variant="secondary" className="px-5 rounded-full" onClick={handleReset}>
                {t('reset')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (embedded) return body;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('recSettingsTitle')}
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-7 bg-[#04040B]/75 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-[960px] h-[min(660px,88vh)] rounded-[20px] af-window-shell overflow-hidden flex flex-col">
        {body}
      </div>
    </div>
  );
};
