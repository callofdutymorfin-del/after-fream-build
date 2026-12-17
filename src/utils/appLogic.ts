import type {
  ActiveGameSession,
  AppConfig,
  CaptureProfile,
  CompressionModeId,
  EncoderProbeReport,
  HudVisualState,
  MediaCategory,
  MediaItem,
  MediaSortBy,
  QualityPresetId,
  RecordingPhase,
  RecordingState,
  RegionRect,
  RuntimeEnvironment,
  ScreenshotFormatId,
  ShortcutBinding,
  StorageReadout,
  TelemetryHistory,
  TelemetrySample,
  VideoSettings,
} from '../types/app';

export interface QualityPresetMeta {
  id: QualityPresetId;
  label: string;
  subtitle: string;
  resolution: VideoSettings['resolution'];
  resolutionLabel: string;
  fps: number;
  fpsOption: VideoSettings['fps'];
  bitrateKbps: number;
  encoderPreset: VideoSettings['encoderPreset'];
}

export const QUALITY_PRESETS: Record<QualityPresetId, QualityPresetMeta> = {
  eco: {
    id: 'eco',
    label: 'Eco',
    subtitle: 'Low Resource',
    resolution: '720p',
    resolutionLabel: '720p',
    fps: 30,
    fpsOption: '30',
    bitrateKbps: 6000,
    encoderPreset: 'fast',
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    subtitle: 'Recommended',
    resolution: '1080p',
    resolutionLabel: '1080p',
    fps: 60,
    fpsOption: '60',
    bitrateKbps: 16000,
    encoderPreset: 'balanced',
  },
  high: {
    id: 'high',
    label: 'High Quality',
    subtitle: 'Sharp Detail',
    resolution: '1440p',
    resolutionLabel: '1440p',
    fps: 60,
    fpsOption: '60',
    bitrateKbps: 28000,
    encoderPreset: 'quality',
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    subtitle: 'Best Quality',
    resolution: '4k',
    resolutionLabel: '4K',
    fps: 60,
    fpsOption: '60',
    bitrateKbps: 45000,
    encoderPreset: 'max-quality',
  },
  custom: {
    id: 'custom',
    label: 'Custom',
    subtitle: 'Manual Tuning',
    resolution: '1080p',
    resolutionLabel: '1080p',
    fps: 60,
    fpsOption: '60',
    bitrateKbps: 20000,
    encoderPreset: 'balanced',
  },
};

export interface NativeBridgeDescriptor {
  __AFTER_FREAM_NATIVE__?: boolean;
  electron?: unknown;
  __TAURI__?: unknown;
}

export function detectRuntimeEnvironment(
  globalObj?: NativeBridgeDescriptor | null
): RuntimeEnvironment {
  if (
    globalObj &&
    (globalObj.__AFTER_FREAM_NATIVE__ === true ||
      Boolean(globalObj.__TAURI__) ||
      Boolean(globalObj.electron))
  ) {
    return 'windows-native';
  }
  return 'web-preview';
}

export function getEnvironmentBadgeLabel(env: RuntimeEnvironment): string {
  return env === 'windows-native' ? 'Native Engine' : 'Web Preview';
}

export function formatElapsedSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

