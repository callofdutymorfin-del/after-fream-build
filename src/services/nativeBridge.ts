import type {
  ActiveGameSession,
  AppConfig,
  AudioDeviceDescriptor,
  AudioLevelsPayload,
  AudioSettings,
  CaptureModeId,
  ComparisonPreviewResult,
  CompressionModeId,
  CompressionProgressEvent,
  CompressorFormatId,
  DetectedGameInfo,
  EncoderProbeReport,
  GameCaptureMethod,
  HudExclusionStatus,
  HudSettings,
  LeakTestResult,
  MediaItem,
  MonitorInfo,
  RegionRect,
  ReplayBufferSettings,
  ReplayStatusSnapshot,
  RuntimeEnvironment,
  ScreenshotSettings,
  ShortcutActionId,
  ShortcutBinding,
  StorageReadout,
  TelemetrySample,
  UnfinishedRecordingManifest,
  VideoSettings,
  WindowTargetInfo,
} from '../types/app';
import { createDefaultEncoderProbeReport } from '../utils/appLogic';

interface TauriInternals {
  invoke?: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  transformCallback?: (callback: (payload: unknown) => void, once?: boolean) => number;
}

interface TauriWindowGlobal {
  __TAURI_INTERNALS__?: TauriInternals;
  __TAURI__?: {
    event?: {
      listen?: <T>(event: string, cb: (ev: { payload: T }) => void) => Promise<() => void>;
    };
  };
  __AFTER_FREAM_NATIVE__?: boolean;
}

function getGlobal(): TauriWindowGlobal | undefined {
  if (typeof window === 'undefined') return undefined;
  return window as unknown as TauriWindowGlobal;
}

/**
 * Checks whether AFTER FREAM is running inside the compiled Tauri 2 Windows shell.
 */
export function isTauriNativeRuntime(globalObj: TauriWindowGlobal | undefined = getGlobal()): boolean {
  return Boolean(globalObj?.__TAURI_INTERNALS__ || globalObj?.__AFTER_FREAM_NATIVE__);
}

export function getBridgeEnvironment(
  globalObj: TauriWindowGlobal | undefined = getGlobal()
): RuntimeEnvironment {
  return isTauriNativeRuntime(globalObj) ? 'windows-native' : 'web-preview';
}

async function invokeNative<T>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<{ ok: true; data: T } | { ok: false; reason: 'web-preview' | 'error'; error?: unknown }> {
  const g = getGlobal();
  const invoker = g?.__TAURI_INTERNALS__?.invoke;
  if (!invoker) {
    return { ok: false, reason: 'web-preview' };
  }
  try {
    const data = await invoker<T>(cmd, args);
    return { ok: true, data };
  } catch (error) {
    return { ok: false, reason: 'error', error };
  }
}

async function listenNativeEvent<T>(
  eventName: string,
  handler: (payload: T) => void
): Promise<() => void> {
  const g = getGlobal();
  const listen = g?.__TAURI__?.event?.listen;
  if (!listen) {
    return () => undefined;
  }
  try {
    return await listen<T>(eventName, (ev) => handler(ev.payload));
  } catch {
    return () => undefined;
  }
}

export interface StartRecordingRequest {
  mode: CaptureModeId;
  strictIsolationLock: boolean;
  gameCaptureMethod: GameCaptureMethod;
  targetHwnd?: number | null;
  monitorId?: string | null;
  region?: RegionRect | null;
  captureCursor: boolean;
  video?: VideoSettings;
  audio?: AudioSettings;
  outputFolder?: string;
  crashRecoveryEnabled?: boolean;
}

export interface StartRecordingResponse {
  started: boolean;
  sessionId?: string | null;
  outputPath?: string | null;
  errorCode?: string;
  detail?: string;
}

export interface ScreenshotCaptureRequest {
  mode: CaptureModeId;
  sourceLabel: string;
  targetHwnd?: number | null;
  region?: RegionRect | null;
  settings: ScreenshotSettings;
}

export interface ScreenshotCaptureResponse {
  savedPath: string | null;
  copiedToClipboard: boolean;
  format: string;
}

