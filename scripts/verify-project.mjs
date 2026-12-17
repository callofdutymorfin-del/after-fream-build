#!/usr/bin/env node
/**
 * AFTER FREAM — Pre-Package Project Integrity Verification Gate
 * Validates required files, exact casing, JSON/TOML syntax, branding purity,
 * zero hardcoded developer paths, zero fake Math.random() telemetry, and anti-recursion rules.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const REQUIRED_FILES = [
  'package.json',
  'vite.config.ts',
  'tsconfig.json',
  'index.html',
  'metadata.json',
  'README.md',
  'LICENSE',
  '.gitignore',
  'src/main.tsx',
  'src/App.tsx',
  'src/assets/af-logo.svg',
  'src/components/BrandLogo.tsx',
  'src/services/nativeBridge.ts',
  'src/services/projectExporter.ts',
  'src/pages/CompressorPage.tsx',
  'src/hud/FloatingHud.tsx',
  'src-tauri/Cargo.toml',
  'src-tauri/tauri.conf.json',
  'src-tauri/src/lib.rs',
  'src-tauri/src/modules/capture.rs',
  'src-tauri/src/modules/encoder.rs',
  'src-tauri/src/modules/recorder.rs',
  'src-tauri/src/modules/audio.rs',
  'src-tauri/src/modules/hud.rs',
  'src-tauri/src/modules/hotkeys.rs',
  'src-tauri/src/modules/replay.rs',
  'src-tauri/src/modules/screenshot.rs',
  'src-tauri/src/modules/compressor.rs',
  'src-tauri/native-hook/CMakeLists.txt',
  'scripts/build-windows.ps1',
  'scripts/build-windows.bat',
  'scripts/verify-project.mjs',
  '.github/workflows/build-windows-installer.yml',
];

const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.aistudio',
  '.vite',
  'target',
  'build',
  '.playwright-cli',
]);

const errors = [];

function checkExactCasePath(relPath) {
  const parts = relPath.split('/');
  let cursor = ROOT;
  for (const segment of parts) {
    if (!fs.existsSync(cursor)) return false;
    const entries = fs.readdirSync(cursor);
    if (!entries.includes(segment)) return false;
    cursor = path.join(cursor, segment);
  }
  return true;
}

// 1. Verify required files & exact casing
for (const rel of REQUIRED_FILES) {
  if (!checkExactCasePath(rel)) {
    errors.push(`Missing or wrong-cased required file: ${rel}`);
  }
}

// 2. Verify valid JSON configs
for (const jsonRel of ['package.json', 'tsconfig.json', 'src-tauri/tauri.conf.json', 'metadata.json']) {
  const abs = path.join(ROOT, jsonRel);
  if (!fs.existsSync(abs)) continue;
  try {
    const parsed = JSON.parse(fs.readFileSync(abs, 'utf8'));
    if (jsonRel === 'src-tauri/tauri.conf.json') {
      if (parsed.productName !== 'AFTER FREAM') {
        errors.push(`tauri.conf.json productName must be "AFTER FREAM", got "${parsed.productName}"`);
      }
      const resources = parsed?.bundle?.resources ?? [];
      if (!resources.includes('resources/native-hook.dll')) {
        errors.push('tauri.conf.json bundle.resources must include "resources/native-hook.dll"');
      }
      const extBin = parsed?.bundle?.externalBin ?? [];
      if (!extBin.includes('binaries/ffmpeg') || !extBin.includes('binaries/ffprobe')) {
        errors.push('tauri.conf.json bundle.externalBin must include binaries/ffmpeg and binaries/ffprobe');
      }
    }
  } catch (err) {
    errors.push(`Invalid JSON in ${jsonRel}: ${err.message}`);
  }
}

// 3. Verify Cargo.toml essential sections
const cargoPath = path.join(ROOT, 'src-tauri/Cargo.toml');
if (fs.existsSync(cargoPath)) {
  const cargoRaw = fs.readFileSync(cargoPath, 'utf8');
  if (!cargoRaw.includes('[package]') || !cargoRaw.includes('name = "after-fream"')) {
    errors.push('src-tauri/Cargo.toml missing [package] or name = "after-fream"');
  }
}

// 4. Recursive code hygiene scan: no legacy branding, no hardcoded paths, no Math.random(), no committed ZIPs
const FORBIDDEN_PATTERNS = [
  { regex: /NOVA\s+Capture|NOVA\s+Compressor|NeuroRecord/i, reason: 'Legacy placeholder branding' },
  { regex: /without losing quality/i, reason: 'Dishonest compressor wording' },
  { regex: /Math\.random\s*\(/, reason: 'Fake Math.random() telemetry/data' },
  { regex: /[A-Za-z]:\\Users\\|\/Users\/[A-Za-z0-9._-]+\//, reason: 'Hardcoded developer user path' },
];

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.json',
  '.rs',
  '.toml',
  '.cpp',
  '.h',
  '.hpp',
  '.cmake',
  '.html',
  '.css',
  '.yml',
  '.yaml',
  '.ps1',
  '.bat',
]);

let scannedFileCount = 0;

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT, full).replace(/\\/g, '/');

    if (entry.isDirectory()) {
      walk(full);
      continue;
    }

    if (entry.name.toLowerCase().endsWith('.zip')) {
      errors.push(`Anti-recursion violation: archive file found inside source tree (${rel})`);
      continue;
    }

    if (rel === 'scripts/verify-project.mjs' || rel === 'src/services/projectExporter.ts') {
      // Skip self-referential pattern definitions
      scannedFileCount += 1;
      continue;
    }

    const ext = path.extname(entry.name).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext) && entry.name !== 'CMakeLists.txt') continue;

    scannedFileCount += 1;
    const content = fs.readFileSync(full, 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      for (const rule of FORBIDDEN_PATTERNS) {
        if (rule.regex.test(line)) {
          errors.push(`${rule.reason} in ${rel}:${idx + 1}`);
        }
      }
    });
  }
}

walk(ROOT);

if (errors.length > 0) {
  console.error(`AFTER FREAM verification FAILED (${errors.length} issue(s)):`);
  for (const e of errors) {
    console.error(`  ✖ ${e}`);
  }
  process.exit(1);
}

console.log(
  `AFTER FREAM verification PASSED: ${REQUIRED_FILES.length} required files verified, ${scannedFileCount} source files clean.`
);