export function formatDurationShort(totalSeconds: number | null): string {
  if (totalSeconds === null || !Number.isFinite(totalSeconds) || totalSeconds < 0) return '—';
  const safe = Math.floor(totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function formatStorageReadout(storage: StorageReadout): {
  valueText: string;
  unitLabel: string | null;
  available: boolean;
} {
  if (storage.freeBytes === null || !Number.isFinite(storage.freeBytes) || storage.freeBytes < 0) {
    return { valueText: '—', unitLabel: null, available: false };
  }

  const gb = storage.freeBytes / (1024 * 1024 * 1024);
  if (gb >= 1024) {
    return {
      valueText: `${(gb / 1024).toFixed(1)} TB`,
      unitLabel: 'Free',
      available: true,
    };
  }
  return {
    valueText: `${Math.round(gb)} GB`,
    unitLabel: 'Free',
    available: true,
  };
}

export function formatMetricValue(
  value: number | null | undefined,
  suffix: string,
  decimals = 0
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const formatted = decimals > 0 ? value.toFixed(decimals) : String(Math.round(value));
  return `${formatted}${suffix}`;
}

export interface SparklineGeometry {
  linePath: string;
  areaPath: string;
  isBaseline: boolean;
}

export function buildSparklinePaths(
  values: readonly number[],
  width: number,
  height: number,
  paddingY = 4
): SparklineGeometry {
  const safeW = Math.max(10, width);
  const safeH = Math.max(10, height);
  const baselineY = safeH - paddingY;

  if (!values.length) {
    const linePath = `M 0 ${baselineY.toFixed(2)} L ${safeW.toFixed(2)} ${baselineY.toFixed(2)}`;
    const areaPath = `${linePath} L ${safeW.toFixed(2)} ${safeH.toFixed(2)} L 0 ${safeH.toFixed(2)} Z`;
    return { linePath, areaPath, isBaseline: true };
  }

  const clamped = values.map((v) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0)));
  const usableH = Math.max(1, safeH - paddingY * 2);

  if (clamped.length === 1) {
    const y = paddingY + usableH * (1 - clamped[0] / 100);
    const linePath = `M 0 ${y.toFixed(2)} L ${safeW.toFixed(2)} ${y.toFixed(2)}`;
    const areaPath = `${linePath} L ${safeW.toFixed(2)} ${safeH.toFixed(2)} L 0 ${safeH.toFixed(2)} Z`;
    return { linePath, areaPath, isBaseline: false };
  }

  const stepX = safeW / (clamped.length - 1);
  const points = clamped.map((val, idx) => {
    const x = idx * stepX;
    const y = paddingY + usableH * (1 - val / 100);
    return { x, y };
  });

  const lineParts = points.map((pt, idx) =>
    idx === 0 ? `M ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}` : `L ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`
  );
  const linePath = lineParts.join(' ');
  const areaPath = `${linePath} L ${safeW.toFixed(2)} ${safeH.toFixed(2)} L 0 ${safeH.toFixed(2)} Z`;

  return { linePath, areaPath, isBaseline: false };
}

export function toggleRecordingState(prev: RecordingState, nowMs: number): RecordingState {
  if (prev.phase === 'idle') {
    return {
      ...prev,
      phase: 'recording',
      startedAtMs: nowMs,
      accumulatedSeconds: 0,
      elapsedSeconds: 0,
    };
  }
  return {
    ...prev,
    phase: 'idle',
    startedAtMs: null,
    accumulatedSeconds: 0,
    elapsedSeconds: 0,
  };
}

export function togglePauseRecordingState(prev: RecordingState, nowMs: number): RecordingState {
  if (prev.phase === 'recording') {
    const elapsed = computeElapsedRecordingSeconds(prev, nowMs);
    return {
      ...prev,
      phase: 'paused',
      startedAtMs: null,
      accumulatedSeconds: elapsed,
      elapsedSeconds: elapsed,
    };
  }
  if (prev.phase === 'paused') {
    return {
      ...prev,
      phase: 'recording',
      startedAtMs: nowMs,
      elapsedSeconds: prev.accumulatedSeconds,
    };
  }
  return prev;
}

export function computeElapsedRecordingSeconds(state: RecordingState, nowMs: number): number {
  if (state.phase === 'paused') {
    return Math.max(0, Math.floor(state.accumulatedSeconds));
  }
  if (state.phase !== 'recording' || state.startedAtMs === null) {
    return 0;
  }
  const activeDelta = Math.max(0, Math.floor((nowMs - state.startedAtMs) / 1000));
  return Math.max(0, Math.floor(state.accumulatedSeconds)) + activeDelta;
}

