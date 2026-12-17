import React, { useMemo } from 'react';
import { AlertTriangle, BarChart3, Clock, Cpu, HardDrive, Info, Radio } from 'lucide-react';
import { LtrToken, useI18n } from '../i18n';
import type {
  PerformanceSettings,
  RecordingState,
  RuntimeEnvironment,
  StorageReadout,
  TelemetryHistory,
} from '../types/app';
import {
  evaluatePerformanceWarning,
  formatElapsedSeconds,
  formatMetricValue,
  formatStorageReadout,
} from '../utils/appLogic';
import { Button, Card, RingGauge, SparklineChart, StatusBadge } from '../components/ui';

export interface PerformancePageProps {
  environment: RuntimeEnvironment;
  telemetry: TelemetryHistory;
  recording: RecordingState;
  storage: StorageReadout;
  settings: PerformanceSettings;
  onChangePolling: (ms: PerformanceSettings['pollingIntervalMs']) => void;
  onOpenRecordingSettings: () => void;
}

export const PerformancePage: React.FC<PerformancePageProps> = ({
  environment,
  telemetry,
  recording,
  storage,
  settings,
  onChangePolling,
  onOpenRecordingSettings,
}) => {
  const { t } = useI18n();
  const latest = telemetry.latest;
  const storageDisplay = formatStorageReadout(storage);

  const adaptiveWarning = useMemo(
    () => (settings.adaptiveWarningsEnabled ? evaluatePerformanceWarning(latest) : null),
    [latest, settings.adaptiveWarningsEnabled]
  );

  const fpsDisplay = formatMetricValue(latest?.recordingFps, '');
  const droppedDisplay = formatMetricValue(latest?.droppedFramesPercent, '%', 1);
  const encoderUsageDisplay = formatMetricValue(latest?.gpuEncoderPercent, '%');

  return (
    <section
      aria-label={t('perfTitle')}
      className="relative flex-1 h-full overflow-y-auto px-8 pt-6 pb-8 flex flex-col gap-5"
    >
      {/* Header matching bottom-center reference panel */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#536DFF]/15 border border-[#536DFF]/35 flex items-center justify-center">
            <BarChart3 className="w-5 h-5 text-[#7BA4FF]" strokeWidth={1.75} />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#F5F3FF]">{t('perfTitle')}</h1>
            <p className="text-[13px] text-[#A5A2BD] mt-0.5">{t('perfSubtitle')}</p>
          </div>
        </div>

        {/* Configurable Lightweight Polling Interval (500ms / 1000ms / 2000ms) */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#A5A2BD]">{t('perfPollingInterval')}:</span>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#121225] border border-[#29243F]">
            {([500, 1000, 2000] as const).map((ms) => (
              <button
                key={ms}
                type="button"
                aria-pressed={settings.pollingIntervalMs === ms}
                onClick={() => onChangePolling(ms)}
                className={`px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                  settings.pollingIntervalMs === ms
                    ? 'bg-[#7C3AED] text-white font-semibold'
                    : 'text-[#A5A2BD] hover:text-[#F5F3FF]'
                }`}
              >
                <LtrToken>{ms}ms</LtrToken>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Adaptive Performance Warning Banner (Only when real overload telemetry exists) */}
      {adaptiveWarning && (
        <div
          role="alert"
          className="rounded-2xl bg-[#F59E0B]/12 border border-[#F59E0B]/45 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" strokeWidth={1.75} />
            <div>
              <p className="text-sm font-semibold text-[#FDE68A]">{t('perfAdaptiveTitle')}</p>
              <p className="text-xs text-[#FDE68A]/85 mt-0.5">
                {adaptiveWarning.reasonKey === 'droppedFrames'
                  ? t('perfAdaptiveDropped')
                  : adaptiveWarning.reasonKey === 'encoderOverload'
                    ? t('perfAdaptiveEncoder')
                    : t('perfAdaptiveHighLoad')}
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={onOpenRecordingSettings}>
            {t('recordingPreferences')}
          </Button>
        </div>
      )}

      {/* Primary Hero Telemetry Panel matching bottom-center reference */}
      <Card tone="default" padding="lg">
        <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_1fr] gap-6 items-center">
          {/* 4 Circular Ring Gauges (CPU blue/cyan, GPU green, RAM purple, VRAM violet/magenta) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 place-items-center">
            <RingGauge
              label="CPU"
              valuePercent={latest?.cpuPercent ?? null}
              size={94}
              strokeWidth={7}
              accentColor="#38BDF8"
            />
            <RingGauge
              label="GPU"
              valuePercent={latest?.gpuPercent ?? null}
              size={94}
              strokeWidth={7}
              accentColor="#22C55E"
            />
            <RingGauge
              label="RAM"
              valuePercent={latest?.ramUsedGb !== null && latest?.ramUsedGb !== undefined ? Math.min(100, (latest.ramUsedGb / 32) * 100) : null}
              displayValue={formatMetricValue(latest?.ramUsedGb, ' GB', 1)}
              size={94}
              strokeWidth={7}
              accentColor="#7C3AED"
            />
            <RingGauge
              label="VRAM"
              valuePercent={latest?.vramUsedGb !== null && latest?.vramUsedGb !== undefined ? Math.min(100, (latest.vramUsedGb / 16) * 100) : null}
              displayValue={formatMetricValue(latest?.vramUsedGb, ' GB', 1)}
              size={94}
              strokeWidth={7}
              accentColor="#C084FC"
            />
          </div>

          {/* Right Live Metrics Column + Glowing Purple Live Area Sparkline */}
          <div className="flex flex-col sm:flex-row xl:flex-row items-stretch sm:items-center gap-5 border-t xl:border-t-0 xl:border-s border-white/[0.06] pt-5 xl:pt-0 xl:ps-6">
            <div className="flex flex-col gap-3 min-w-[140px]">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#A5A2BD]">
                  <span>{t('perfRecordingFps')}</span>
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${
                      recording.phase === 'recording'
                        ? 'bg-[#22C55E] shadow-[0_0_8px_#22C55E]'
                        : 'bg-[#77748F]'
                    }`}
                  />
                </div>
                <p className="text-[28px] font-bold font-mono tabular-nums text-[#F5F3FF] leading-tight mt-0.5">
                  <LtrToken>{fpsDisplay}</LtrToken>
                </p>
              </div>

              <div>
                <p className="text-xs text-[#A5A2BD]">{t('perfDroppedFrames')}</p>
                <p className="text-base font-semibold font-mono tabular-nums text-[#F5F3FF] mt-0.5">
                  <LtrToken>{droppedDisplay}</LtrToken>
                </p>
              </div>
            </div>

            <div className="flex-1 min-w-[160px] rounded-xl bg-[#0D0C1D]/90 border border-[#29243F] p-3">
              <SparklineChart
                primarySeries={telemetry.cpuSeries}
                secondarySeries={telemetry.gpuSeries}
                height={74}
                width={220}
                ariaLabel="Live CPU and GPU performance graph"
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Secondary Compact Spec Sec 14 Telemetry Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <Card tone="default" padding="md">
          <div className="flex items-center gap-2 text-xs text-[#A5A2BD]">
            <Cpu className="w-3.5 h-3.5 text-[#A855F7]" strokeWidth={1.75} />
            <span>{t('perfGpuEncoder')}</span>
          </div>
          <p className="text-lg font-semibold font-mono tabular-nums text-[#F5F3FF] mt-2">
            <LtrToken>{encoderUsageDisplay}</LtrToken>
          </p>
        </Card>

        <Card tone="default" padding="md">
          <div className="flex items-center gap-2 text-xs text-[#A5A2BD]">
            <Radio className="w-3.5 h-3.5 text-[#536DFF]" strokeWidth={1.75} />
            <span>{t('perfEncoderStatus')}</span>
          </div>
          <div className="mt-2">
            <StatusBadge
              label={environment === 'windows-native' ? settings.encoderPreference.toUpperCase() : t('idle')}
              tone={environment === 'windows-native' ? 'success' : 'neutral'}
            />
          </div>
        </Card>

        <Card tone="default" padding="md">
          <div className="flex items-center gap-2 text-xs text-[#A5A2BD]">
            <Radio className="w-3.5 h-3.5 text-[#F43F5E]" strokeWidth={1.75} />
            <span>{t('perfCaptureStatus')}</span>
          </div>
          <div className="mt-2">
            <StatusBadge
              label={
                recording.phase === 'recording'
                  ? t('startRecording')
                  : recording.phase === 'paused'
                    ? t('hudPaused')
                    : t('idle')
              }
              tone={
                recording.phase === 'recording'
                  ? 'recording'
                  : recording.phase === 'paused'
                    ? 'warning'
                    : 'neutral'
              }
            />
          </div>
        </Card>

        <Card tone="default" padding="md">
          <div className="flex items-center gap-2 text-xs text-[#A5A2BD]">
            <Clock className="w-3.5 h-3.5 text-[#C4B5FD]" strokeWidth={1.75} />
            <span>{t('perfRecDuration')}</span>
          </div>
          <p className="text-lg font-semibold font-mono tabular-nums text-[#F5F3FF] mt-2">
            <LtrToken>{formatElapsedSeconds(recording.elapsedSeconds)}</LtrToken>
          </p>
        </Card>

        <Card tone="default" padding="md">
          <div className="flex items-center gap-2 text-xs text-[#A5A2BD]">
            <HardDrive className="w-3.5 h-3.5 text-[#22C55E]" strokeWidth={1.75} />
            <span>{t('perfStorageAvail')}</span>
          </div>
          <p className="text-lg font-semibold font-mono tabular-nums text-[#F5F3FF] mt-2">
            <LtrToken>
              {storageDisplay.valueText}
              {storageDisplay.unitLabel ? ` ${storageDisplay.unitLabel}` : ''}
            </LtrToken>
          </p>
        </Card>
      </div>

      {/* Honest Web Preview Notice */}
      {environment === 'web-preview' && (
        <div className="rounded-2xl bg-[#111024]/85 border border-[#2C264A] px-4 py-3 flex items-start gap-3 text-xs text-[#A5A2BD]">
          <Info className="w-4 h-4 text-[#A855F7] shrink-0 mt-0.5" strokeWidth={1.75} />
          <p className="leading-relaxed">{t('perfPreviewBanner')}</p>
        </div>
      )}
    </section>
  );
};
