export type NavTabId =
  | 'home'
  | 'capture'
  | 'library'
  | 'compressor'
  | 'performance'
  | 'shortcuts'
  | 'settings';

export type LanguageCode = 'en' | 'fa';

export type RuntimeEnvironment = 'web-preview' | 'windows-native';

export type CaptureModeId = 'game' | 'desktop' | 'window' | 'region';

export type GameCaptureMethod = 'auto-isolated' | 'wgc-per-window' | 'native-hook';

export type QualityPresetId = 'eco' | 'balanced' | 'high' | 'ultra' | 'custom';

export type CompatibilityStatus = 'idle' | 'ready' | 'warning' | 'unsupported';

export type GameCompatibilityLabel =
  | 'supported'
  | 'limited'
  | 'unsupported'
  | 'unavailable';

export type GraphicsApiId = 'DX11' | 'DX12' | 'Vulkan' | 'OpenGL' | 'Unknown';
export type DisplayModeId = 'Borderless' | 'Windowed' | 'Exclusive Fullscreen' | 'Unknown';

export interface ActiveGameSession {
  title: string | null;
  executable: string | null;
  processId?: number | null;
  hwnd?: number | null;
  graphicsApi?: GraphicsApiId;
  displayMode?: DisplayModeId;
  coverUrl: string | null;
  compatibility: CompatibilityStatus;
  compatibilityLabel?: GameCompatibilityLabel;
}

export interface DetectedGameInfo {
  id: string;
  title: string;
  executable: string;
  processId: number;
  hwnd: number;
  graphicsApi: GraphicsApiId;
  displayMode: DisplayModeId;
  compatibility: GameCompatibilityLabel;
}

export interface MonitorInfo {
  id: string;
  name: string;
  width: number;
  height: number;
  refreshRateHz: number;
  isPrimary: boolean;
}

export interface WindowTargetInfo {
  hwnd: number;
  title: string;
  processName: string;
  width: number;
  height: number;
  isMinimized: boolean;
  thumbnailDataUrl: string | null;
}

export interface LeakTestResult {
  passed: boolean;
  backendUsed: 'wgc-per-window' | 'native-hook' | 'web-preview';
  isolatedConfirmed: boolean;
  frameDataUrl: string | null;
  message: string;
}

export interface CaptureProfile {
  resolutionLabel: string;
  fps: number;
  preset: QualityPresetId;
}

export interface RegionRect {
  x: number;
  y: number;
  width: number;
  height: number;
  aspectLock: 'free' | '16:9' | '16:10' | '4:3' | '1:1' | '9:16';
}

export type VideoCodecId = 'h264' | 'h265' | 'av1';
export type HardwareEncoderId = 'auto' | 'nvenc' | 'qsv' | 'amf' | 'software';
export type RateControlId = 'CBR' | 'VBR' | 'CQP';
export type VideoContainerId = 'mp4' | 'mkv';

export interface VideoSettings {
  resolution: '720p' | '1080p' | '1440p' | '4k' | 'native' | 'custom';
  customWidth: number;
  customHeight: number;
  fps: '24' | '30' | '48' | '60' | '90' | '120' | '144' | '165' | '240' | 'custom';
  customFps: number;
  preset: QualityPresetId;
  codec: VideoCodecId;
  hardwareEncoder: HardwareEncoderId;
  bitrateKbps: number;
  gopSeconds: number;
  rateControl: RateControlId;
  encoderPreset: 'ultrafast' | 'fast' | 'balanced' | 'quality' | 'max-quality';
  profile: 'baseline' | 'main' | 'high';
  colorFormat: 'NV12' | 'I420' | 'P010';
  colorDepth: '8-bit' | '10-bit';
  frameRateMode: 'CFR' | 'VFR';
  container: VideoContainerId;
}

