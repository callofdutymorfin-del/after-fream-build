import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAspectRatioToRegion,
  applyPresetToVideoSettings,
  buildSafeCompressedFilename,
  buildScreenshotFilename,
  buildSparklinePaths,
  computeElapsedRecordingSeconds,
  computeLibraryCounts,
  createDefaultAppConfig,
  createDefaultEncoderProbeReport,
  createDefaultShortcuts,
  createDefaultVideoSettings,
  createInitialCaptureProfile,
  createInitialGameSession,
  createInitialRecordingState,
  createInitialStorageReadout,
  createInitialTelemetryHistory,
  deriveCaptureProfileFromVideo,
  detectRuntimeEnvironment,
  estimateCompressedSize,
  estimateReplayBufferBytes,
  evaluatePerformanceWarning,
  filterAndSortMedia,
  findShortcutConflicts,
  formatBytes,
  formatElapsedSeconds,
  formatMetricValue,
  formatStorageReadout,
  getEnvironmentBadgeLabel,
  reorderListItem,
  resolveHudVisualState,
  togglePauseRecordingState,
  toggleRecordingState,
} from './appLogic';
import type { MediaItem } from '../types/app';

test('detectRuntimeEnvironment returns web-preview by default and windows-native when bridge exists', () => {
  assert.equal(detectRuntimeEnvironment(undefined), 'web-preview');
  assert.equal(detectRuntimeEnvironment({}), 'web-preview');
  assert.equal(detectRuntimeEnvironment({ __AFTER_FREAM_NATIVE__: true }), 'windows-native');
  assert.equal(detectRuntimeEnvironment({ __TAURI__: {} }), 'windows-native');
  assert.equal(getEnvironmentBadgeLabel('web-preview'), 'Web Preview');
  assert.equal(getEnvironmentBadgeLabel('windows-native'), 'Native Engine');
});

test('formatElapsedSeconds and formatBytes format deterministically', () => {
  assert.equal(formatElapsedSeconds(0), '00:00:00');
  assert.equal(formatElapsedSeconds(24), '00:00:24');
  assert.equal(formatElapsedSeconds(3661), '01:01:01');
  assert.equal(formatBytes(null), '—');
  assert.equal(formatBytes(1024 * 1024 * 10), '10.0 MB');
});

test('formatStorageReadout displays em-dash when unavailable and real GB/TB when available', () => {
  const empty = formatStorageReadout(createInitialStorageReadout());
  assert.deepEqual(empty, { valueText: '—', unitLabel: null, available: false });

  const gbReadout = formatStorageReadout({
    freeBytes: 256 * 1024 * 1024 * 1024,
    totalBytes: 1000 * 1024 * 1024 * 1024,
    driveLabel: 'C:',
  });
  assert.deepEqual(gbReadout, { valueText: '256 GB', unitLabel: 'Free', available: true });
});

test('formatMetricValue and sparkline paths handle empty telemetry cleanly', () => {
  assert.equal(formatMetricValue(null, '%'), '—');
  assert.equal(formatMetricValue(24.4, '%'), '24%');

  const flat = buildSparklinePaths([], 200, 36, 4);
  assert.equal(flat.isBaseline, true);
  const curve = buildSparklinePaths([0, 50, 100], 200, 36, 4);
  assert.equal(curve.isBaseline, false);
});

test('recording state transitions cleanly across idle, recording, paused, and resumed', () => {
  const initial = createInitialRecordingState();
  const started = toggleRecordingState(initial, 10_000);
  assert.equal(started.phase, 'recording');
  assert.equal(computeElapsedRecordingSeconds(started, 17_400), 7);

  const paused = togglePauseRecordingState(started, 17_400);
  assert.equal(paused.phase, 'paused');
  assert.equal(computeElapsedRecordingSeconds(paused, 30_000), 7);

  const resumed = togglePauseRecordingState(paused, 30_000);
  assert.equal(resumed.phase, 'recording');
  assert.equal(computeElapsedRecordingSeconds(resumed, 33_200), 10);

  const stopped = toggleRecordingState(resumed, 34_000);
  assert.equal(stopped.phase, 'idle');
  assert.equal(computeElapsedRecordingSeconds(stopped, 40_000), 0);
});

test('quality presets map cleanly to video settings and Home profile', () => {
  const base = createDefaultVideoSettings();
  const ultra = applyPresetToVideoSettings(base, 'ultra');
  assert.equal(ultra.resolution, '4k');
  assert.equal(ultra.fps, '60');
  const profile = deriveCaptureProfileFromVideo(ultra);
  assert.equal(profile.resolutionLabel, '4K');
  assert.equal(profile.fps, 60);
  assert.equal(profile.preset, 'ultra');
});

