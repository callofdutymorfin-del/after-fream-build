import React, { useState } from 'react';
import {
  Gauge,
  Globe,
  HardDrive,
  Keyboard,
  Languages,
  Layers,
  MonitorPlay,
  RotateCcw,
  Settings as SettingsIcon,
  Sliders,
  Trash2,
  Video,
  Volume2,
} from 'lucide-react';
import { Button, Card, Dropdown, Input, StatusBadge, ToggleSwitch } from '../components/ui';
import { LtrToken, useI18n } from '../i18n';
import type {
  AppConfig,
  AudioLevelsPayload,
  CaptureModeId,
  HardwareEncoderId,
  LanguageCode,
  ScreenshotFormatId,
  StorageReadout,
} from '../types/app';
import { createDefaultAppConfig, formatStorageReadout } from '../utils/appLogic';
import { RecordingSettingsModal } from './RecordingSettingsModal';
import { ShortcutsPage } from './ShortcutsPage';

export type SettingsCategoryId =
  | 'general'
  | 'recording'
  | 'video'
  | 'audio'
  | 'hotkeys'
  | 'performance'
  | 'storage'
  | 'advanced'
  | 'language';

export interface SettingsPageProps {
  config: AppConfig;
  storage: StorageReadout;
  audioLevels?: AudioLevelsPayload | null;
  hudVisible: boolean;
  onUpdateConfig: (updater: (prev: AppConfig) => AppConfig) => void;
  onToggleHudPreview: () => void;
  onOpenWizard: () => void;
  onNotify: (title: string, description?: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  config,
  storage,
  audioLevels = null,
  hudVisible,
  onUpdateConfig,
  onToggleHudPreview,
  onOpenWizard,
  onNotify,
}) => {
  const { t, setLanguage } = useI18n();
  const [category, setCategory] = useState<SettingsCategoryId>('general');
  const [newGameEntry, setNewGameEntry] = useState('');

  const storageDisplay = formatStorageReadout(storage);

  const categories: Array<{
    id: SettingsCategoryId;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }> = [
    { id: 'general', label: t('setCatGeneral'), icon: SettingsIcon },
    { id: 'recording', label: t('setCatRecording'), icon: MonitorPlay },
    { id: 'video', label: t('setCatVideo'), icon: Video },
    { id: 'audio', label: t('setCatAudio'), icon: Volume2 },
    { id: 'hotkeys', label: t('setCatHotkeys'), icon: Keyboard },
    { id: 'performance', label: t('setCatPerformance'), icon: Gauge },
    { id: 'storage', label: t('setCatStorage'), icon: HardDrive },
    { id: 'advanced', label: t('setCatAdvanced'), icon: Sliders },
    { id: 'language', label: t('setCatLanguage'), icon: Languages },
  ];

  const handleResetAll = () => {
    const defaults = createDefaultAppConfig();
    onUpdateConfig(() => ({ ...defaults, wizardCompleted: true, language: config.language }));
    onNotify(t('setResetConfig'), 'Configuration restored to clean defaults.', 'info');
  };

  return (
    <section
      aria-label={t('settingsTitle')}
      className="flex flex-1 h-full min-h-0 overflow-hidden"
    >
      {/* Left 9-Category Sub-Sidebar matching bottom-right reference panel */}
      <aside
        aria-label="Settings categories"
        className="w-[194px] shrink-0 h-full overflow-y-auto border-e border-white/[0.06] bg-[#0B0A19]/65 px-3 py-5 flex flex-col gap-1"
      >
        <div className="px-2.5 pb-3 mb-1 border-b border-white/[0.06]">
          <h1 className="text-base font-bold text-[#F5F3FF] tracking-tight">{t('settingsTitle')}</h1>
          <p className="text-[11px] text-[#77748F] mt-0.5 leading-snug">{t('settingsSubtitle')}</p>
        </div>

        {categories.map((cat) => {
          const Icon = cat.icon;
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              aria-pressed={active}
              className={[
                'w-full h-9 px-3 rounded-xl flex items-center gap-2.5 text-[13px] transition-colors cursor-pointer',
                active
                  ? 'af-nav-active text-white font-semibold'
                  : 'text-[#A5A2BD] hover:text-[#F5F3FF] hover:bg-white/[0.045]',
              ].join(' ')}
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{cat.label}</span>
            </button>
          );
        })}
      </aside>

      {/* Right Settings Content */}
      <div className="flex-1 min-w-0 h-full overflow-y-auto px-7 py-6">
        <div className="max-w-3xl flex flex-col gap-5">
          {category === 'general' && (
            <>
              <div>
                <h2 className="text-xl font-bold text-[#F5F3FF]">{t('setCatGeneral')}</h2>
                <p className="text-xs text-[#A5A2BD] mt-1">{t('settingsSubtitle')}</p>
              </div>

              <Card tone="default" padding="none" className="divide-y divide-white/[0.06]">
                <div className="px-4 py-3.5">
                  <ToggleSwitch
                    checked={config.general.launchOnStartup}
                    onChange={(v) =>
                      onUpdateConfig((c) => ({ ...c, general: { ...c.general, launchOnStartup: v } }))
                    }
                    label={t('setLaunchStartup')}
                  />
                </div>
                <div className="px-4 py-3.5">
                  <ToggleSwitch
                    checked={config.general.showFloatingInterface}
                    onChange={(v) =>
                      onUpdateConfig((c) => ({
                        ...c,
                        general: { ...c.general, showFloatingInterface: v },
                      }))
                    }
                    label={t('setShowFloating')}
                  />
                </div>
                <div className="px-4 py-3.5">
                  <ToggleSwitch
                    checked={config.general.enableHardwareAcceleration}
                    onChange={(v) =>
                      onUpdateConfig((c) => ({
                        ...c,
                        general: { ...c.general, enableHardwareAcceleration: v },
                      }))
                    }
                    label={t('setHardwareAccel')}
                  />
                </div>
                <div className="px-4 py-3.5">
                  <ToggleSwitch
                    checked={config.general.autoUpdate}
                    onChange={(v) =>
                      onUpdateConfig((c) => ({ ...c, general: { ...c.general, autoUpdate: v } }))
                    }
                    label={t('setAutoUpdate')}
                  />
                </div>
                <div className="px-4 py-3.5">
                  <ToggleSwitch
                    checked={config.general.minimizeToTray}
                    onChange={(v) =>
                      onUpdateConfig((c) => ({ ...c, general: { ...c.general, minimizeToTray: v } }))
                    }
                    label={t('setMinimizeTray')}
                  />
                </div>
                <div className="px-4 py-3.5">
                  <ToggleSwitch
                    checked={config.general.startMinimized}
                    onChange={(v) =>
                      onUpdateConfig((c) => ({ ...c, general: { ...c.general, startMinimized: v } }))
                    }
                    label={t('setStartMinimized')}
                  />
                </div>
                <div className="px-4 py-3.5">
                  <ToggleSwitch
                    checked={config.general.showNotifications}
                    onChange={(v) =>
                      onUpdateConfig((c) => ({
                        ...c,
                        general: { ...c.general, showNotifications: v },
                      }))
                    }
                    label={t('setShowNotifications')}
                  />
                </div>
              </Card>

              <Card tone="default" padding="md" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Dropdown
                  label={t('setTheme')}
                  value={config.general.theme}
                  onChange={(v) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      general: { ...c.general, theme: v as AppConfig['general']['theme'] },
                    }))
                  }
                  options={[
                    { value: 'cosmic-dark', label: 'Cosmic Purple Glass (Default)' },
                    { value: 'midnight-oled', label: 'Midnight Deep Obsidian' },
                  ]}
                />
                <Dropdown
                  label={t('setCloseBehavior')}
                  value={config.general.closeBehavior}
                  onChange={(v) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      general: {
                        ...c.general,
                        closeBehavior: v as AppConfig['general']['closeBehavior'],
                      },
                    }))
                  }
                  options={[
                    { value: 'ask', label: 'Ask before closing' },
                    { value: 'minimize-tray', label: 'Minimize to system tray' },
                    { value: 'exit', label: 'Exit immediately' },
                  ]}
                />
              </Card>
            </>
          )}

          {category === 'recording' && (
            <>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-[#F5F3FF]">{t('setCatRecording')}</h2>
                <Button
                  variant="secondary"
                  size="sm"
                  selected={hudVisible}
                  onClick={onToggleHudPreview}
                >
                  {t('setPreviewHudBtn')}
                </Button>
              </div>

              <Card tone="default" padding="md" className="flex flex-col gap-4">
                <Dropdown
                  label={t('captureTitle')}
                  value={config.captureMode}
                  onChange={(v) =>
                    onUpdateConfig((c) => ({ ...c, captureMode: v as CaptureModeId }))
                  }
                  options={[
                    { value: 'game', label: t('modeGameTitle') },
                    { value: 'desktop', label: t('modeDesktopTitle') },
                    { value: 'window', label: t('modeWindowTitle') },
                    { value: 'region', label: t('modeRegionTitle') },
                  ]}
                />
                <Input
                  label={t('setOutputFolder')}
                  value={config.storage.outputFolder}
                  onChange={(e) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      storage: { ...c.storage, outputFolder: e.target.value },
                    }))
                  }
                />
                <Input
                  label={t('setAutoNaming')}
                  value={config.storage.autoNamingTemplate}
                  onChange={(e) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      storage: { ...c.storage, autoNamingTemplate: e.target.value },
                    }))
                  }
                />
                <ToggleSwitch
                  checked={config.advanced.autoGameDetection}
                  onChange={(v) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      advanced: { ...c.advanced, autoGameDetection: v },
                    }))
                  }
                  label={t('setAutoGameDetect')}
                />
              </Card>

              {/* Remembered Games List */}
              <Card tone="default" padding="md" className="flex flex-col gap-3">
                <p className="text-xs font-semibold text-[#F5F3FF]">{t('setRememberedGames')}</p>
                <div className="flex gap-2">
                  <Input
                    value={newGameEntry}
                    onChange={(e) => setNewGameEntry(e.target.value)}
                    placeholder="e.g. game.exe"
                    className="flex-1"
                  />
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const trimmed = newGameEntry.trim();
                      if (!trimmed) return;
                      onUpdateConfig((c) => ({
                        ...c,
                        advanced: {
                          ...c.advanced,
                          rememberedGames: Array.from(
                            new Set([...c.advanced.rememberedGames, trimmed])
                          ),
                        },
                      }));
                      setNewGameEntry('');
                    }}
                  >
                    +
                  </Button>
                </div>
                {config.advanced.rememberedGames.length === 0 ? (
                  <p className="text-xs text-[#77748F]">No remembered games added yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {config.advanced.rememberedGames.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() =>
                          onUpdateConfig((c) => ({
                            ...c,
                            advanced: {
                              ...c.advanced,
                              rememberedGames: c.advanced.rememberedGames.filter((x) => x !== g),
                            },
                          }))
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#19182D] border border-[#2D274C] text-xs text-[#C4C1D9] hover:border-[#F43F5E]/60 cursor-pointer"
                      >
                        <LtrToken>{g}</LtrToken> ×
                      </button>
                    ))}
                  </div>
                )}
              </Card>

              {/* HUD Customization */}
              <Card tone="default" padding="md" className="flex flex-col gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Dropdown
                    label={t('setHudPosition')}
                    value={config.hud.position}
                    onChange={(v) =>
                      onUpdateConfig((c) => ({
                        ...c,
                        hud: { ...c.hud, position: v as AppConfig['hud']['position'] },
                      }))
                    }
                    options={[
                      { value: 'top-right', label: 'Top Right' },
                      { value: 'top-left', label: 'Top Left' },
                      { value: 'bottom-right', label: 'Bottom Right' },
                      { value: 'bottom-left', label: 'Bottom Left' },
                    ]}
                  />
                  <Dropdown
                    label={t('setHudSize')}
                    value={config.hud.size}
                    onChange={(v) =>
                      onUpdateConfig((c) => ({
                        ...c,
                        hud: { ...c.hud, size: v as AppConfig['hud']['size'] },
                      }))
                    }
                    options={[
                      { value: 'compact', label: 'Compact' },
                      { value: 'standard', label: 'Standard' },
                      { value: 'large', label: 'Large' },
                    ]}
                  />
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-[#A5A2BD] w-32">{t('setHudOpacity')}</span>
                  <input
                    type="range"
                    min={40}
                    max={100}
                    value={config.hud.opacity}
                    onChange={(e) =>
                      onUpdateConfig((c) => ({
                        ...c,
                        hud: { ...c.hud, opacity: Number(e.target.value) },
                      }))
                    }
                    className="flex-1 accent-[#7C3AED]"
                  />
                  <span className="w-10 text-end font-mono text-xs tabular-nums text-[#F5F3FF]">
                    {config.hud.opacity}%
                  </span>
                </div>
                <Input
                  label={t('setHudAutoHide')}
                  type="number"
                  value={config.hud.autoHideSeconds}
                  onChange={(e) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      hud: { ...c.hud, autoHideSeconds: Math.max(0, Number(e.target.value) || 0) },
                    }))
                  }
                />
                <ToggleSwitch
                  checked={config.hud.smoothAnimations}
                  onChange={(v) =>
                    onUpdateConfig((c) => ({ ...c, hud: { ...c.hud, smoothAnimations: v } }))
                  }
                  label={t('setHudAnimations')}
                />
              </Card>

              {/* Stage 6.4: Dedicated Screenshot Preferences */}
              <Card
                tone="default"
                padding="md"
                className="flex flex-col gap-4"
                data-testid="af-screenshot-settings-card"
              >
                <p className="text-xs font-semibold text-[#F5F3FF]">{t('screenshotSectionTitle')}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Dropdown
                    label={t('screenshotFormat')}
                    value={config.screenshot.format}
                    onChange={(v) =>
                      onUpdateConfig((c) => ({
                        ...c,
                        screenshot: { ...c.screenshot, format: v as ScreenshotFormatId },
                      }))
                    }
                    options={[
                      { value: 'png', label: 'PNG (Lossless)' },
                      { value: 'jpeg', label: 'JPEG (Compact)' },
                      { value: 'webp', label: 'WebP (Modern)' },
                    ]}
                  />
                  <div className="flex flex-col justify-center gap-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#A5A2BD]">{t('screenshotQuality')}</span>
                      <span className="font-mono tabular-nums text-[#F5F3FF]">
                        {config.screenshot.format === 'png'
                          ? 'Lossless'
                          : `${config.screenshot.quality}%`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={100}
                      disabled={config.screenshot.format === 'png'}
                      value={config.screenshot.quality}
                      onChange={(e) =>
                        onUpdateConfig((c) => ({
                          ...c,
                          screenshot: { ...c.screenshot, quality: Number(e.target.value) },
                        }))
                      }
                      aria-label={t('screenshotQuality')}
                      className="w-full accent-[#7C3AED] disabled:opacity-40"
                    />
                  </div>
                </div>
                <Input
                  label={t('screenshotFolder')}
                  value={config.screenshot.outputFolder}
                  onChange={(e) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      screenshot: { ...c.screenshot, outputFolder: e.target.value },
                    }))
                  }
                />
                <ToggleSwitch
                  checked={config.screenshot.autoCopyToClipboard}
                  onChange={(v) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      screenshot: { ...c.screenshot, autoCopyToClipboard: v },
                    }))
                  }
                  label={t('screenshotAutoCopy')}
                />
              </Card>
            </>
          )}

          {category === 'video' && (
            <RecordingSettingsModal
              embedded
              initialTab="video"
              video={config.video}
              audio={config.audio}
              audioLevels={audioLevels}
              shortcuts={config.shortcuts}
              advanced={config.advanced}
              onApplyVideo={(nextVideo) => onUpdateConfig((c) => ({ ...c, video: nextVideo }))}
              onChangeAudio={(nextAudio) => onUpdateConfig((c) => ({ ...c, audio: nextAudio }))}
              onChangeShortcuts={(next) => onUpdateConfig((c) => ({ ...c, shortcuts: next }))}
              onChangeAdvanced={(next) => onUpdateConfig((c) => ({ ...c, advanced: next }))}
              onNotify={onNotify}
            />
          )}

          {category === 'audio' && (
            <RecordingSettingsModal
              embedded
              initialTab="audio"
              video={config.video}
              audio={config.audio}
              audioLevels={audioLevels}
              shortcuts={config.shortcuts}
              advanced={config.advanced}
              onApplyVideo={(nextVideo) => onUpdateConfig((c) => ({ ...c, video: nextVideo }))}
              onChangeAudio={(nextAudio) => onUpdateConfig((c) => ({ ...c, audio: nextAudio }))}
              onChangeShortcuts={(next) => onUpdateConfig((c) => ({ ...c, shortcuts: next }))}
              onChangeAdvanced={(next) => onUpdateConfig((c) => ({ ...c, advanced: next }))}
              onNotify={onNotify}
            />
          )}

          {category === 'hotkeys' && (
            <ShortcutsPage
              embedded
              shortcuts={config.shortcuts}
              onChangeShortcuts={(next) => onUpdateConfig((c) => ({ ...c, shortcuts: next }))}
              onNotify={onNotify}
            />
          )}

          {category === 'performance' && (
            <>
              <h2 className="text-xl font-bold text-[#F5F3FF]">{t('setCatPerformance')}</h2>
              <Card tone="default" padding="md" className="flex flex-col gap-4">
                <ToggleSwitch
                  checked={config.general.enableHardwareAcceleration}
                  onChange={(v) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      general: { ...c.general, enableHardwareAcceleration: v },
                    }))
                  }
                  label={t('setHardwareAccel')}
                />
                <Dropdown
                  label={t('hardwareEncoder')}
                  value={config.performance.encoderPreference}
                  onChange={(v) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      performance: { ...c.performance, encoderPreference: v as HardwareEncoderId },
                    }))
                  }
                  options={[
                    { value: 'auto', label: 'Auto' },
                    { value: 'nvenc', label: 'NVIDIA NVENC' },
                    { value: 'qsv', label: 'Intel Quick Sync (QSV)' },
                    { value: 'amf', label: 'AMD AMF' },
                    { value: 'software', label: 'Software' },
                  ]}
                />
                <Dropdown
                  label={t('perfPollingInterval')}
                  value={String(config.performance.pollingIntervalMs)}
                  onChange={(v) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      performance: {
                        ...c.performance,
                        pollingIntervalMs: Number(v) as AppConfig['performance']['pollingIntervalMs'],
                      },
                    }))
                  }
                  options={[
                    { value: '500', label: '500ms' },
                    { value: '1000', label: '1000ms (Recommended)' },
                    { value: '2000', label: '2000ms (Low Overhead)' },
                  ]}
                />
                <ToggleSwitch
                  checked={config.performance.idleBackgroundThrottle}
                  onChange={(v) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      performance: { ...c.performance, idleBackgroundThrottle: v },
                    }))
                  }
                  label="Throttle UI telemetry polling when idle"
                />
                <ToggleSwitch
                  checked={config.performance.adaptiveWarningsEnabled}
                  onChange={(v) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      performance: { ...c.performance, adaptiveWarningsEnabled: v },
                    }))
                  }
                  label={t('perfAdaptiveTitle')}
                />
              </Card>
            </>
          )}

          {category === 'storage' && (
            <>
              <h2 className="text-xl font-bold text-[#F5F3FF]">{t('setCatStorage')}</h2>
              <Card tone="default" padding="md" className="flex flex-col gap-4">
                <div className="flex items-center justify-between rounded-xl bg-[#0D0C1D] border border-[#29243F] px-4 py-3">
                  <div>
                    <p className="text-xs text-[#A5A2BD]">{t('storage')}</p>
                    <p className="text-lg font-bold font-mono tabular-nums text-[#F5F3FF] mt-0.5">
                      <LtrToken>
                        {storageDisplay.valueText}
                        {storageDisplay.unitLabel ? ` ${storageDisplay.unitLabel}` : ''}
                      </LtrToken>
                    </p>
                  </div>
                  <StatusBadge
                    label={
                      storageDisplay.available ? t('nativeEngine') : t('webPreview')
                    }
                    tone="purple"
                  />
                </div>
                <Input
                  label={t('setOutputFolder')}
                  value={config.storage.outputFolder}
                  onChange={(e) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      storage: { ...c.storage, outputFolder: e.target.value },
                    }))
                  }
                />
                <Input
                  label={t('setReplayFolder')}
                  value={config.storage.replayBufferFolder}
                  onChange={(e) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      storage: { ...c.storage, replayBufferFolder: e.target.value },
                    }))
                  }
                />
                <Input
                  label={t('setLowDiskWarn')}
                  type="number"
                  value={config.storage.lowDiskWarningGb}
                  onChange={(e) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      storage: { ...c.storage, lowDiskWarningGb: Number(e.target.value) || 5 },
                    }))
                  }
                />
                <div className="flex justify-end pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() =>
                      onNotify(t('setClearCache'), 'Temporary preview buffers cleared.', 'success')
                    }
                  >
                    {t('setClearCache')}
                  </Button>
                </div>
              </Card>
            </>
          )}

          {category === 'advanced' && (
            <>
              <h2 className="text-xl font-bold text-[#F5F3FF]">{t('setCatAdvanced')}</h2>
              <RecordingSettingsModal
                embedded
                initialTab="advanced"
                video={config.video}
                audio={config.audio}
                shortcuts={config.shortcuts}
                advanced={config.advanced}
                onApplyVideo={(nextVideo) => onUpdateConfig((c) => ({ ...c, video: nextVideo }))}
                onChangeAudio={(nextAudio) => onUpdateConfig((c) => ({ ...c, audio: nextAudio }))}
                onChangeShortcuts={(next) => onUpdateConfig((c) => ({ ...c, shortcuts: next }))}
                onChangeAdvanced={(next) => onUpdateConfig((c) => ({ ...c, advanced: next }))}
                onNotify={onNotify}
              />
              <Card tone="default" padding="md" className="flex flex-wrap items-center justify-between gap-3">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Layers className="w-3.5 h-3.5" />}
                  onClick={onOpenWizard}
                >
                  {t('setRunWizard')}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                  onClick={handleResetAll}
                >
                  {t('setResetConfig')}
                </Button>
              </Card>
            </>
          )}

          {category === 'language' && (
            <>
              <div>
                <h2 className="text-xl font-bold text-[#F5F3FF]">{t('setLangTitle')}</h2>
                <p className="text-xs text-[#A5A2BD] mt-1">{t('setLangDesc')}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(
                  [
                    {
                      code: 'en' as LanguageCode,
                      name: 'English',
                      native: 'English (LTR · Inter)',
                    },
                    {
                      code: 'fa' as LanguageCode,
                      name: 'فارسی',
                      native: 'Persian (RTL · Vazirmatn)',
                    },
                  ] as const
                ).map((item) => {
                  const selected = config.language === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setLanguage(item.code)}
                      className={[
                        'rounded-2xl p-5 text-start flex items-center justify-between gap-3 transition-all cursor-pointer',
                        selected
                          ? 'bg-gradient-to-br from-[#291D55] to-[#161330] border-2 border-[#9333FF] shadow-[0_0_24px_-6px_rgba(147,51,255,0.7)]'
                          : 'bg-[#121225] border border-[#29243F] hover:border-[#6B4AC7]',
                      ].join(' ')}
                    >
                      <div>
                        <p className="text-lg font-bold text-[#F5F3FF]">{item.name}</p>
                        <p className="text-xs text-[#A5A2BD] mt-1">{item.native}</p>
                      </div>
                      <Globe
                        className={`w-6 h-6 ${selected ? 'text-[#C084FC]' : 'text-[#77748F]'}`}
                        strokeWidth={1.75}
                      />
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
};