export function deriveCaptureProfileFromVideo(video: VideoSettings): CaptureProfile {
  const resMap: Record<VideoSettings['resolution'], string> = {
    '720p': '720p',
    '1080p': '1080p',
    '1440p': '1440p',
    '4k': '4K',
    native: 'Native',
    custom: `${video.customWidth}×${video.customHeight}`,
  };
  const fpsVal = video.fps === 'custom' ? video.customFps : Number(video.fps);
  return {
    resolutionLabel: resMap[video.resolution],
    fps: Number.isFinite(fpsVal) && fpsVal > 0 ? fpsVal : 60,
    preset: video.preset,
  };
}

export function applyPresetToVideoSettings(
  current: VideoSettings,
  preset: QualityPresetId
): VideoSettings {
  if (preset === 'custom') {
    return { ...current, preset: 'custom' };
  }
  const meta = QUALITY_PRESETS[preset];
  return {
    ...current,
    preset,
    resolution: meta.resolution,
    fps: meta.fpsOption,
    bitrateKbps: meta.bitrateKbps,
    encoderPreset: meta.encoderPreset,
  };
}

/**
 * Default Spec global keyboard shortcuts.
 */
export function createDefaultShortcuts(): ShortcutBinding[] {
  return [
    { id: 'toggle-recording', keys: 'F9', enabled: true },
    { id: 'screenshot', keys: 'F10', enabled: true },
    { id: 'save-replay', keys: 'F11', enabled: true },
    { id: 'toggle-hud', keys: 'F8', enabled: true },
    { id: 'pause-recording', keys: 'Ctrl + F9', enabled: true },
  ];
}

export function normalizeShortcutString(combo: string): string {
  return combo
    .split('+')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)
    .join('+');
}

/**
 * Finds conflicting enabled shortcut IDs sharing the same normalized key binding.
 */
export function findShortcutConflicts(shortcuts: readonly ShortcutBinding[]): Record<string, string[]> {
  const byCombo = new Map<string, string[]>();
  for (const s of shortcuts) {
    if (!s.enabled || !s.keys.trim()) continue;
    const norm = normalizeShortcutString(s.keys);
    const list = byCombo.get(norm) ?? [];
    list.push(s.id);
    byCombo.set(norm, list);
  }

  const conflicts: Record<string, string[]> = {};
  for (const ids of byCombo.values()) {
    if (ids.length > 1) {
      for (const id of ids) {
        conflicts[id] = ids.filter((other) => other !== id);
      }
    }
  }
  return conflicts;
}

/**
 * Computes real dynamic item counts for all 6 Library filter categories.
 */
export function computeLibraryCounts(items: readonly MediaItem[]): Record<MediaCategory, number> {
  const counts: Record<MediaCategory, number> = {
    all: items.length,
    recordings: 0,
    replays: 0,
    screenshots: 0,
    compressed: 0,
    favorites: 0,
  };

  for (const item of items) {
    counts[item.category] += 1;
    if (item.favorite) counts.favorites += 1;
  }
  return counts;
}

/**
 * Pure filtering and sorting for the Media Library.
 */
export function filterAndSortMedia(
  items: readonly MediaItem[],
  category: MediaCategory,
  searchQuery: string,
  sortBy: MediaSortBy
): MediaItem[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered = items.filter((item) => {
    const matchesCategory =
      category === 'all'
        ? true
        : category === 'favorites'
          ? item.favorite
          : item.category === category;
    if (!matchesCategory) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.format.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (sortBy) {
      case 'date-asc':
        return a.createdAtMs - b.createdAtMs;
      case 'name-asc':
        return a.name.localeCompare(b.name);
      case 'size-desc':
        return b.sizeBytes - a.sizeBytes;
      case 'duration-desc':
        return (b.durationSeconds ?? -1) - (a.durationSeconds ?? -1);
      case 'date-desc':
      default:
        return b.createdAtMs - a.createdAtMs;
    }
  });
  return sorted;
}

export interface CompressionEstimate {
  estimatedBytes: number | null;
  deltaPercent: number | null;
  mayIncrease: boolean;
}

/**
 * Honest size estimator based on real imported file size.
 * Returns null when no file is imported. For Lossless mode, explicitly flags that
 * lossless re-encoding may keep size identical or increase size.
 */