export interface AudioSettings {
  systemAudioEnabled: boolean;
  systemDevice: string;
  systemVolume: number;
  systemMuted: boolean;
  micEnabled: boolean;
  micDevice: string;
  micVolume: number;
  micMuted: boolean;
  monitoringEnabled: boolean;
  multiTrackEnabled: boolean;
  includeMixedTrack: boolean;
  audioBitrateKbps: 128 | 192 | 256 | 320;
  audioFormat: 'AAC' | 'Opus' | 'FLAC';
  syncOffsetMs: number;
}

export interface AudioDeviceDescriptor {
  id: string;
  name: string;
  isDefault: boolean;
  kind: 'render' | 'capture';
}

export interface AudioLevelsPayload {
  systemRmsPercent: number;
  micRmsPercent: number;
  systemPeakPercent: number;
  micPeakPercent: number;
  timestampMs: number;
}

export interface CodecAvailability {
  codec: VideoCodecId;
  label: string;
  nvenc: boolean;
  qsv: boolean;
  amf: boolean;
  software: boolean;
  recommendedBackend: HardwareEncoderId;
}

export interface EncoderProbeReport {
  probed: boolean;
  gpuName: string | null;
  nvencAvailable: boolean;
  qsvAvailable: boolean;
  amfAvailable: boolean;
  softwareAvailable: boolean;
  codecs: CodecAvailability[];
  supportedFps: number[];
  recommendedEncoder: HardwareEncoderId;
}

export interface UnfinishedRecordingManifest {
  sessionId: string;
  filePath: string;
  container: VideoContainerId;
  startedAtMs: number;
  sizeBytes: number;
}

export type HudVisualState =
  | 'idle'
  | 'recording'
  | 'paused'
  | 'screenshot-captured'
  | 'replay-saved'
  | 'recording-error'
  | 'minimized'
  | 'expanded';

export interface HudExclusionStatus {
  supported: boolean;
  applied: boolean;
  osNote: string;
}

export interface ReplayBufferSettings {
  enabled: boolean;
  durationSeconds: number;
  storageMode: 'ram' | 'disk';
  memoryCapMb: number;
  diskCapGb: number;
  profileMode: 'match-recording' | 'independent';
  independentResolution: '720p' | '1080p' | '1440p';
  independentFps: '30' | '60' | '120';
}

export interface ReplayStatusSnapshot {
  active: boolean;
  storageMode: 'ram' | 'disk';
  bufferedSeconds: number;
  usedBytes: number;
  capBytes: number;
  profileMode: 'match-recording' | 'independent';
}

export interface ReplayHistoryEntry {
  id: string;
  fileName: string;
  filePath: string;
  durationSeconds: number;
  sizeBytes: number | null;
  savedAtMs: number;
}

export type ScreenshotFormatId = 'png' | 'jpeg' | 'webp';

export interface ScreenshotSettings {
  format: ScreenshotFormatId;
  quality: number;
  outputFolder: string;
  autoCopyToClipboard: boolean;
}

export type ShortcutActionId =
  | 'toggle-recording'
  | 'screenshot'
  | 'save-replay'
  | 'toggle-hud'
  | 'pause-recording';

export interface ShortcutBinding {
  id: ShortcutActionId;
  keys: string;
  enabled: boolean;
}

export type MediaCategory =
  | 'all'
  | 'recordings'
  | 'replays'
  | 'screenshots'
  | 'compressed'
  | 'favorites';

export type MediaSortBy = 'date-desc' | 'date-asc' | 'name-asc' | 'size-desc' | 'duration-desc';

export interface MediaItem {
  id: string;
  name: string;
  category: Exclude<MediaCategory, 'all' | 'favorites'>;
  kind: 'video' | 'image';
  format: string;
  sizeBytes: number;
  durationSeconds: number | null;
  createdAtMs: number;
  favorite: boolean;
  filePath: string;
  objectUrl?: string;
  width?: number;
  height?: number;
}

export type CompressionModeId = 'lossless' | 'visually-lossless' | 'smart';
export type CompressorFormatId = 'mp4' | 'mkv' | 'webm';