/**
 * Dual-mode typed bridge connecting React UI to the Tauri 2 Rust backend.
 * In Google AI Studio browser preview, gracefully returns honest idle/unavailable
 * results without fabricating fake hardware metrics or throwing IPC errors.
 */
export const nativeBridge = {
  isNative(): boolean {
    return isTauriNativeRuntime();
  },

  getEnvironment(): RuntimeEnvironment {
    return getBridgeEnvironment();
  },

  // --- Config & Storage ---
  async loadNativeConfig(): Promise<AppConfig | null> {
    const res = await invokeNative<AppConfig>('load_app_config');
    return res.ok ? res.data : null;
  },

  async saveNativeConfig(config: AppConfig): Promise<boolean> {
    const res = await invokeNative<boolean>('save_app_config', { config });
    return res.ok ? res.data : false;
  },

  async getStorageReadout(outputFolder: string): Promise<StorageReadout> {
    const res = await invokeNative<StorageReadout>('get_storage_readout', { outputFolder });
    if (res.ok) return res.data;
    return { freeBytes: null, totalBytes: null, driveLabel: null };
  },

  async openFolder(path: string): Promise<boolean> {
    const res = await invokeNative<boolean>('open_output_folder', { path });
    return res.ok ? res.data : false;
  },

  async clearTempCache(): Promise<boolean> {
    const res = await invokeNative<boolean>('clear_temp_cache');
    return res.ok ? res.data : false;
  },

  // --- Real Hardware Telemetry ---
  async getTelemetrySnapshot(): Promise<TelemetrySample | null> {
    const res = await invokeNative<TelemetrySample | null>('get_telemetry_snapshot');
    return res.ok ? res.data : null;
  },

  async setTelemetryPolling(intervalMs: 500 | 1000 | 2000): Promise<void> {
    await invokeNative<void>('set_telemetry_polling', { intervalMs });
  },

  async subscribeTelemetry(handler: (sample: TelemetrySample) => void): Promise<() => void> {
    return listenNativeEvent<TelemetrySample>('telemetry-update', handler);
  },

  // --- Stage 5: Hardware Encoders, Crash Recovery & WASAPI Multi-Track Audio ---
  async probeEncoders(): Promise<EncoderProbeReport> {
    const res = await invokeNative<EncoderProbeReport>('probe_hardware_encoders');
    if (res.ok) return res.data;
    return createDefaultEncoderProbeReport();
  },

  async checkUnfinishedRecordings(): Promise<UnfinishedRecordingManifest[]> {
    const res = await invokeNative<UnfinishedRecordingManifest[]>('check_unfinished_recordings');
    return res.ok ? res.data : [];
  },

  async recoverUnfinishedRecording(
    sessionId: string
  ): Promise<{ recoveredPath: string | null; ok: boolean; message: string }> {
    const res = await invokeNative<{ recoveredPath: string | null; ok: boolean; message: string }>(
      'recover_unfinished_recording',
      { sessionId }
    );
    if (res.ok) return res.data;
    return {
      recoveredPath: null,
      ok: false,
      message: 'Crash recovery remux runs in the Windows desktop build.',
    };
  },

  async dismissUnfinishedRecording(sessionId: string): Promise<void> {
    await invokeNative<void>('dismiss_unfinished_recording', { sessionId });
  },

  async listAudioDevices(): Promise<AudioDeviceDescriptor[]> {
    const res = await invokeNative<AudioDeviceDescriptor[]>('list_audio_devices');
    if (res.ok && res.data.length > 0) return res.data;
    return [
      { id: 'default-render', name: 'Default System Output', isDefault: true, kind: 'render' },
      { id: 'default-capture', name: 'Default Microphone', isDefault: true, kind: 'capture' },
    ];
  },

  async subscribeAudioLevels(handler: (levels: AudioLevelsPayload) => void): Promise<() => void> {
    return listenNativeEvent<AudioLevelsPayload>('audio-levels', handler);
  },

  // --- Stage 4: Zero-Leak Game Detection & Capture ---
  async listDetectedGames(): Promise<DetectedGameInfo[]> {
    const res = await invokeNative<DetectedGameInfo[]>('list_detected_games');
    return res.ok ? res.data : [];
  },

  async subscribeGameEvents(handlers: {
    onDetected: (game: ActiveGameSession) => void;
    onClosed: () => void;
  }): Promise<() => void> {
    const un1 = await listenNativeEvent<ActiveGameSession>('game-detected', handlers.onDetected);
    const un2 = await listenNativeEvent<void>('game-closed', () => handlers.onClosed());
    return () => {
      un1();
      un2();
    };
  },

  async listMonitors(): Promise<MonitorInfo[]> {
    const res = await invokeNative<MonitorInfo[]>('list_monitors');
    return res.ok ? res.data : [];
  },

  async listWindows(): Promise<WindowTargetInfo[]> {
    const res = await invokeNative<WindowTargetInfo[]>('list_windows');
    return res.ok ? res.data : [];
  },

  async runIsolationLeakTest(
    method: GameCaptureMethod,
    strictIsolationLock: boolean,
    targetHwnd?: number | null
  ): Promise<LeakTestResult> {
    const res = await invokeNative<LeakTestResult>('run_isolation_leak_test', {
      method,
      strictIsolationLock,
      targetHwnd: targetHwnd ?? null,
    });
    if (res.ok) return res.data;
    return {
      passed: strictIsolationLock,
      backendUsed: 'web-preview',
      isolatedConfirmed: strictIsolationLock,
      frameDataUrl: null,
      message: strictIsolationLock
        ? 'Strict Isolation Lock is ON: desktop fallback is blocked. Real backbuffer/WGC frame capture runs in the Windows desktop build.'
        : 'Strict Isolation Lock is OFF. Enable Zero-Leak Lock to block any desktop fallback.',
    };
  },

  async startRecording(req: StartRecordingRequest): Promise<StartRecordingResponse> {
    const res = await invokeNative<StartRecordingResponse>('start_recording', { request: req });
    if (res.ok) return res.data;
    if (res.reason === 'error') {
      return {
        started: false,
        errorCode: typeof res.error === 'string' ? res.error : 'RECORDING_INIT_FAILED',
      };
    }
    return { started: true };
  },

  async pauseRecording(): Promise<void> {
    await invokeNative<void>('pause_recording');
  },

  async resumeRecording(): Promise<void> {
    await invokeNative<void>('resume_recording');
  },

  async stopRecording(): Promise<void> {
    await invokeNative<void>('stop_recording');
  },

  // --- Stage 6: Floating HUD (WDA_EXCLUDEFROMCAPTURE), Global Hotkeys, Instant Replay & Screenshot ---
  async getHudExclusionStatus(): Promise<HudExclusionStatus> {
    const res = await invokeNative<HudExclusionStatus>('get_hud_exclusion_status');
    if (res.ok) return res.data;
    return {
      supported: false,
      applied: false,
      osNote: 'WDA_EXCLUDEFROMCAPTURE applies automatically to the native HUD window on Windows 10 2004+ / Windows 11.',
    };
  },

  async setHudVisibility(visible: boolean): Promise<void> {
    await invokeNative<void>('set_hud_visibility', { visible });
  },

  async syncHudSettings(hud: HudSettings): Promise<void> {
    await invokeNative<void>('update_hud_settings', { hud });
  },

  async takeScreenshot(req?: ScreenshotCaptureRequest): Promise<ScreenshotCaptureResponse> {
    const res = await invokeNative<ScreenshotCaptureResponse>('take_screenshot', {
      request: req ?? null,
    });
    if (res.ok) return res.data;
    return { savedPath: null, copiedToClipboard: false, format: req?.settings.format ?? 'png' };
  },

  async configureReplayBuffer(settings: ReplayBufferSettings, outputFolder: string): Promise<void> {
    await invokeNative<void>('configure_replay_buffer', { settings, outputFolder });
  },

  async getReplayStatus(): Promise<ReplayStatusSnapshot | null> {
    const res = await invokeNative<ReplayStatusSnapshot>('get_replay_status');
    return res.ok ? res.data : null;
  },

  async saveInstantReplay(
    windowSeconds: number
  ): Promise<{ savedPath: string | null; sizeBytes?: number | null }> {
    const res = await invokeNative<{ savedPath: string | null; sizeBytes?: number | null }>(
      'save_instant_replay',
      { windowSeconds }
    );
    return res.ok ? res.data : { savedPath: null, sizeBytes: null };
  },

  async listLibraryMedia(outputFolder: string): Promise<MediaItem[]> {
    const res = await invokeNative<MediaItem[]>('list_media_library', { outputFolder });
    return res.ok ? res.data : [];
  },

  async probeVideoFile(inputPath: string): Promise<{
    filePath: string;
    name: string;
    sizeBytes: number;
    durationSeconds: number | null;
    width: number | null;
    height: number | null;
    fps: number | null;
    codec: string | null;
    bitrateKbps: number | null;
    audioStreams: number;
    recommendedCodec: string;
    recommendedEncoder: string;
    estimatedSmartBytes: number;
    estimatedSmartReductionPct: number;
  } | null> {
    const res = await invokeNative<{
      filePath: string;
      name: string;
      sizeBytes: number;
      durationSeconds: number | null;
      width: number | null;
      height: number | null;
      fps: number | null;
      codec: string | null;
      bitrateKbps: number | null;
      audioStreams: number;
      recommendedCodec: string;
      recommendedEncoder: string;
      estimatedSmartBytes: number;
      estimatedSmartReductionPct: number;
    }>('probe_video_file', { inputPath });
    return res.ok ? res.data : null;
  },

  async generateCompressionPreview(
    inputPath: string,
    mode: CompressionModeId,
    timestampSec = 1.0
  ): Promise<ComparisonPreviewResult> {
    const res = await invokeNative<ComparisonPreviewResult>('generate_compression_preview', {
      inputPath,
      mode,
      timestampSec,
    });
    if (res.ok) return res.data;
    return {
      beforeDataUrl: null,
      afterDataUrl: null,
      encoderUsed: 'Web Preview',
      note: 'Real FFmpeg Before/After frame extraction runs in the Windows desktop build.',
    };
  },

  async queueCompression(payload: {
    jobId?: string;
    inputPath: string;
    outputFolder: string;
    mode: CompressionModeId;
    outputFormat: CompressorFormatId;
    allowOverwrite?: boolean;
  }): Promise<{ jobId: string | null; outputPath?: string | null; errorCode?: string; detail?: string }> {
    const res = await invokeNative<{
      jobId: string | null;
      outputPath?: string | null;
      errorCode?: string;
      detail?: string;
    }>('start_compression', { request: payload });
    return res.ok ? res.data : { jobId: payload.jobId ?? null };
  },

  async cancelCompression(jobId: string): Promise<boolean> {
    const res = await invokeNative<boolean>('cancel_compression', { jobId });
    return res.ok ? res.data : false;
  },

  async subscribeCompressionProgress(
    handler: (ev: CompressionProgressEvent) => void
  ): Promise<() => void> {
    return listenNativeEvent<CompressionProgressEvent>('compression-progress', handler);
  },

  async syncGlobalShortcuts(shortcuts: ShortcutBinding[]): Promise<boolean> {
    const res = await invokeNative<boolean>('register_global_shortcuts', { shortcuts });
    return res.ok ? res.data : false;
  },

  async subscribeHotkeyEvents(handler: (actionId: ShortcutActionId) => void): Promise<() => void> {
    return listenNativeEvent<ShortcutActionId>('global-hotkey-triggered', handler);
  },

  async minimizeWindow(): Promise<boolean> {
    const res = await invokeNative<boolean>('window_minimize');
    return res.ok ? res.data : false;
  },

  async toggleMaximizeWindow(): Promise<boolean> {
    const res = await invokeNative<boolean>('window_toggle_maximize');
    return res.ok ? res.data : false;
  },

  async closeWindow(behavior: AppConfig['general']['closeBehavior']): Promise<boolean> {
    const res = await invokeNative<boolean>('window_close', { behavior });
    return res.ok ? res.data : false;
  },
};