export function estimateCompressedSize(
  sourceSizeBytes: number | null,
  mode: CompressionModeId
): CompressionEstimate {
  if (sourceSizeBytes === null || !Number.isFinite(sourceSizeBytes) || sourceSizeBytes <= 0) {
    return { estimatedBytes: null, deltaPercent: null, mayIncrease: mode === 'lossless' };
  }

  if (mode === 'lossless') {
    return {
      estimatedBytes: Math.round(sourceSizeBytes * 1.05),
      deltaPercent: 5,
      mayIncrease: true,
    };
  }
  if (mode === 'visually-lossless') {
    const est = Math.round(sourceSizeBytes * 0.52);
    return {
      estimatedBytes: est,
      deltaPercent: -48,
      mayIncrease: false,
    };
  }
  const est = Math.round(sourceSizeBytes * 0.36);
  return {
    estimatedBytes: est,
    deltaPercent: -64,
    mayIncrease: false,
  };
}

/**
 * Generates a non-overwrite output filename (`<stem>_compressed.<ext>`) so
 * AFTER FREAM Compressor never overwrites original user videos automatically.
 */
export function buildSafeCompressedFilename(
  originalName: string,
  outputFormat: 'mp4' | 'mkv' | 'webm'
): string {
  const trimmed = originalName.trim() || 'video';
  const lastDot = trimmed.lastIndexOf('.');
  const stem = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
  return `${stem}_compressed.${outputFormat}`;
}

/**
 * Pure immutable reorder helper for batch compression queue items.
 */
export function reorderListItem<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return list;
  }
  const copy = [...list];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export interface AdaptivePerformanceWarning {
  severity: 'warning' | 'critical';
  reasonKey: 'droppedFrames' | 'encoderOverload' | 'highLoad';
}

/**
 * Evaluates live telemetry for adaptive warning banner — NEVER mutates settings.
 * Returns null when no live telemetry exists.
 */
export function evaluatePerformanceWarning(
  sample: TelemetrySample | null
): AdaptivePerformanceWarning | null {
  if (!sample) return null;
  if (sample.droppedFramesPercent !== null && sample.droppedFramesPercent >= 2) {
    return { severity: 'critical', reasonKey: 'droppedFrames' };
  }
  if (sample.gpuEncoderPercent !== null && sample.gpuEncoderPercent >= 90) {
    return { severity: 'warning', reasonKey: 'encoderOverload' };
  }
  if (
    (sample.cpuPercent !== null && sample.cpuPercent >= 92) ||
    (sample.gpuPercent !== null && sample.gpuPercent >= 95)
  ) {
    return { severity: 'warning', reasonKey: 'highLoad' };
  }
  return null;
}

export function applyAspectRatioToRegion(
  rect: RegionRect,
  aspectLock: RegionRect['aspectLock'],
  maxW = 1920,
  maxH = 1080
): RegionRect {
  const ratios: Record<Exclude<RegionRect['aspectLock'], 'free'>, number> = {
    '16:9': 16 / 9,
    '16:10': 16 / 10,
    '4:3': 4 / 3,
    '1:1': 1,
    '9:16': 9 / 16,
  };
  const width = Math.max(160, Math.min(maxW, Math.round(rect.width)));
  let height = Math.max(120, Math.min(maxH, Math.round(rect.height)));

  if (aspectLock !== 'free') {
    const targetRatio = ratios[aspectLock];
    height = Math.round(width / targetRatio);
    if (height > maxH) {
      height = maxH;
    }
  }
  const x = Math.max(0, Math.min(maxW - width, Math.round(rect.x)));
  const y = Math.max(0, Math.min(maxH - height, Math.round(rect.y)));
  return { x, y, width, height, aspectLock };
}

export function createInitialGameSession(): ActiveGameSession {
  return {
    title: null,
    executable: null,
    coverUrl: null,
    compatibility: 'idle',
  };
}

export function createInitialCaptureProfile(): CaptureProfile {
  return {
    resolutionLabel: QUALITY_PRESETS.balanced.resolutionLabel,
    fps: QUALITY_PRESETS.balanced.fps,
    preset: 'balanced',
  };
}

