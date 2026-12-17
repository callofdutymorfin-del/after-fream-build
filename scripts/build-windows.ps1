# AFTER FREAM — Local Windows Build Script (Visual Studio / MSVC Build Tools)
# No VS Code required. Run from PowerShell on Windows 10/11 (x64).

$ErrorActionPreference = "Stop"

Write-Host "==========================================================" -ForegroundColor Magenta
Write-Host "  AFTER FREAM — Windows Native Build (MSVC + Tauri 2)     " -ForegroundColor Magenta
Write-Host "==========================================================" -ForegroundColor Magenta

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

function Require-Command($cmd, $hint) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    throw "Required tool '$cmd' was not found in PATH. $hint"
  }
}

Require-Command "node" "Install Node.js 20 LTS from https://nodejs.org/"
Require-Command "npm" "Install Node.js 20 LTS from https://nodejs.org/"
Require-Command "cargo" "Install Rust (MSVC toolchain) via https://rustup.rs/"
Require-Command "cmake" "Install CMake or Visual Studio 2022 Desktop Development with C++ workload."

Write-Host "`n[1/7] Installing frontend packages..." -ForegroundColor Cyan
if (Test-Path "package-lock.json") {
  npm ci
} else {
  npm install
}

Write-Host "`n[2/7] Generating official AF icons via Tauri 2 CLI..." -ForegroundColor Cyan
npx --yes @tauri-apps/cli@2 icon src/assets/af-logo.svg

Write-Host "`n[3/7] Compiling C++ Native Backbuffer Hook DLL (Release x64)..." -ForegroundColor Cyan
cmake -S src-tauri/native-hook -B src-tauri/native-hook/build -A x64
cmake --build src-tauri/native-hook/build --config Release
New-Item -ItemType Directory -Force -Path src-tauri/resources | Out-Null
$dll = Get-ChildItem -Path src-tauri/native-hook/build -Recurse -Filter "native-hook.dll" | Select-Object -First 1
if (-not $dll) {
  throw "Compiled native-hook.dll not found under src-tauri/native-hook/build"
}
Copy-Item -Path $dll.FullName -Destination "src-tauri/resources/native-hook.dll" -Force

Write-Host "`n[4/7] Ensuring static FFmpeg & FFprobe Windows sidecars..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path src-tauri/binaries | Out-Null
$ffmpegDest = "src-tauri/binaries/ffmpeg-x86_64-pc-windows-msvc.exe"
$ffprobeDest = "src-tauri/binaries/ffprobe-x86_64-pc-windows-msvc.exe"
if (-not (Test-Path $ffmpegDest) -or -not (Test-Path $ffprobeDest)) {
  $zipPath = Join-Path $env:TEMP "after-fream-ffmpeg-win64.zip"
  $extractDir = Join-Path $env:TEMP "after-fream-ffmpeg-extract"
  $url = "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip"
  Write-Host "Downloading static FFmpeg x64 from BtbN releases..."
  Invoke-WebRequest -Uri $url -OutFile $zipPath -UseBasicParsing
  if (Test-Path $extractDir) { Remove-Item $extractDir -Recurse -Force }
  Expand-Archive -Path $zipPath -DestinationPath $extractDir -Force
  $ffmpegExe = Get-ChildItem -Path $extractDir -Recurse -Filter "ffmpeg.exe" | Select-Object -First 1
  $ffprobeExe = Get-ChildItem -Path $extractDir -Recurse -Filter "ffprobe.exe" | Select-Object -First 1
  Copy-Item -Path $ffmpegExe.FullName -Destination $ffmpegDest -Force
  Copy-Item -Path $ffprobeExe.FullName -Destination $ffprobeDest -Force
  Remove-Item $zipPath -Force
  Remove-Item $extractDir -Recurse -Force
}

Write-Host "`n[5/7] Running pre-package project verification, TypeScript & Vite build..." -ForegroundColor Cyan
node scripts/verify-project.mjs
npx tsc --noEmit
npm run build

Write-Host "`n[6/7] Verifying Rust crate via cargo check..." -ForegroundColor Cyan
Push-Location src-tauri
cargo check
Pop-Location

Write-Host "`n[7/7] Building production Windows installers (NSIS .exe & WiX .msi)..." -ForegroundColor Cyan
npx --yes @tauri-apps/cli@2 build --bundles nsis,msi

Write-Host "`nBuild complete! Installers generated at:" -ForegroundColor Green
Get-ChildItem -Path "src-tauri/target/release/bundle/nsis/*.exe","src-tauri/target/release/bundle/msi/*.msi" -ErrorAction SilentlyContinue | ForEach-Object {
  Write-Host "  -> $($_.FullName)" -ForegroundColor Green
}
