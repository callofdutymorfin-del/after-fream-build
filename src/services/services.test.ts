import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_APP_ERROR_CODES,
  getLocalizedAppError,
  normalizeRuntimeError,
} from './errorHandler';
import { getBridgeEnvironment, isTauriNativeRuntime, nativeBridge } from './nativeBridge';
import { mergeWithDefaults } from './configStore';
import {
  buildProjectSourceZip,
  isExcludedArchivePath,
  REQUIRED_EXPORT_FILES,
  verifyExportManifest,
} from './projectExporter';

test('errorHandler provides complete English and Persian translations with recovery actions for all 14 error codes', () => {
  assert.equal(ALL_APP_ERROR_CODES.length, 14);
  for (const code of ALL_APP_ERROR_CODES) {
    const enErr = getLocalizedAppError(code, 'en');
    const faErr = getLocalizedAppError(code, 'fa');
    assert.ok(enErr.title.length > 0, `Missing EN title for ${code}`);
    assert.ok(enErr.message.length > 0, `Missing EN message for ${code}`);
    assert.ok(enErr.recoveryHint.length > 0, `Missing EN recoveryHint for ${code}`);
    assert.ok(enErr.actionLabel.length > 0, `Missing EN actionLabel for ${code}`);
    assert.ok(faErr.title.length > 0, `Missing FA title for ${code}`);
    assert.ok(faErr.message.length > 0, `Missing FA message for ${code}`);
    assert.ok(faErr.recoveryHint.length > 0, `Missing FA recoveryHint for ${code}`);
    assert.ok(faErr.actionLabel.length > 0, `Missing FA actionLabel for ${code}`);
  }
});

test('normalizeRuntimeError maps Rust error strings and Error objects cleanly', () => {
  const strictBlock = normalizeRuntimeError('GAME_CAPTURE_UNAVAILABLE', 'en');
  assert.equal(strictBlock.code, 'GAME_CAPTURE_UNAVAILABLE');
  assert.equal(strictBlock.actionId, 'switch-borderless-or-desktop');

  const ffmpegMissing = normalizeRuntimeError(
    { message: 'Sidecar MISSING_FFMPEG_BINARY in resources' },
    'fa'
  );
  assert.equal(ffmpegMissing.code, 'MISSING_FFMPEG_BINARY');
  assert.ok(ffmpegMissing.title.includes('FFmpeg'));
});

test('nativeBridge detects Tauri runtime accurately and returns honest idle values in web preview', async () => {
  assert.equal(isTauriNativeRuntime(undefined), false);
  assert.equal(getBridgeEnvironment(undefined), 'web-preview');
  assert.equal(isTauriNativeRuntime({ __TAURI_INTERNALS__: {} }), true);
  assert.equal(getBridgeEnvironment({ __TAURI_INTERNALS__: {} }), 'windows-native');

  const storage = await nativeBridge.getStorageReadout('Videos/AFTER FREAM');
  assert.deepEqual(storage, { freeBytes: null, totalBytes: null, driveLabel: null });

  const telemetry = await nativeBridge.getTelemetrySnapshot();
  assert.equal(telemetry, null);

  const leak = await nativeBridge.runIsolationLeakTest('auto-isolated', true);
  assert.equal(leak.backendUsed, 'web-preview');
  assert.equal(leak.passed, true);
});

test('configStore mergeWithDefaults preserves partial saved settings without losing defaults', () => {
  const merged = mergeWithDefaults({
    language: 'fa',
    advanced: {
      gameCaptureMethod: 'wgc-per-window',
      strictIsolationLock: true,
      captureCursor: false,
      autoGameDetection: true,
      rememberedGames: ['cyber.exe'],
      crashRecoveryEnabled: true,
      verboseDiagnostics: false,
    },
  });
  assert.equal(merged.language, 'fa');
  assert.equal(merged.advanced.captureCursor, false);
  assert.equal(merged.video.preset, 'balanced');
  assert.equal(merged.shortcuts.length, 5);
});

test('projectExporter strictly enforces anti-recursion & build-hygiene exclusions and builds valid in-memory ZIP', async () => {
  // Forbidden paths MUST be excluded
  assert.equal(isExcludedArchivePath('node_modules/react/index.js'), true);
  assert.equal(isExcludedArchivePath('dist/index.html'), true);
  assert.equal(isExcludedArchivePath('src-tauri/target/release/after-fream.exe'), true);
  assert.equal(isExcludedArchivePath('src-tauri/binaries/ffmpeg-x86_64-pc-windows-msvc.exe'), true);
  assert.equal(isExcludedArchivePath('src-tauri/resources/native-hook.dll'), true);
  assert.equal(isExcludedArchivePath('AFTER-FREAM-complete-project.zip'), true);
  assert.equal(isExcludedArchivePath('.aistudio/artifacts/test.png'), true);
  assert.equal(isExcludedArchivePath('.cache/temp.bin'), true);
  assert.equal(isExcludedArchivePath('.env'), true);
  assert.equal(isExcludedArchivePath('debug.log'), true);

  // Clean project files MUST be allowed
  assert.equal(isExcludedArchivePath('package.json'), false);
  assert.equal(isExcludedArchivePath('.github/workflows/build-windows-installer.yml'), false);
  assert.equal(isExcludedArchivePath('src-tauri/native-hook/CMakeLists.txt'), false);
  assert.equal(isExcludedArchivePath('scripts/build-windows.ps1'), false);

  const syntheticEntries = [
    ...REQUIRED_EXPORT_FILES.map((f) => ({
      path: f.path,
      encoding: 'utf8' as const,
      content: `// ${f.path}`,
    })),
    { path: 'AFTER-FREAM-complete-project.zip', encoding: 'utf8' as const, content: 'forbidden' },
  ];

  const summary = verifyExportManifest(syntheticEntries);
  assert.equal(summary.allRequiredPresent, true);
  assert.equal(summary.totalFiles, REQUIRED_EXPORT_FILES.length);
  assert.deepEqual(summary.excludedViolations, ['AFTER-FREAM-complete-project.zip']);

  const built = await buildProjectSourceZip(syntheticEntries);
  assert.equal(built.fileName, 'AFTER-FREAM-complete-project.zip');
  assert.equal(built.fileCount, REQUIRED_EXPORT_FILES.length);
  assert.ok(built.sizeBytes > 100, 'Expected non-empty compressed ZIP blob');
});