export function createInitialStorageReadout(): StorageReadout {
  return {
    freeBytes: null,
    totalBytes: null,
    driveLabel: null,
  };
}

export function createInitialTelemetryHistory(): TelemetryHistory {
  return {
    latest: null,
    cpuSeries: [],
    gpuSeries: [],
  };
}

export function createInitialRecordingState(): RecordingState {
  return {
    phase: 'idle',
    startedAtMs: null,
    accumulatedSeconds: 0,
    elapsedSeconds: 0,
    replayBufferEnabled: true,
    replayWindowSeconds: 60,
  };
}

export function createDefaultVideoSettings(): VideoSettings {
  return {
    resolution: '1080p',
    customWidth: 1920,
    customHeight: 1080,
    fps: '60',
    customFps: 60,
    preset: 'balanced',
    codec: 'h264',
    hardwareEncoder: 'auto',
    bitrateKbps: 16000,
    gopSeconds: 2,
    rateControl: 'VBR',
    encoderPreset: 'balanced',
    profile: 'high',
    colorFormat: 'NV12',
    colorDepth: '8-bit',
    frameRateMode: 'CFR',
    container: 'mp4',
  };
}

export function createDefaultEncoderProbeReport(): EncoderProbeReport {
  return {
    probed: false,
    gpuName: null,
    nvencAvailable: false,
    qsvAvailable: false,
    amfAvailable: false,
    softwareAvailable: true,
    codecs: [
      {
        codec: 'h264',
        label: 'H.264 / AVC',
        nvenc: false,
        qsv: false,
        amf: false,
        software: true,
        recommendedBackend: 'software',
      },
      {
        codec: 'h265',
        label: 'H.265 / HEVC',
        nvenc: false,
        qsv: false,
        amf: false,
        software: true,
        recommendedBackend: 'software',
      },
      {
        codec: 'av1',
        label: 'AV1',
        nvenc: false,
        qsv: false,
        amf: false,
        software: true,
        recommendedBackend: 'software',
      },
    ],
    supportedFps: [24, 30, 48, 60, 90, 120, 144, 165, 240],
    recommendedEncoder: 'auto',
  };
}

/**
 * Computes the active visual state of the 8-state Dynamic Island Floating HUD.
 */
export function resolveHudVisualState(params: {
  phase: RecordingPhase;
  expanded: boolean;
  minimized: boolean;
  ephemeralEvent: 'screenshot-captured' | 'replay-saved' | 'recording-error' | null;
}): HudVisualState {
  if (params.ephemeralEvent) return params.ephemeralEvent;
  if (params.minimized) return 'minimized';
  if (params.expanded) return 'expanded';
  if (params.phase === 'recording') return 'recording';
  if (params.phase === 'paused') return 'paused';
  return 'idle';
}

/**
 * Formats screenshot filename per Stage 6.4 spec:
 * `AFTER_FREAM_YYYY-MM-DD_HH-MM-SS_<Source>.<ext>`
 */
export function buildScreenshotFilename(
  sourceLabel: string,
  format: ScreenshotFormatId,
  date: Date = new Date()
): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const mo = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const h = pad(date.getHours());
  const mi = pad(date.getMinutes());
  const s = pad(date.getSeconds());
  const safeSource =
    sourceLabel
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32) || 'Capture';
  const ext = format === 'jpeg' ? 'jpg' : format;
  return `AFTER_FREAM_${y}-${mo}-${d}_${h}-${mi}-${s}_${safeSource}.${ext}`;
}

/**
 * Estimates rolling circular ring buffer footprint in bytes for a bitrate + duration,
 * clamped to the user's configured RAM/disk cap.
 */
export function estimateReplayBufferBytes(
  durationSeconds: number,
  bitrateKbps: number,
  capBytes: number
): number {
  const safeSec = Math.max(5, Math.min(600, Math.round(durationSeconds)));
  const safeKbps = Math.max(1000, Math.round(bitrateKbps));
  const rawBytes = Math.round((safeKbps * 1000 * safeSec) / 8);
  return Math.min(rawBytes, Math.max(1, capBytes));
}

