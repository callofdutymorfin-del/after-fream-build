import React, { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, HardDrive, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { LtrToken, useI18n } from '../i18n';
import type { ReplayBufferSettings, ReplayHistoryEntry, ReplayStatusSnapshot } from '../types/app';
import { estimateReplayBufferBytes, formatBytes } from '../utils/appLogic';
import { Button, Dropdown, Input, StatusBadge } from './ui';

export interface InstantReplayBarProps {
  open: boolean;
  windowSeconds: number;
  replaySettings: ReplayBufferSettings;
  replayStatus?: ReplayStatusSnapshot | null;
  replayHistory?: ReplayHistoryEntry[];
  videoBitrateKbps?: number;
  hotkeyLabel?: string;
  onChangeWindowSeconds: (seconds: number) => void;
  onChangeReplaySettings: (next: ReplayBufferSettings) => void;
  onSaveReplay: (seconds: number) => void;
  onClose: () => void;
}

const PRESET_DURATIONS = ['15', '30', '60', '90', '120'] as const;

export const InstantReplayBar: React.FC<InstantReplayBarProps> = ({
  open,
  windowSeconds,
  replaySettings,
  replayStatus = null,
  replayHistory = [],
  videoBitrateKbps = 16000,
  hotkeyLabel = 'F11',
  onChangeWindowSeconds,
  onChangeReplaySettings,
  onSaveReplay,
  onClose,
}) => {
  const { t } = useI18n();
  const isPreset = PRESET_DURATIONS.includes(
    String(windowSeconds) as (typeof PRESET_DURATIONS)[number]
  );
  const [mode, setMode] = useState<string>(isPreset ? String(windowSeconds) : 'custom');
  const [customSec, setCustomSec] = useState<number>(windowSeconds);
  const [optionsOpen, setOptionsOpen] = useState(false);

  if (!open) return null;

  const effectiveSeconds = mode === 'custom' ? Math.max(5, Math.min(600, customSec)) : Number(mode);
  const capBytes =
    replaySettings.storageMode === 'disk'
      ? replaySettings.diskCapGb * 1024 * 1024 * 1024
      : replaySettings.memoryCapMb * 1024 * 1024;
  const estBufferBytes =
    replayStatus && replayStatus.usedBytes > 0
      ? replayStatus.usedBytes
      : estimateReplayBufferBytes(effectiveSeconds, videoBitrateKbps, capBytes);

  return (
    <div
      role="region"
      aria-label={t('instantReplayTitle')}
      className="fixed bottom-6 start-6 z-40 max-w-[calc(100vw-3rem)] flex flex-col gap-2.5"
    >
      {/* Expandable Stage 6.3 Ring Buffer Configuration & Recent Replay History Panel */}
      {optionsOpen && (
        <div className="relative z-20 w-[min(560px,calc(100vw-3rem))] rounded-2xl bg-[#100E24]/96 border border-[#3B3363] shadow-[0_24px_56px_-12px_rgba(0,0,0,0.92)] backdrop-blur-xl p-4 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[#C4B5FD]" strokeWidth={1.75} />
              <span className="text-xs font-semibold text-[#F5F3FF]">
                {t('replayStorageMode')} &amp; {t('replayProfileMode')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge
                label={`${formatBytes(estBufferBytes)} / ${formatBytes(capBytes)}`}
                tone="purple"
              />
              <kbd className="px-2 py-0.5 rounded bg-[#19182D] border border-[#342C59] text-[10px] font-mono text-[#C4B5FD]">
                <LtrToken>{hotkeyLabel}</LtrToken>
              </kbd>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Dropdown
              label={t('replayStorageMode')}
              value={replaySettings.storageMode}
              onChange={(v) =>
                onChangeReplaySettings({
                  ...replaySettings,
                  storageMode: v as ReplayBufferSettings['storageMode'],
                })
              }
              options={[
                { value: 'ram', label: t('replayStorageRam') },
                { value: 'disk', label: t('replayStorageDisk') },
              ]}
            />
            {replaySettings.storageMode === 'ram' ? (
              <Input
                label={t('replayMemoryCap')}
                type="number"
                min={128}
                max={8192}
                value={replaySettings.memoryCapMb}
                onChange={(e) =>
                  onChangeReplaySettings({
                    ...replaySettings,
                    memoryCapMb: Math.max(128, Number(e.target.value) || 1024),
                  })
                }
              />
            ) : (
              <Input
                label={t('replayDiskCap')}
                type="number"
                min={1}
                max={64}
                value={replaySettings.diskCapGb}
                onChange={(e) =>
                  onChangeReplaySettings({
                    ...replaySettings,
                    diskCapGb: Math.max(1, Number(e.target.value) || 4),
                  })
                }
              />
            )}
          </div>

          <Dropdown
            label={t('replayProfileMode')}
            value={replaySettings.profileMode}
            onChange={(v) =>
              onChangeReplaySettings({
                ...replaySettings,
                profileMode: v as ReplayBufferSettings['profileMode'],
              })
            }
            options={[
              { value: 'match-recording', label: t('replayMatchStream') },
              { value: 'independent', label: t('replayIndependentProfile') },
            ]}
          />

          {replaySettings.profileMode === 'independent' && (
            <div className="flex flex-col gap-2.5 rounded-xl bg-[#16132E] border border-[#3A2E66] p-3">
              <div className="grid grid-cols-2 gap-2.5">
                <Dropdown
                  label={t('resolution')}
                  value={replaySettings.independentResolution}
                  onChange={(v) =>
                    onChangeReplaySettings({
                      ...replaySettings,
                      independentResolution: v as ReplayBufferSettings['independentResolution'],
                    })
                  }
                  options={[
                    { value: '720p', label: '720p' },
                    { value: '1080p', label: '1080p' },
                    { value: '1440p', label: '1440p' },
                  ]}
                />
                <Dropdown
                  label={t('fpsLabel')}
                  value={replaySettings.independentFps}
                  onChange={(v) =>
                    onChangeReplaySettings({
                      ...replaySettings,
                      independentFps: v as ReplayBufferSettings['independentFps'],
                    })
                  }
                  options={[
                    { value: '30', label: '30 FPS' },
                    { value: '60', label: '60 FPS' },
                    { value: '120', label: '120 FPS' },
                  ]}
                />
              </div>
              <div className="flex items-start gap-2 text-[11px] text-[#FDE68A]">
                <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0 mt-0.5" />
                <span>{t('replayExtraLoadNote')}</span>
              </div>
            </div>
          )}

          {replayHistory.length > 0 && (
            <div className="pt-2 border-t border-white/[0.06] flex flex-col gap-1.5">
              <p className="text-[11px] font-semibold text-[#A5A2BD]">{t('replayRecentHistory')}</p>
              <div className="flex flex-col gap-1 max-h-24 overflow-y-auto">
                {replayHistory.slice(0, 4).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between text-[11px] bg-[#0C0B1C] border border-white/[0.05] rounded-lg px-2.5 py-1.5"
                  >
                    <span className="text-[#F5F3FF] truncate font-mono">
                      <LtrToken>{entry.fileName}</LtrToken>
                    </span>
                    <span className="text-[#A5A2BD] shrink-0 ms-2 font-mono tabular-nums">
                      <LtrToken>
                        {entry.durationSeconds}s
                        {entry.sizeBytes ? ` · ${formatBytes(entry.sizeBytes)}` : ''}
                      </LtrToken>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Primary Glowing Pill matching bottom-left reference */}
      <div className="relative z-10 rounded-full px-5 py-3 bg-[#100E24]/95 border border-[#7C3AED]/65 shadow-[0_0_40px_-8px_rgba(147,51,255,0.75),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl flex flex-wrap items-center gap-3.5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#7C3AED]/20 border border-[#A855F7]/45 flex items-center justify-center shadow-[0_0_18px_-2px_rgba(168,85,247,0.75)]">
            <RotateCcw className="w-5 h-5 text-[#C084FC]" strokeWidth={2} />
          </div>
          <div>
            <p className="text-sm font-bold text-[#F5F3FF] leading-tight">
              {t('instantReplayTitle')}
            </p>
            <p className="text-[11.5px] text-[#A5A2BD]">{t('instantReplaySub')}</p>
          </div>
        </div>

        <div className="w-[176px]">
          <Dropdown
            value={mode}
            onChange={(val) => {
              setMode(val);
              if (val !== 'custom') {
                onChangeWindowSeconds(Number(val));
              }
            }}
            options={[
              { value: '15', label: t('lastSeconds', { sec: 15 }) },
              { value: '30', label: t('lastSeconds', { sec: 30 }) },
              { value: '60', label: t('lastSeconds', { sec: 60 }) },
              { value: '90', label: t('lastSeconds', { sec: 90 }) },
              { value: '120', label: t('lastSeconds', { sec: 120 }) },
              { value: 'custom', label: t('customDuration') },
            ]}
          />
        </div>

        {mode === 'custom' && (
          <div className="w-20" dir="ltr">
            <Input
              type="number"
              min={5}
              max={600}
              aria-label="Custom seconds"
              value={customSec}
              onChange={(e) => {
                const v = Number(e.target.value) || 30;
                setCustomSec(v);
                onChangeWindowSeconds(v);
              }}
            />
          </div>
        )}

        <Button
          variant="primary"
          size="md"
          className="rounded-full px-5"
          onClick={() => onSaveReplay(effectiveSeconds)}
        >
          {t('saveReplayBtn')}
        </Button>

        <button
          type="button"
          onClick={() => setOptionsOpen((v) => !v)}
          aria-label="Replay buffer options"
          aria-expanded={optionsOpen}
          className="h-8 px-2.5 rounded-full inline-flex items-center gap-1 text-xs text-[#C4B5FD] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
          {optionsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label={t('close')}
          className="h-8 w-8 rounded-full inline-flex items-center justify-center text-[#A5A2BD] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
};