test('shortcut conflict detection catches duplicate enabled bindings and ignores disabled ones', () => {
  const defaults = createDefaultShortcuts();
  assert.deepEqual(findShortcutConflicts(defaults), {});

  const duplicated = defaults.map((s) =>
    s.id === 'screenshot' ? { ...s, keys: 'f9' } : s
  );
  const conflicts = findShortcutConflicts(duplicated);
  assert.deepEqual(conflicts['toggle-recording'], ['screenshot']);
  assert.deepEqual(conflicts['screenshot'], ['toggle-recording']);

  const disabledDup = duplicated.map((s) =>
    s.id === 'screenshot' ? { ...s, enabled: false } : s
  );
  assert.deepEqual(findShortcutConflicts(disabledDup), {});
});

test('library counts and filtering start cleanly at zero and filter/sort accurately', () => {
  assert.deepEqual(computeLibraryCounts([]), {
    all: 0,
    recordings: 0,
    replays: 0,
    screenshots: 0,
    compressed: 0,
    favorites: 0,
  });

  const sampleItems: MediaItem[] = [
    {
      id: '1',
      name: 'Clip B',
      category: 'recordings',
      kind: 'video',
      format: 'MP4',
      sizeBytes: 50_000_000,
      durationSeconds: 30,
      createdAtMs: 2000,
      favorite: true,
      filePath: '/videos/clip-b.mp4',
    },
    {
      id: '2',
      name: 'Shot A',
      category: 'screenshots',
      kind: 'image',
      format: 'PNG',
      sizeBytes: 2_000_000,
      durationSeconds: null,
      createdAtMs: 3000,
      favorite: false,
      filePath: '/videos/shot-a.png',
    },
  ];

  const counts = computeLibraryCounts(sampleItems);
  assert.equal(counts.all, 2);
  assert.equal(counts.recordings, 1);
  assert.equal(counts.screenshots, 1);
  assert.equal(counts.favorites, 1);

  const favs = filterAndSortMedia(sampleItems, 'favorites', '', 'date-desc');
  assert.equal(favs.length, 1);
  assert.equal(favs[0].id, '1');

  const byName = filterAndSortMedia(sampleItems, 'all', '', 'name-asc');
  assert.equal(byName[0].id, '1');
});

test('compressor estimate is honest about lossless size and null when empty', () => {
  const empty = estimateCompressedSize(null, 'visually-lossless');
  assert.equal(empty.estimatedBytes, null);

  const lossless = estimateCompressedSize(100_000_000, 'lossless');
  assert.equal(lossless.mayIncrease, true);
  assert.ok((lossless.estimatedBytes ?? 0) >= 100_000_000);

  const smart = estimateCompressedSize(100_000_000, 'smart');
  assert.equal(smart.mayIncrease, false);
  assert.ok((smart.estimatedBytes ?? 0) < 100_000_000);
});

test('adaptive performance warning returns null without live telemetry and warns on overload', () => {
  assert.equal(evaluatePerformanceWarning(null), null);
  const dropped = evaluatePerformanceWarning({
    cpuPercent: 45,
    gpuPercent: 60,
    gpuEncoderPercent: 50,
    ramUsedGb: 8,
    vramUsedGb: 4,
    recordingFps: 56,
    droppedFramesPercent: 3.4,
    timestampMs: 1000,
  });
  assert.equal(dropped?.severity, 'critical');
  assert.equal(dropped?.reasonKey, 'droppedFrames');
});

test('region aspect lock clamps dimensions cleanly within bounds including 16:10', () => {
  const r169 = applyAspectRatioToRegion(
    { x: 100, y: 100, width: 1280, height: 500, aspectLock: 'free' },
    '16:9'
  );
  assert.equal(r169.width, 1280);
  assert.equal(r169.height, 720);

  const r1610 = applyAspectRatioToRegion(
    { x: 100, y: 100, width: 1280, height: 500, aspectLock: 'free' },
    '16:10'
  );
  assert.equal(r1610.width, 1280);
  assert.equal(r1610.height, 800);
});

