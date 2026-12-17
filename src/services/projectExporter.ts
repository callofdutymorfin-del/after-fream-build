import JSZip from 'jszip';

export interface ExportSourceEntry {
  path: string;
  encoding: 'utf8' | 'base64';
  content: string;
}

export interface ExportChecklistItem {
  path: string;
  label: string;
  present: boolean;
}

export interface ExportVerificationSummary {
  totalFiles: number;
  checklist: ExportChecklistItem[];
  allRequiredPresent: boolean;
  excludedViolations: string[];
}

export interface BuiltSourceArchive {
  fileName: string;
  blob: Blob;
  sizeBytes: number;
  fileCount: number;
}

export const REQUIRED_EXPORT_FILES: Array<{ path: string; label: string }> = [
  { path: 'package.json', label: 'Frontend Package Manifest (package.json)' },
  { path: 'vite.config.ts', label: 'Vite Build Configuration (vite.config.ts)' },
  { path: 'src/assets/af-logo.svg', label: 'Official AF Master Vector Logo (1024×1024)' },
  { path: 'src-tauri/Cargo.toml', label: 'Tauri 2 Rust Backend Manifest (Cargo.toml)' },
  { path: 'src-tauri/tauri.conf.json', label: 'Tauri 2 Windows Installer Config (tauri.conf.json)' },
  { path: 'src-tauri/native-hook/CMakeLists.txt', label: 'Native C++ Hook DLL Project (CMakeLists.txt)' },
  {
    path: '.github/workflows/build-windows-installer.yml',
    label: 'GitHub Actions Windows CI/CD Workflow',
  },
  { path: 'scripts/build-windows.ps1', label: 'Local MSVC PowerShell Build Script' },
  { path: 'scripts/build-windows.bat', label: 'Local MSVC Batch Launcher' },
  { path: 'scripts/verify-project.mjs', label: 'Pre-Package Verification Gate Script' },
  { path: 'README.md', label: 'Documentation & Full Windows QA Matrix' },
  { path: 'LICENSE', label: 'License & Third-Party Notices' },
  { path: '.gitignore', label: 'Clean Git Ignore Rules' },
];

/**
 * Anti-recursion & build-hygiene path filter.
 * Guarantees generated ZIPs never include node_modules, dist, Rust target,
 * compiled .exe/.dll binaries, secrets (.env), logs, or nested .zip archives.
 */
export function isExcludedArchivePath(rawPath: string): boolean {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
  if (!normalized) return true;

  const excludedPrefixes = [
    'node_modules/',
    'dist/',
    '.git/',
    '.aistudio/',
    '.vite/',
    '.cache/',
    '.playwright-cli/',
    'src-tauri/target/',
    'src-tauri/native-hook/build/',
    'src-tauri/binaries/',
    'src-tauri/resources/',
    'release/',
  ];
  if (excludedPrefixes.some((prefix) => normalized.startsWith(prefix))) {
    return true;
  }

  const baseName = normalized.split('/').pop() ?? '';
  if (baseName === '.env' || baseName.startsWith('.env.local')) {
    return true;
  }

  const excludedExts = ['.zip', '.exe', '.dll', '.log', '.tmp'];
  if (excludedExts.some((ext) => baseName.endsWith(ext))) {
    return true;
  }

  return false;
}

export function verifyExportManifest(entries: ExportSourceEntry[]): ExportVerificationSummary {
  const cleanEntries = entries.filter((e) => !isExcludedArchivePath(e.path));
  const violations = entries
    .filter((e) => isExcludedArchivePath(e.path))
    .map((e) => e.path);

  const pathSet = new Set(cleanEntries.map((e) => e.path));
  const checklist: ExportChecklistItem[] = REQUIRED_EXPORT_FILES.map((req) => ({
    path: req.path,
    label: req.label,
    present: pathSet.has(req.path),
  }));

  return {
    totalFiles: cleanEntries.length,
    checklist,
    allRequiredPresent: checklist.every((item) => item.present),
    excludedViolations: violations,
  };
}

/**
 * Lazily loads all clean source files from the Vite virtual bundle.
 */
export async function loadProjectSourceFiles(): Promise<ExportSourceEntry[]> {
  const mod = await import('virtual:after-fream-source-manifest');
  return mod.PROJECT_SOURCE_FILES.filter((entry) => !isExcludedArchivePath(entry.path));
}

/**
 * Builds ONE single complete, non-recursive `AFTER-FREAM-complete-project.zip`
 * purely in browser memory. Never persists the archive inside the source tree.
 */
export async function buildProjectSourceZip(
  entries: ExportSourceEntry[]
): Promise<BuiltSourceArchive> {
  const zip = new JSZip();
  const rootFolder = zip.folder('AFTER-FREAM');
  let includedCount = 0;

  for (const entry of entries) {
    if (isExcludedArchivePath(entry.path)) continue;
    if (!rootFolder) continue;
    if (entry.encoding === 'base64') {
      rootFolder.file(entry.path, entry.content, { base64: true });
    } else {
      rootFolder.file(entry.path, entry.content);
    }
    includedCount += 1;
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  return {
    fileName: 'AFTER-FREAM-complete-project.zip',
    blob,
    sizeBytes: blob.size,
    fileCount: includedCount,
  };
}

export function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadSingleSourceFile(
  entries: ExportSourceEntry[],
  relativePath: string,
  downloadName: string
): boolean {
  const found = entries.find((e) => e.path === relativePath);
  if (!found) return false;
  const blob = new Blob([found.content], { type: 'text/plain;charset=utf-8' });
  triggerBrowserDownload(blob, downloadName);
  return true;
}