export interface ImportedVideoMeta {
  name: string;
  filePath?: string | null;
  sizeBytes: number;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  codec: string | null;
  bitrateKbps: number | null;
  audioStreams: number | null;
  objectUrl: string | null;
}

export type CompressionJobStatus =
  | 'queued'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface CompressionJob {
  id: string;
  fileName: string;
  inputPath?: string | null;
  outputPath?: string | null;
  sourceSizeBytes: number;
  estimatedOutputBytes: number | null;
  outputSizeBytes?: number | null;
  savedPercent?: number | null;
  mode: CompressionModeId;
  outputFormat: CompressorFormatId;
  outputFolder: string;
  status: CompressionJobStatus;
  progress: number;
  speedLabel: string;
  etaLabel: string;
  errorMessage?: string;
}

export interface CompressionProgressEvent {
  jobId: string;
  status: CompressionJobStatus;
  progress: number;
  speedLabel: string;
  etaLabel: string;
  outputPath?: string | null;
  outputSizeBytes?: number | null;
  savedPercent?: number | null;
  errorMessage?: string | null;
}

export interface ComparisonPreviewResult {
  beforeDataUrl: string | null;
  afterDataUrl: string | null;
  encoderUsed: string;
  note: string;
}

export interface StorageReadout {
  freeBytes: number | null;
  totalBytes: number | null;
  driveLabel: string | null;
}

export interface TelemetrySample {
  cpuPercent: number | null;
  gpuPercent: number | null;
  gpuEncoderPercent: number | null;
  ramUsedGb: number | null;
  vramUsedGb: number | null;
  recordingFps: number | null;
  droppedFramesPercent: number | null;
  timestampMs: number;
}

export interface TelemetryHistory {
  latest: TelemetrySample | null;
  cpuSeries: number[];
  gpuSeries: number[];
}

export type RecordingPhase = 'idle' | 'recording' | 'paused';

export interface RecordingState {
  phase: RecordingPhase;
  startedAtMs: number | null;
  accumulatedSeconds: number;
  elapsedSeconds: number;
  replayBufferEnabled: boolean;
  replayWindowSeconds: number;
}

export interface GeneralSettings {
  launchOnStartup: boolean;
  showFloatingInterface: boolean;
  enableHardwareAcceleration: boolean;
  autoUpdate: boolean;
  minimizeToTray: boolean;
  startMinimized: boolean;
  showNotifications: boolean;
  theme: 'cosmic-dark' | 'midnight-oled';
  closeBehavior: 'exit' | 'minimize-tray' | 'ask';
}

export interface HudSettings {
  position: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
  visibleWhileRecording: boolean;
  opacity: number;
  size: 'compact' | 'standard' | 'large';
  autoHideSeconds: number;
  smoothAnimations: boolean;
}

export interface StorageSettings {
  outputFolder: string;
  replayBufferFolder: string;
  autoNamingTemplate: string;
  lowDiskWarningGb: number;
}

export interface PerformanceSettings {
  pollingIntervalMs: 500 | 1000 | 2000;
  encoderPreference: HardwareEncoderId;
  cpuUsageLimitPercent: number;
  idleBackgroundThrottle: boolean;
  adaptiveWarningsEnabled: boolean;
}

export interface AdvancedSettings {
  gameCaptureMethod: GameCaptureMethod;
  strictIsolationLock: boolean;
  captureCursor: boolean;
  autoGameDetection: boolean;
  rememberedGames: string[];
  crashRecoveryEnabled: boolean;
  verboseDiagnostics: boolean;
}

export interface AppConfig {
  language: LanguageCode;
  wizardCompleted: boolean;
  captureMode: CaptureModeId;
  selectedTargetLabel: string | null;
  region: RegionRect;
  video: VideoSettings;
  audio: AudioSettings;
  replay: ReplayBufferSettings;
  screenshot: ScreenshotSettings;
  shortcuts: ShortcutBinding[];
  general: GeneralSettings;
  hud: HudSettings;
  storage: StorageSettings;
  performance: PerformanceSettings;
  advanced: AdvancedSettings;
}

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}