test('initial app states contain zero fake telemetry and strict isolation ON by default', () => {
  const cfg = createDefaultAppConfig();
  assert.equal(cfg.advanced.strictIsolationLock, true);
  assert.equal(cfg.advanced.captureCursor, true);
  assert.equal(cfg.hud.position, 'top-left');
  assert.equal(cfg.audio.includeMixedTrack, false);
  assert.equal(cfg.replay.profileMode, 'match-recording');
  assert.equal(cfg.screenshot.format, 'png');
  assert.equal(createInitialGameSession().title, null);
  assert.equal(createInitialCaptureProfile().preset, 'balanced');
  assert.equal(createInitialTelemetryHistory().latest, null);
});

test('resolveHudVisualState covers all 8 independent Dynamic Island HUD states with correct precedence', () => {
  assert.equal(
    resolveHudVisualState({ phase: 'idle', expanded: false, minimized: false, ephemeralEvent: null }),
    'idle'
  );
  assert.equal(
    resolveHudVisualState({ phase: 'recording', expanded: false, minimized: false, ephemeralEvent: null }),
    'recording'
  );
  assert.equal(
    resolveHudVisualState({ phase: 'paused', expanded: false, minimized: false, ephemeralEvent: null }),
    'paused'
  );
  assert.equal(
    resolveHudVisualState({ phase: 'recording', expanded: true, minimized: false, ephemeralEvent: null }),
    'expanded'
  );
  assert.equal(
    resolveHudVisualState({ phase: 'recording', expanded: true, minimized: true, ephemeralEvent: null }),
    'minimized'
  );
  assert.equal(
    resolveHudVisualState({
      phase: 'recording',
      expanded: true,
      minimized: false,
      ephemeralEvent: 'screenshot-captured',
    }),
    'screenshot-captured'
  );
  assert.equal(
    resolveHudVisualState({
      phase: 'recording',
      expanded: false,
      minimized: true,
      ephemeralEvent: 'replay-saved',
    }),
    'replay-saved'
  );
  assert.equal(
    resolveHudVisualState({
      phase: 'idle',
      expanded: false,
      minimized: false,
      ephemeralEvent: 'recording-error',
    }),
    'recording-error'
  );
});

test('buildScreenshotFilename formats AFTER_FREAM_YYYY-MM-DD_HH-MM-SS_<Source>.<ext> safely', () => {
  const d = new Date(2026, 11, 17, 14, 5, 9);
  assert.equal(
    buildScreenshotFilename('Cyber Arena: Ranked!', 'png', d),
    'AFTER_FREAM_2026-12-17_14-05-09_Cyber_Arena_Ranked.png'
  );
  assert.equal(
    buildScreenshotFilename('Desktop', 'jpeg', d),
    'AFTER_FREAM_2026-12-17_14-05-09_Desktop.jpg'
  );
  assert.equal(
    buildScreenshotFilename('   ', 'webp', d),
    'AFTER_FREAM_2026-12-17_14-05-09_Capture.webp'
  );
});

test('estimateReplayBufferBytes clamps strictly to configured RAM/disk cap and default encoder report is honest', () => {
  const cap100Mb = 100 * 1024 * 1024;
  // 60s at 16,000 kbps = 120 MB -> clamped to 100 MB cap
  assert.equal(estimateReplayBufferBytes(60, 16000, cap100Mb), cap100Mb);
  // 15s at 8,000 kbps = 15,000,000 bytes -> below 100 MB cap
  assert.equal(estimateReplayBufferBytes(15, 8000, cap100Mb), 15_000_000);

  const report = createDefaultEncoderProbeReport();
  assert.equal(report.nvencAvailable, false);
  assert.equal(report.softwareAvailable, true);
  assert.equal(report.codecs.length, 3);
  assert.deepEqual(
    report.codecs.map((c) => c.codec),
    ['h264', 'h265', 'av1']
  );
});

test('buildSafeCompressedFilename guarantees non-overwrite suffix and reorderListItem reorders immutably', () => {
  assert.equal(buildSafeCompressedFilename('Match_01.mp4', 'mp4'), 'Match_01_compressed.mp4');
  assert.equal(buildSafeCompressedFilename('Boss.Fight.mkv', 'webm'), 'Boss.Fight_compressed.webm');
  assert.equal(buildSafeCompressedFilename('rawclip', 'mkv'), 'rawclip_compressed.mkv');

  const items = ['a', 'b', 'c'];
  assert.deepEqual(reorderListItem(items, 2, 1), ['a', 'c', 'b']);
  assert.deepEqual(reorderListItem(items, 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(reorderListItem(items, 0, -1), ['a', 'b', 'c']);
  assert.deepEqual(items, ['a', 'b', 'c']);
});


