/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FirstRunWizard } from './components/FirstRunWizard';
import { FloatingHud, type HudEphemeralEvent } from './components/FloatingHud';
import { HomeView } from './components/HomeView';
import { InstantReplayBar } from './components/InstantReplayBar';
import { Sidebar } from './components/Sidebar';
import { SplashScreen } from './components/SplashScreen';
import { TopBar, type ZipDownloadSummary } from './components/TopBar';
import { Button, Dialog } from './components/ui';
import { ToastStack } from './components/ui/ToastStack';
import { I18nProvider, useI18n } from './i18n';
import { CapturePage } from './pages/CapturePage';
import { CompressorPage } from './pages/CompressorPage';
import { LibraryPage } from './pages/LibraryPage';
import { PerformancePage } from './pages/PerformancePage';
import { RecordingSettingsModal } from './pages/RecordingSettingsModal';
import { SettingsPage } from './pages/SettingsPage';
import { ShortcutsPage } from './pages/ShortcutsPage';
import { configStore } from './services/configStore';
import { normalizeRuntimeError } from './services/errorHandler';
import { nativeBridge } from './services/nativeBridge';
import {
  buildProjectSourceZip,
  loadProjectSourceFiles,
  triggerBrowserDownload,
} from './services/projectExporter';
import type {
  AppConfig,
  AudioLevelsPayload,
  HudExclusionStatus,
  ImportedVideoMeta,
  MediaItem,
  NavTabId,
  ReplayHistoryEntry,
  ReplayStatusSnapshot,
  ShortcutActionId,
  ToastItem,
  ToastVariant,
  UnfinishedRecordingManifest,
} from './types/app';
import {
  buildScreenshotFilename,
  computeElapsedRecordingSeconds,
  createInitialGameSession,
  createInitialRecordingState,
  createInitialStorageReadout,
  createInitialTelemetryHistory,
  deriveCaptureProfileFromVideo,
  formatBytes,
  formatElapsedSeconds,
  normalizeShortcutString,
  togglePauseRecordingState,
  toggleRecordingState,
} from './utils/appLogic';

function shouldAutostartFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

function isHudWindowMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('window') === 'hud';
  } catch {
    return false;
  }
}

function eventToNormalizedShortcut(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey) parts.push('ctrl');
  if (e.altKey) parts.push('alt');
  if (e.shiftKey) parts.push('shift');
  const k = e.key === ' ' ? 'space' : e.key.toLowerCase();
  parts.push(k);
  return parts.join('+');
}