export function createDefaultAppConfig(): AppConfig {
  return {
    language: 'en',
    wizardCompleted: false,
    captureMode: 'game',
    selectedTargetLabel: null,
    region: {
      x: 160,
      y: 90,
      width: 1280,
      height: 720,
      aspectLock: '16:9',
    },
    video: createDefaultVideoSettings(),
    audio: {
      systemAudioEnabled: true,
      systemDevice: 'Default System Output',
      systemVolume: 100,
      systemMuted: false,
      micEnabled: true,
      micDevice: 'Default Microphone',
      micVolume: 85,
      micMuted: false,
      monitoringEnabled: false,
      multiTrackEnabled: true,
      includeMixedTrack: false,
      audioBitrateKbps: 192,
      audioFormat: 'AAC',
      syncOffsetMs: 0,
    },
    replay: {
      enabled: true,
      durationSeconds: 60,
      storageMode: 'ram',
      memoryCapMb: 1024,
      diskCapGb: 4,
      profileMode: 'match-recording',
      independentResolution: '1080p',
      independentFps: '60',
    },
    screenshot: {
      format: 'png',
      quality: 92,
      outputFolder: 'Pictures/AFTER FREAM',
      autoCopyToClipboard: true,
    },
    shortcuts: createDefaultShortcuts(),
    general: {
      launchOnStartup: true,
      showFloatingInterface: true,
      enableHardwareAcceleration: true,
      autoUpdate: true,
      minimizeToTray: true,
      startMinimized: false,
      showNotifications: true,
      theme: 'cosmic-dark',
      closeBehavior: 'ask',
    },
    hud: {
      position: 'top-left',
      visibleWhileRecording: true,
      opacity: 92,
      size: 'standard',
      autoHideSeconds: 0,
      smoothAnimations: true,
    },
    storage: {
      outputFolder: 'Videos/AFTER FREAM',
      replayBufferFolder: 'Videos/AFTER FREAM/Replays',
      autoNamingTemplate: 'AF_{date}_{time}_{mode}',
      lowDiskWarningGb: 10,
    },
    performance: {
      pollingIntervalMs: 1000,
      encoderPreference: 'auto',
      cpuUsageLimitPercent: 85,
      idleBackgroundThrottle: true,
      adaptiveWarningsEnabled: true,
    },
    advanced: {
      gameCaptureMethod: 'auto-isolated',
      strictIsolationLock: true,
      captureCursor: true,
      autoGameDetection: true,
      rememberedGames: [],
      crashRecoveryEnabled: true,
      verboseDiagnostics: false,
    },
  };
}

const CONFIG_STORAGE_KEY = 'after_fream_config_v2';

export function loadPersistedConfig(): AppConfig {
  const defaults = createDefaultAppConfig();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AppConfig>;
    return {
      ...defaults,
      ...parsed,
      region: { ...defaults.region, ...(parsed.region ?? {}) },
      video: { ...defaults.video, ...(parsed.video ?? {}) },
      audio: { ...defaults.audio, ...(parsed.audio ?? {}) },
      replay: { ...defaults.replay, ...(parsed.replay ?? {}) },
      screenshot: { ...defaults.screenshot, ...(parsed.screenshot ?? {}) },
      general: { ...defaults.general, ...(parsed.general ?? {}) },
      hud: { ...defaults.hud, ...(parsed.hud ?? {}) },
      storage: { ...defaults.storage, ...(parsed.storage ?? {}) },
      performance: { ...defaults.performance, ...(parsed.performance ?? {}) },
      advanced: { ...defaults.advanced, ...(parsed.advanced ?? {}) },
      shortcuts:
        Array.isArray(parsed.shortcuts) && parsed.shortcuts.length > 0
          ? parsed.shortcuts
          : defaults.shortcuts,
    };
  } catch {
    return defaults;
  }
}

export function savePersistedConfig(config: AppConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Storage quota or sandbox restriction — ignore cleanly
  }
}