function AppShell({
  config,
  setConfig,
}: {
  config: AppConfig;
  setConfig: React.Dispatch<React.SetStateAction<AppConfig>>;
}) {
  const { t, isRtl } = useI18n();
  const autostart = useMemo(() => shouldAutostartFromUrl(), []);
  const standaloneHud = useMemo(() => isHudWindowMode(), []);

  const [splashVisible, setSplashVisible] = useState(!autostart && !standaloneHud);
  const [splashFading, setSplashFading] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(
    !autostart && !standaloneHud && !config.wizardCompleted
  );

  const [activeTab, setActiveTab] = useState<NavTabId>('home');
  const [isMaximized, setIsMaximized] = useState(false);
  const [closeDialogOpen, setCloseDialogOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Triggered Overlays & Sub-Views (Hidden by Default)
  const [recordingSettingsOpen, setRecordingSettingsOpen] = useState(false);
  const [replayBarOpen, setReplayBarOpen] = useState(false);
  const [floatingHudOpen, setFloatingHudOpen] = useState(standaloneHud);
  const [isPackagingZip, setIsPackagingZip] = useState(false);
  const [lastZipSummary, setLastZipSummary] = useState<ZipDownloadSummary | null>(null);

  // Stage 5–6 Live Runtime States (Zero fake data!)
  const [audioLevels, setAudioLevels] = useState<AudioLevelsPayload | null>(null);
  const [hudExclusionStatus, setHudExclusionStatus] = useState<HudExclusionStatus | null>(null);
  const [hudEphemeralEvent, setHudEphemeralEvent] = useState<HudEphemeralEvent>(null);
  const [unfinishedRecordings, setUnfinishedRecordings] = useState<UnfinishedRecordingManifest[]>(
    []
  );
  const [recoveringSessionId, setRecoveringSessionId] = useState<string | null>(null);
  const [replayStatus, setReplayStatus] = useState<ReplayStatusSnapshot | null>(null);
  const [replayHistory, setReplayHistory] = useState<ReplayHistoryEntry[]>([]);

  // Media Library & Compressor Handoff (Zero fake entries!)
  const [libraryItems, setLibraryItems] = useState<MediaItem[]>([]);
  const [compressorSeedVideo, setCompressorSeedVideo] = useState<ImportedVideoMeta | null>(null);

  const environment = useMemo(() => nativeBridge.getEnvironment(), []);

  // Clean initial runtime state — zero hardcoded fake games, disk sizes, or telemetry
  const [gameSession, setGameSession] = useState(() => createInitialGameSession());
  const [storage, setStorage] = useState(() => createInitialStorageReadout());
  const [telemetry, setTelemetry] = useState(() => createInitialTelemetryHistory());
  const [recording, setRecording] = useState(() => ({
    ...createInitialRecordingState(),
    replayWindowSeconds: config.replay.durationSeconds,
  }));

  const captureProfile = useMemo(
    () => deriveCaptureProfileFromVideo(config.video),
    [config.video]
  );

  const toastCounterRef = useRef(0);
  const hudEventTimerRef = useRef<number | null>(null);

  const triggerHudEphemeralEvent = useCallback((event: Exclude<HudEphemeralEvent, null>) => {
    setHudEphemeralEvent(event);
    if (hudEventTimerRef.current !== null) {
      window.clearTimeout(hudEventTimerRef.current);
    }
    hudEventTimerRef.current = window.setTimeout(() => {
      setHudEphemeralEvent(null);
      hudEventTimerRef.current = null;
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (hudEventTimerRef.current !== null) {
        window.clearTimeout(hudEventTimerRef.current);
      }
    };
  }, []);

  const pushToast = useCallback(
    (title: string, description?: string, variant: ToastVariant = 'info') => {
      if (!config.general.showNotifications && variant === 'info') return;
      toastCounterRef.current += 1;
      const id = `af-toast-${toastCounterRef.current}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3600);
    },
    [config.general.showNotifications]
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Fast branded splash lifecycle (~600ms total fade out)
  useEffect(() => {
    if (autostart) return;
    const fadeTimer = window.setTimeout(() => setSplashFading(true), 380);
    const hideTimer = window.setTimeout(() => setSplashVisible(false), 680);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [autostart]);

  // Live deterministic elapsed timer while recording is active
  useEffect(() => {
    if (recording.phase !== 'recording') return;
    const interval = window.setInterval(() => {
      setRecording((prev) => ({
        ...prev,
        elapsedSeconds: computeElapsedRecordingSeconds(prev, Date.now()),
      }));
    }, 250);
    return () => window.clearInterval(interval);
  }, [recording.phase]);

  // Native Windows backend subscriptions (no-ops cleanly in Web Preview)
  useEffect(() => {
    let unsubTelemetry: (() => void) | null = null;
    let unsubGames: (() => void) | null = null;
    let unsubAudioLevels: (() => void) | null = null;

    void (async () => {
      const [storageReadout, exclusion, pendingRecovery, initialReplayStatus] = await Promise.all([
        nativeBridge.getStorageReadout(config.storage.outputFolder),
        nativeBridge.getHudExclusionStatus(),
        nativeBridge.checkUnfinishedRecordings(),
        nativeBridge.getReplayStatus(),
      ]);
      setStorage(storageReadout);
      setHudExclusionStatus(exclusion);
      if (pendingRecovery.length > 0) {
        setUnfinishedRecordings(pendingRecovery);
      }
      if (initialReplayStatus) {
        setReplayStatus(initialReplayStatus);
      }

      if (nativeBridge.isNative()) {
        const nativeMedia = await nativeBridge.listLibraryMedia(config.storage.outputFolder);
        if (nativeMedia.length > 0) {
          setLibraryItems(configStore.applySavedFavorites(nativeMedia));
        }
      }

      unsubTelemetry = await nativeBridge.subscribeTelemetry((sample) => {
        setTelemetry((prev) => ({
          latest: sample,
          cpuSeries:
            sample.cpuPercent !== null
              ? [...prev.cpuSeries.slice(-29), sample.cpuPercent]
              : prev.cpuSeries,
          gpuSeries:
            sample.gpuPercent !== null
              ? [...prev.gpuSeries.slice(-29), sample.gpuPercent]
              : prev.gpuSeries,
        }));
      });

      unsubGames = await nativeBridge.subscribeGameEvents({
        onDetected: (game) => setGameSession(game),
        onClosed: () => setGameSession(createInitialGameSession()),
      });

      unsubAudioLevels = await nativeBridge.subscribeAudioLevels((levels) => {
        setAudioLevels(levels);
      });
    })();

    return () => {
      unsubTelemetry?.();
      unsubGames?.();
      unsubAudioLevels?.();
    };
  }, [config.storage.outputFolder]);

  // Sync polling interval, shortcuts, replay buffer config, and native HUD window settings/visibility
  useEffect(() => {
    void nativeBridge.setTelemetryPolling(config.performance.pollingIntervalMs);
  }, [config.performance.pollingIntervalMs]);

  useEffect(() => {
    void nativeBridge.syncGlobalShortcuts(config.shortcuts);
  }, [config.shortcuts]);

  useEffect(() => {
    void nativeBridge.syncHudSettings(config.hud);
  }, [config.hud]);

  useEffect(() => {
    void nativeBridge.configureReplayBuffer(config.replay, config.storage.replayBufferFolder);
  }, [config.replay, config.storage.replayBufferFolder]);

  useEffect(() => {
    if (!standaloneHud) {
      void nativeBridge.setHudVisibility(floatingHudOpen);
    }
  }, [floatingHudOpen, standaloneHud]);

  const handleToggleRecording = useCallback(() => {
    if (recording.phase === 'idle') {
      void (async () => {
        const response = await nativeBridge.startRecording({
          mode: config.captureMode,
          strictIsolationLock: config.advanced.strictIsolationLock,
          gameCaptureMethod: config.advanced.gameCaptureMethod,
          targetHwnd: gameSession.hwnd ?? null,
          region: config.captureMode === 'region' ? config.region : null,
          captureCursor: config.advanced.captureCursor,
          video: config.video,
          audio: config.audio,
          outputFolder: config.storage.outputFolder,
          crashRecoveryEnabled: config.advanced.crashRecoveryEnabled,
        });

        if (!response.started) {
          const localized = normalizeRuntimeError(
            response.errorCode ?? 'RECORDING_INIT_FAILED',
            config.language
          );
          triggerHudEphemeralEvent('recording-error');
          pushToast(localized.title, `${localized.message} ${localized.recoveryHint}`, 'error');
          return;
        }

        const now = Date.now();
        setRecording((prev) => toggleRecordingState(prev, now));
        if (config.general.showFloatingInterface && config.hud.visibleWhileRecording) {
          setFloatingHudOpen(true);
        }
        pushToast(
          'Recording session active',
          environment === 'web-preview'
            ? 'Session timer started in Web Preview. Hardware capture hooks activate on Windows.'
            : 'Capturing video stream with active profile.',
          'info'
        );
      })();
      return;
    }

    const now = Date.now();
    const durationText = formatElapsedSeconds(computeElapsedRecordingSeconds(recording, now));
    setRecording((prev) => toggleRecordingState(prev, now));
    void nativeBridge.stopRecording();
    pushToast('Recording stopped', `Captured duration: ${durationText}.`, 'success');
  }, [
    config.advanced.captureCursor,
    config.advanced.crashRecoveryEnabled,
    config.advanced.gameCaptureMethod,
    config.advanced.strictIsolationLock,
    config.audio,
    config.captureMode,
    config.general.showFloatingInterface,
    config.hud.visibleWhileRecording,
    config.language,
    config.region,
    config.storage.outputFolder,
    config.video,
    environment,
    gameSession.hwnd,
    pushToast,
    recording,
    triggerHudEphemeralEvent,
  ]);

  const handleTogglePause = useCallback(() => {
    setRecording((prev) => {
      const next = togglePauseRecordingState(prev, Date.now());
      if (next.phase === 'paused') {
        void nativeBridge.pauseRecording();
      } else if (next.phase === 'recording') {
        void nativeBridge.resumeRecording();
      }
      return next;
    });
  }, []);

  const handleOpenReplayBar = useCallback(() => {
    setReplayBarOpen(true);
  }, []);

  const handleSaveReplay = useCallback(
    (seconds: number) => {
      setRecording((prev) => ({ ...prev, replayWindowSeconds: seconds }));
      setConfig((prev) => ({ ...prev, replay: { ...prev.replay, durationSeconds: seconds } }));
      triggerHudEphemeralEvent('replay-saved');

      void nativeBridge.saveInstantReplay(seconds).then((res) => {
        const now = new Date();
        const fallbackName = `AFTER_FREAM_REPLAY_${now.toISOString().slice(0, 19).replace(/[T:]/g, '-')}_${seconds}s.mp4`;
        const fileName = res.savedPath
          ? res.savedPath.split(/[\\/]/).pop() ?? fallbackName
          : fallbackName;
        const filePath =
          res.savedPath ?? `${config.storage.replayBufferFolder}/${fileName}`;
        setReplayHistory((prev) => [
          {
            id: `replay-${Date.now()}`,
            fileName,
            filePath,
            durationSeconds: seconds,
            savedAtMs: Date.now(),
            sizeBytes: res.sizeBytes ?? null,
          },
          ...prev.slice(0, 9),
        ]);
      });

      pushToast(
        t('hudStateReplay'),
        environment === 'web-preview'
          ? `Requested last ${seconds}s replay buffer (active in Windows desktop build).`
          : `Saved last ${seconds} seconds to Library.`,
        'success'
      );
      setReplayBarOpen(false);
    },
    [
      config.storage.replayBufferFolder,
      environment,
      pushToast,
      setConfig,
      t,
      triggerHudEphemeralEvent,
    ]
  );

  const handleTriggerScreenshot = useCallback(() => {
    const sourceLabel = gameSession.title ?? config.captureMode;
    const predictedName = buildScreenshotFilename(sourceLabel, config.screenshot.format);
    triggerHudEphemeralEvent('screenshot-captured');

    void nativeBridge.takeScreenshot({
      mode: config.captureMode,
      sourceLabel,
      targetHwnd: gameSession.hwnd ?? null,
      region: config.captureMode === 'region' ? config.region : null,
      settings: config.screenshot,
    });

    pushToast(
      t('hudStateScreenshot'),
      environment === 'web-preview'
        ? `Target: ${predictedName} (direct frame capture activates on Windows).`
        : `Saved ${predictedName}${config.screenshot.autoCopyToClipboard ? ' & copied to clipboard' : ''}.`,
      'success'
    );
  }, [
    config.captureMode,
    config.region,
    config.screenshot,
    environment,
    gameSession.hwnd,
    gameSession.title,
    pushToast,
    t,
    triggerHudEphemeralEvent,
  ]);

  const dispatchShortcutAction = useCallback(
    (actionId: ShortcutActionId) => {
      switch (actionId) {
        case 'toggle-recording':
          handleToggleRecording();
          break;
        case 'screenshot':
          handleTriggerScreenshot();
          break;
        case 'save-replay':
          setReplayBarOpen((prev) => !prev);
          break;
        case 'toggle-hud':
          setFloatingHudOpen((prev) => !prev);
          break;
        case 'pause-recording':
          handleTogglePause();
          break;
      }
    },
    [handleTogglePause, handleToggleRecording, handleTriggerScreenshot]
  );

  // Native global shortcut event subscription (tauri-plugin-global-shortcut)
  useEffect(() => {
    let unsub: (() => void) | null = null;
    void nativeBridge.subscribeHotkeyEvents(dispatchShortcutAction).then((fn) => {
      unsub = fn;
    });
    return () => unsub?.();
  }, [dispatchShortcutAction]);

  // Global Keyboard Shortcuts in Browser / Active Window (F9, F10, F11, F8, Ctrl + F9)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const pressed = eventToNormalizedShortcut(e);
      const matched = config.shortcuts.find(
        (b) => b.enabled && normalizeShortcutString(b.keys) === pressed
      );
      if (!matched) return;
      e.preventDefault();
      dispatchShortcutAction(matched.id);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [config.shortcuts, dispatchShortcutAction]);

  // Real Local File Import for Library
  const handleImportLibraryFiles = useCallback(
    (files: FileList) => {
      const created: MediaItem[] = [];
      Array.from(files).forEach((file, idx) => {
        const isImage = file.type.startsWith('image/');
        const ext = file.name.split('.').pop()?.toUpperCase() ?? (isImage ? 'PNG' : 'MP4');
        const objectUrl = URL.createObjectURL(file);
        const item: MediaItem = {
          id: `media-${Date.now()}-${idx}`,
          name: file.name,
          category: isImage ? 'screenshots' : 'recordings',
          kind: isImage ? 'image' : 'video',
          format: ext,
          sizeBytes: file.size,
          durationSeconds: null,
          createdAtMs: file.lastModified || Date.now(),
          favorite: false,
          filePath: `${config.storage.outputFolder}/${file.name}`,
          objectUrl,
        };
        created.push(item);

        if (!isImage) {
          const v = document.createElement('video');
          v.preload = 'metadata';
          v.src = objectUrl;
          v.onloadedmetadata = () => {
            if (!Number.isFinite(v.duration)) return;
            setLibraryItems((prev) =>
              prev.map((m) =>
                m.id === item.id
                  ? { ...m, durationSeconds: v.duration, width: v.videoWidth, height: v.videoHeight }
                  : m
              )
            );
          };
        }
      });

      setLibraryItems((prev) => [...created, ...prev]);
      pushToast(
        t('libImportLocal'),
        `Added ${created.length} file(s) to Library.`,
        'success'
      );
    },
    [config.storage.outputFolder, pushToast, t]
  );

  const handleSendMediaToCompressor = useCallback((item: MediaItem) => {
    setCompressorSeedVideo({
      name: item.name,
      filePath: item.filePath,
      sizeBytes: item.sizeBytes,
      durationSeconds: item.durationSeconds,
      width: item.width ?? null,
      height: item.height ?? null,
      fps: null,
      codec: item.format,
      bitrateKbps:
        item.durationSeconds && item.durationSeconds > 0
          ? Math.round((item.sizeBytes * 8) / (item.durationSeconds * 1000))
          : null,
      audioStreams: 1,
      objectUrl: item.objectUrl ?? null,
    });
    setActiveTab('compressor');
  }, []);

  const handleMinimize = useCallback(() => {
    void nativeBridge.minimizeWindow().then((handled) => {
      if (!handled) {
        pushToast(
          t('minimizeWindow'),
          'Window minimize is handled by the desktop shell on Windows.',
          'info'
        );
      }
    });
  }, [pushToast, t]);

  const handleToggleMaximize = useCallback(() => {
    setIsMaximized((prev) => !prev);
    void nativeBridge.toggleMaximizeWindow();
  }, []);

  const handleConfirmClose = useCallback(() => {
    setCloseDialogOpen(false);
    if (recording.phase !== 'idle') {
      setRecording((prev) => toggleRecordingState(prev, Date.now()));
      void nativeBridge.stopRecording();
    }
    void nativeBridge.closeWindow(config.general.closeBehavior).then((handled) => {
      if (!handled) {
        pushToast(
          'AFTER FREAM stays open in Web Preview',
          'Close command terminates the desktop window in the Windows build.',
          'info'
        );
      }
    });
  }, [config.general.closeBehavior, pushToast, recording.phase]);

  const finishWizard = useCallback(() => {
    setWizardOpen(false);
    setConfig((prev) => ({ ...prev, wizardCompleted: true }));
  }, [setConfig]);

  const handleRecoverSession = useCallback(
    async (sessionId: string) => {
      setRecoveringSessionId(sessionId);
      try {
        const res = await nativeBridge.recoverUnfinishedRecording(sessionId);
        setUnfinishedRecordings((prev) => prev.filter((item) => item.sessionId !== sessionId));
        pushToast(
          t('recoveryTitle'),
          res.ok && res.recoveredPath ? `Recovered: ${res.recoveredPath}` : res.message,
          res.ok ? 'success' : 'warning'
        );
      } finally {
        setRecoveringSessionId(null);
      }
    },
    [pushToast, t]
  );

  const handleDismissRecovery = useCallback(async (sessionId: string) => {
    await nativeBridge.dismissUnfinishedRecording(sessionId);
    setUnfinishedRecordings((prev) => prev.filter((item) => item.sessionId !== sessionId));
  }, []);

  const handleDownloadProjectZip = useCallback(async () => {
    if (isPackagingZip || environment === 'windows-native') return;
    setIsPackagingZip(true);
    try {
      const files = await loadProjectSourceFiles();
      const archive = await buildProjectSourceZip(files);
      triggerBrowserDownload(archive.blob, archive.fileName);
      setLastZipSummary({
        fileCount: archive.fileCount,
        sizeBytes: archive.sizeBytes,
      });
      pushToast(
        `${archive.fileName} Ready`,
        `Packaged ${archive.fileCount} clean project files (${formatBytes(archive.sizeBytes)}) in browser memory.`,
        'success'
      );
    } catch (err) {
      pushToast(
        'Project ZIP Export Failed',
        err instanceof Error ? err.message : 'Unable to assemble project archive.',
        'error'
      );
    } finally {
      setIsPackagingZip(false);
    }
  }, [environment, isPackagingZip, pushToast]);

  // Stage 6.1: Standalone Transparent Dynamic Island HUD Window (`index.html?window=hud`)
  if (standaloneHud) {
    return (
      <div className="h-screen w-screen overflow-hidden bg-transparent flex items-start justify-start">
        <FloatingHud
          open
          standaloneWindow
          recording={recording}
          audio={config.audio}
          audioLevels={audioLevels}
          hudSettings={config.hud}
          exclusionStatus={hudExclusionStatus}
          ephemeralEvent={hudEphemeralEvent}
          onTogglePause={handleTogglePause}
          onToggleRecording={handleToggleRecording}
          onTriggerScreenshot={handleTriggerScreenshot}
          onTriggerReplay={() => handleSaveReplay(config.replay.durationSeconds)}
          onToggleMic={(enabled) =>
            setConfig((c) => ({ ...c, audio: { ...c.audio, micEnabled: enabled } }))
          }
          onToggleSystemAudio={(enabled) =>
            setConfig((c) => ({ ...c, audio: { ...c.audio, systemAudioEnabled: enabled } }))
          }
          onOpenSettings={() => {
            void nativeBridge.setHudVisibility(false);
          }}
          onClose={() => {
            void nativeBridge.setHudVisibility(false);
          }}
        />
      </div>
    );
  }

  const replayHotkeyLabel =
    config.shortcuts.find((s) => s.id === 'save-replay')?.keys ?? 'F11';
  const activeRecoveryItem = unfinishedRecordings[0] ?? null;

  return (
    <div
      className={[
        'h-screen w-screen overflow-hidden af-cosmic-backdrop flex items-center justify-center',
        isMaximized ? 'p-0' : 'p-3 sm:p-5 lg:p-7',
      ].join(' ')}
    >
      <SplashScreen visible={splashVisible} fadingOut={splashFading} />

      {/* Single-Window Dark Cosmic Glass Desktop Shell */}
      <div
        data-testid="af-window-shell"
        data-window-mode={isMaximized ? 'maximized' : 'framed'}
        className={[
          'relative flex flex-col overflow-hidden af-window-shell backdrop-blur-md transition-all duration-200 ease-out',
          isMaximized
            ? 'w-full h-full rounded-none border-0'
            : 'w-full h-full max-w-[1280px] max-h-[780px] rounded-[20px]',
        ].join(' ')}
      >
        {/* Seamless Home Atmospheric Hero Visual flowing cleanly behind transparent 56px TopBar */}
        {activeTab === 'home' && (
          <div
            aria-hidden="true"
            className={[
              'pointer-events-none absolute top-0 h-[72%] z-0 select-none overflow-hidden',
              isRtl ? 'left-0 right-[210px]' : 'right-0 left-[210px]',
            ].join(' ')}
          >
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/hero_tactical_visor_1797511533604.jpg"
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className={`w-full h-full object-cover object-[82%_14%] af-hero-mask opacity-95 ${
                  isRtl ? '-scale-x-100' : ''
                }`}
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-bl from-[#7C3AED]/30 via-[#536DFF]/15 to-transparent af-hero-mask" />
            )}
            <div
              className="absolute inset-0"
              style={{
                background: isRtl
                  ? 'linear-gradient(270deg, #080812 0%, rgba(8,8,18,0.86) 24%, rgba(8,8,18,0.22) 54%, rgba(8,8,18,0.06) 100%), linear-gradient(180deg, rgba(8,8,18,0.28) 0%, rgba(8,8,18,0.02) 26%, rgba(8,8,18,0.72) 84%, #080812 100%)'
                  : 'linear-gradient(90deg, #080812 0%, rgba(8,8,18,0.86) 24%, rgba(8,8,18,0.22) 54%, rgba(8,8,18,0.06) 100%), linear-gradient(180deg, rgba(8,8,18,0.28) 0%, rgba(8,8,18,0.02) 26%, rgba(8,8,18,0.72) 84%, #080812 100%)',
              }}
            />
          </div>
        )}

        {/* Seamless 56px Top Bar */}
        <TopBar
          environment={environment}
          isMaximized={isMaximized}
          isPackagingZip={isPackagingZip}
          lastZipSummary={lastZipSummary}
          onDownloadProjectZip={handleDownloadProjectZip}
          onOpenSettings={() => setActiveTab('settings')}
          onMinimize={handleMinimize}
          onToggleMaximize={handleToggleMaximize}
          onRequestClose={() => setCloseDialogOpen(true)}
        />

        {/* Workspace Body: 210px Left Sidebar (mirrored in RTL) + Dedicated Active View */}
        <div className="relative z-10 flex flex-1 min-h-0 overflow-hidden">
          <Sidebar activeTab={activeTab} onSelectTab={setActiveTab} />

          <main className="flex-1 min-w-0 h-full overflow-hidden flex flex-col">
            {activeTab === 'home' && (
              <HomeView
                gameSession={gameSession}
                captureProfile={captureProfile}
                recording={recording}
                storage={storage}
                telemetry={telemetry}
                onToggleRecording={handleToggleRecording}
                onTriggerReplay={handleOpenReplayBar}
                onTriggerScreenshot={handleTriggerScreenshot}
                onOpenRecordingSettings={() => setRecordingSettingsOpen(true)}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'capture' && (
              <CapturePage
                environment={environment}
                selectedMode={config.captureMode}
                strictIsolationLock={config.advanced.strictIsolationLock}
                captureCursor={config.advanced.captureCursor}
                gameCaptureMethod={config.advanced.gameCaptureMethod}
                region={config.region}
                activeGameSession={gameSession}
                onSelectMode={(mode) => setConfig((c) => ({ ...c, captureMode: mode }))}
                onToggleStrictIsolation={(val) =>
                  setConfig((c) => ({
                    ...c,
                    advanced: { ...c.advanced, strictIsolationLock: val },
                  }))
                }
                onToggleCaptureCursor={(val) =>
                  setConfig((c) => ({
                    ...c,
                    advanced: { ...c.advanced, captureCursor: val },
                  }))
                }
                onChangeGameMethod={(method) =>
                  setConfig((c) => ({
                    ...c,
                    advanced: { ...c.advanced, gameCaptureMethod: method },
                  }))
                }
                onChangeRegion={(rect) => setConfig((c) => ({ ...c, region: rect }))}
                onOpenRecordingSettings={() => setRecordingSettingsOpen(true)}
                onNotify={pushToast}
              />
            )}

            {activeTab === 'library' && (
              <LibraryPage
                environment={environment}
                items={libraryItems}
                outputFolder={config.storage.outputFolder}
                onImportFiles={handleImportLibraryFiles}
                onToggleFavorite={(id) =>
                  setLibraryItems((prev) =>
                    prev.map((m) => (m.id === id ? { ...m, favorite: !m.favorite } : m))
                  )
                }
                onRenameItem={(id, nextName) =>
                  setLibraryItems((prev) =>
                    prev.map((m) => (m.id === id ? { ...m, name: nextName } : m))
                  )
                }
                onDeleteItem={(id) => {
                  setLibraryItems((prev) => prev.filter((m) => m.id !== id));
                  pushToast(t('delete'), 'Removed item from Library.', 'info');
                }}
                onSendToCompressor={handleSendMediaToCompressor}
                onStartRecording={() => {
                  setActiveTab('home');
                  handleToggleRecording();
                }}
                onNotify={pushToast}
              />
            )}

            {activeTab === 'compressor' && (
              <CompressorPage
                initialVideo={compressorSeedVideo}
                defaultOutputFolder={config.storage.outputFolder}
                onBack={() => setActiveTab('home')}
                onNotify={pushToast}
              />
            )}

            {activeTab === 'performance' && (
              <PerformancePage
                environment={environment}
                telemetry={telemetry}
                recording={recording}
                storage={storage}
                settings={config.performance}
                onChangePolling={(ms) =>
                  setConfig((c) => ({
                    ...c,
                    performance: { ...c.performance, pollingIntervalMs: ms },
                  }))
                }
                onOpenRecordingSettings={() => setRecordingSettingsOpen(true)}
              />
            )}

            {activeTab === 'shortcuts' && (
              <ShortcutsPage
                shortcuts={config.shortcuts}
                onChangeShortcuts={(next) => setConfig((c) => ({ ...c, shortcuts: next }))}
                onNotify={pushToast}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsPage
                config={config}
                storage={storage}
                audioLevels={audioLevels}
                hudVisible={floatingHudOpen}
                onUpdateConfig={setConfig}
                onToggleHudPreview={() => setFloatingHudOpen((prev) => !prev)}
                onOpenWizard={() => setWizardOpen(true)}
                onNotify={pushToast}
              />
            )}
          </main>
        </div>
      </div>

      {/* Recording Settings Sub-View Modal */}
      <RecordingSettingsModal
        open={recordingSettingsOpen}
        video={config.video}
        audio={config.audio}
        audioLevels={audioLevels}
        shortcuts={config.shortcuts}
        advanced={config.advanced}
        onApplyVideo={(nextVideo) => setConfig((c) => ({ ...c, video: nextVideo }))}
        onChangeAudio={(nextAudio) => setConfig((c) => ({ ...c, audio: nextAudio }))}
        onChangeShortcuts={(next) => setConfig((c) => ({ ...c, shortcuts: next }))}
        onChangeAdvanced={(next) => setConfig((c) => ({ ...c, advanced: next }))}
        onClose={() => setRecordingSettingsOpen(false)}
        onNotify={pushToast}
      />

      {/* Triggered Overlay 1: Instant Replay Bar (Hidden by Default) */}
      <InstantReplayBar
        open={replayBarOpen}
        windowSeconds={recording.replayWindowSeconds}
        replaySettings={config.replay}
        replayStatus={replayStatus}
        replayHistory={replayHistory}
        videoBitrateKbps={config.video.bitrateKbps}
        hotkeyLabel={replayHotkeyLabel}
        onChangeWindowSeconds={(sec) => {
          setRecording((prev) => ({ ...prev, replayWindowSeconds: sec }));
          setConfig((c) => ({ ...c, replay: { ...c.replay, durationSeconds: sec } }));
        }}
        onChangeReplaySettings={(nextReplay) =>
          setConfig((c) => ({ ...c, replay: nextReplay }))
        }
        onSaveReplay={handleSaveReplay}
        onClose={() => setReplayBarOpen(false)}
      />

      {/* Triggered Overlay 2: Floating Recording HUD (Hidden by Default) */}
      <FloatingHud
        open={floatingHudOpen}
        recording={recording}
        audio={config.audio}
        audioLevels={audioLevels}
        hudSettings={config.hud}
        exclusionStatus={hudExclusionStatus}
        ephemeralEvent={hudEphemeralEvent}
        onTogglePause={handleTogglePause}
        onToggleRecording={handleToggleRecording}
        onTriggerScreenshot={handleTriggerScreenshot}
        onTriggerReplay={handleOpenReplayBar}
        onToggleMic={(enabled) =>
          setConfig((c) => ({ ...c, audio: { ...c.audio, micEnabled: enabled } }))
        }
        onToggleSystemAudio={(enabled) =>
          setConfig((c) => ({ ...c, audio: { ...c.audio, systemAudioEnabled: enabled } }))
        }
        onOpenSettings={() => {
          setFloatingHudOpen(false);
          setRecordingSettingsOpen(true);
        }}
        onClose={() => setFloatingHudOpen(false)}
      />

      {/* First-Run 6-Step Setup Wizard */}
      <FirstRunWizard
        open={wizardOpen && !splashVisible}
        environment={environment}
        config={config}
        onUpdateConfig={setConfig}
        onComplete={finishWizard}
        onSkip={finishWizard}
      />

      {/* Stage 5.2: Startup Crash Recovery Dialog */}
      <Dialog
        open={Boolean(activeRecoveryItem)}
        onClose={() => {
          if (activeRecoveryItem) void handleDismissRecovery(activeRecoveryItem.sessionId);
        }}
        title={t('recoveryTitle')}
        description={
          activeRecoveryItem
            ? `${t('recoveryDesc')} (${activeRecoveryItem.container.toUpperCase()} · ${activeRecoveryItem.filePath})`
            : t('recoveryDesc')
        }
        footer={
          activeRecoveryItem ? (
            <>
              <Button
                variant="ghost"
                onClick={() => void handleDismissRecovery(activeRecoveryItem.sessionId)}
              >
                {t('recoveryDismiss')}
              </Button>
              <Button
                variant="primary"
                disabled={recoveringSessionId === activeRecoveryItem.sessionId}
                onClick={() => void handleRecoverSession(activeRecoveryItem.sessionId)}
              >
                {t('recoveryAction')}
              </Button>
            </>
          ) : null
        }
      />

      {/* Close Confirmation Dialog */}
      <Dialog
        open={closeDialogOpen}
        onClose={() => setCloseDialogOpen(false)}
        title={t('exitTitle')}
        description={recording.phase !== 'idle' ? t('exitDescRecording') : t('exitDescIdle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCloseDialogOpen(false)}>
              {t('cancel')}
            </Button>
            <Button variant="danger" onClick={handleConfirmClose}>
              {recording.phase !== 'idle' ? t('stopAndClose') : t('closeWindow')}
            </Button>
          </>
        }
      />

      {/* Ephemeral Toast Stack */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  const [config, setConfig] = useState<AppConfig>(() => configStore.loadSync());

  useEffect(() => {
    void configStore.hydrate().then((hydrated) => {
      if (nativeBridge.isNative()) {
        setConfig(hydrated);
      }
    });
  }, []);

  useEffect(() => {
    void configStore.persist(config);
  }, [config]);

  const handleChangeLanguage = useCallback((lang: AppConfig['language']) => {
    setConfig((prev) => ({ ...prev, language: lang }));
  }, []);

  return (
    <I18nProvider language={config.language} onChangeLanguage={handleChangeLanguage}>
      <AppShell config={config} setConfig={setConfig} />
    </I18nProvider>
  );
}
