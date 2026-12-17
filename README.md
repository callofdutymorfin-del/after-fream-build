# AFTER FREAM

**Record · Replay · Share**

AFTER FREAM is a high-performance Windows desktop game and screen capture suite built with **React + TypeScript + Tailwind CSS** paired with a native **Tauri 2 (Rust + Win32/WinRT + C++ Backbuffer Hook DLL + bundled FFmpeg/FFprobe sidecars)** backend.

---

## Architecture Overview (13 Modular Layers)

| Layer | Implementation | Responsibility |
| --- | --- | --- |
| 1. UI & Design System | `src/components/`, `src/pages/`, `src/hud/` | Single-window dark cosmic glass desktop shell, bilingual **EN / FA (RTL)**, 8-state Dynamic Island HUD |
| 2. Application Logic | `src/utils/appLogic.ts`, `src/services/` | Deterministic state transitions, dual-mode IPC bridge, 14-scenario localized error taxonomy |
| 3. Capture Isolation | `src-tauri/src/modules/capture.rs`, `src-tauri/native-hook/` | Strict Zero-Leak Game Capture (WGC per-window + C++ DXGI/Vulkan backbuffer hook DLL), Desktop, Window, Region |
| 4. Game Detection | `src-tauri/src/modules/game_detector.rs` | Live Win32 process & graphics module enumeration (DX11/DX12/Vulkan/OpenGL) |
| 5. Hardware Encoding | `src-tauri/src/modules/encoder.rs` | Live DXGI + FFmpeg probing for NVIDIA NVENC, Intel Quick Sync (QSV), AMD AMF, and software fallbacks |
| 6. Recording Pipeline | `src-tauri/src/modules/recorder.rs` | Off-UI-thread async writer queue, Pause/Resume PTS continuity, crash-safe MKV clusters & fragmented MP4 recovery |
| 7. Multi-Track Audio | `src-tauri/src/modules/audio.rs` | WASAPI loopback & microphone enumeration, Track 1 System, Track 2 Mic, optional Track 3 Mixed, throttled ~25Hz real metering |
| 8. Dynamic Island HUD | `src-tauri/src/modules/hud.rs`, `src/hud/FloatingHud.tsx` | Separate borderless always-on-top transparent window with Win32 `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` |
| 9. Global Shortcuts | `src-tauri/src/modules/hotkeys.rs` | System-wide hotkeys (`F9`, `F10`, `F11`, `F8`, `Ctrl + F9`) with conflict detection & UIPI elevation guidance |
| 10. Instant Replay | `src-tauri/src/modules/replay.rs` | GOP-aligned circular ring buffer (RAM or Temp-Disk with strict caps, Match Recording Stream or Independent Profile) |
| 11. Screenshot System | `src-tauri/src/modules/screenshot.rs` | Direct source-isolated screenshots (`PNG` / `JPEG` / `WebP`, quality `1–100`, auto naming, auto clipboard copy) |
| 12. Video Compressor | `src-tauri/src/modules/compressor.rs`, `src/pages/CompressorPage.tsx` | Honest 3-mode FFmpeg/FFprobe engine (Lossless, Visually Lossless, Smart), Before/After split preview, non-overwrite batch queue |
| 13. Config, Telemetry & OS | `src-tauri/src/config.rs`, `telemetry.rs`, `tray.rs`, `window_mgr.rs` | Atomic JSON persistence in `%APPDATA%/AFTER FREAM/`, real OS sensors, system tray, single-instance guard |

---

## Automated Windows Installer Build (GitHub Actions — Recommended)

You do **not** need to install Rust, CMake, or Visual Studio locally to produce signed-structure Windows installers.

1. Click **`Download Project ZIP`** next to the **`Web Preview`** pill in the top bar to download **`AFTER-FREAM-complete-project.zip`** and unzip it.
2. Initialize a Git repository and push to GitHub (`main` branch or tag `v1.0.0`).
3. GitHub Actions automatically runs **`.github/workflows/build-windows-installer.yml`** on `windows-latest`, which:
   - Generates multi-resolution official `AF` icons (`32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.png`, `icon.ico`) via Tauri 2 CLI (`npx @tauri-apps/cli@2 icon src/assets/af-logo.svg`).
   - Compiles `src-tauri/native-hook/` with **CMake + MSVC (Release x64)** and stages `src-tauri/resources/native-hook.dll`.
   - Downloads static Windows x64 `ffmpeg.exe` & `ffprobe.exe` into Tauri's target-triple sidecar paths (`src-tauri/binaries/*-x86_64-pc-windows-msvc.exe`).
   - Runs all validation gates (`node scripts/verify-project.mjs`, `npx tsc --noEmit`, `npm run build`, `cargo check`).
   - Builds both **NSIS (`.exe`)** and **WiX (`.msi`)** per-user Windows installers with embedded WebView2 bootstrapper.
   - Uploads installers to **GitHub Actions Artifacts** and attaches them to **GitHub Releases** on `v*` tags.

---

## Local Windows Build (Visual Studio / MSVC Build Tools — No VS Code Required)

### Prerequisites
- **Windows 10 (2004+) or Windows 11 (x64)**
- **Node.js 20 LTS** (`https://nodejs.org/`)
- **Rust stable (`x86_64-pc-windows-msvc`)** via `rustup` (`https://rustup.rs/`)
- **Visual Studio 2022** or **Visual Studio 2022 Build Tools** with the **Desktop development with C++** workload (includes MSVC + CMake + Windows 10/11 SDK)

### One-Command Build
Double-click **`scripts\build-windows.bat`** or run from PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-windows.ps1
```

Compiled installers will be written to:
- `src-tauri\target\release\bundle\nsis\AFTER FREAM_1.0.0_x64-setup.exe`
- `src-tauri\target\release\bundle\msi\AFTER FREAM_1.0.0_x64_en-US.msi`

---

## Strict Zero-Leak Game Capture Technical Notes

- **Zero Silent Desktop Fallback**: While **Strict Isolation Lock (Zero-Leak)** is enabled (default `ON`), AFTER FREAM will **never** silently fall back to Desktop Duplication or BitBlt full-monitor capture if a game target cannot be attached. Instead, it reports the exact reason (`GAME_CAPTURE_UNAVAILABLE` / `UNSUPPORTED_RENDERING_API`) and offers an explicit action to switch mode.
- **Capture-Excluded Dynamic Island HUD**: The separate `hud` Tauri window applies Win32 `SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE)` (`0x00000011`) immediately upon creation so floating controls never bleed into captured frames on Windows 10 2004+ / Windows 11. Older OS builds report honestly in the HUD drawer.
- **Anti-Cheat Honesty**: Kernel-mode anti-cheat games may block internal graphics hooks. AFTER FREAM defaults to external **WGC Per-Window (`CreateForWindow`)** isolation first, preserving stability and anti-cheat safety.

---

## Expanded Windows QA Testing Checklist

> **Mandatory Verification Rule:** Always play back and inspect **actual recorded video files and saved images** in a media player (e.g., VLC / MPV) — never rely solely on UI status indicators.

### 1. Game Capture Matrix (Inspect Actual Output Video Files)
- [ ] **DirectX 11** game: test **Borderless Fullscreen**, **Windowed**, and **Exclusive Fullscreen** — confirm crisp motion, clean frame pacing, and zero black frames in output video.
- [ ] **DirectX 12** game: test **Borderless Fullscreen**, **Windowed**, and **Exclusive Fullscreen** — confirm isolated frame capture without stutter.
- [ ] **Vulkan** game: test **Borderless Fullscreen** and **Windowed** — verify frame delivery and color accuracy.
- [ ] **OpenGL** game: verify isolated capture or honest compatibility badge when unsupported.
- [ ] **Resolutions**: record and inspect actual files at **720p**, **1080p**, **1440p**, and **4K**.
- [ ] **Refresh Rates & FPS**: record and inspect actual files at **60Hz**, **120Hz**, **144Hz**, **165Hz**, and **240Hz** (confirm actual media file FPS via `ffprobe` / MediaInfo).
- [ ] **Zero-Leak & Zero-Overlay Verification**: drag a browser window, Discord overlay, and the AFTER FREAM Floating HUD directly over the active game during recording — play back the recorded video and verify **zero external windows and zero HUD frames** appear in the output.
- [ ] **Anti-Cheat Titles**: launch a kernel anti-cheat game with Strict Isolation Lock ON — confirm WGC Per-Window attaches cleanly or displays an honest `Capture Unavailable` notice with zero silent desktop bleed.

### 2. Desktop, Window, Region, Pause/Resume, Multi-Track Audio & Crash Recovery
- [ ] **Desktop Capture**: multi-monitor switch + toggle Mouse Cursor ON/OFF and verify in playback.
- [ ] **Window Capture**: move/resize/minimize target window; verify auto-recovery when restored.
- [ ] **Region Capture**: select custom `16:9` and `16:10` regions; verify exact pixel dimensions of output file.
- [ ] **Pause & Resume**: pause mid-recording for 10+ seconds, resume, stop — verify continuous PTS timestamps and zero A/V lip-sync drift in playback.
- [ ] **Independent Multi-Track Audio**: open recorded MKV/MP4 in VLC or a video editor — verify Track 1 (System Audio only), Track 2 (Microphone only), and optional Track 3 (Mixed) when enabled; verify recording succeeds with Microphone disabled/unplugged.
- [ ] **Crash Recovery**: force-terminate `after-fream.exe` during an active fragmented MP4 / MKV recording → relaunch app → click **Recover Recording** in startup dialog → verify recovered video plays cleanly end-to-end.

### 3. Dedicated Screenshots
- [ ] Capture screenshots in **Game**, **Desktop**, **Window**, and **Region** modes.
- [ ] Verify **`PNG`**, **`JPEG`** (quality 1–100), and **`WebP`** (quality 1–100) outputs open cleanly and match `AFTER_FREAM_YYYY-MM-DD_HH-MM-SS_<Source>.<ext>`.
- [ ] Verify **Auto Copy to Clipboard** pastes the captured image immediately into Paint / Discord / Slack.

### 4. Instant Replay Circular Ring Buffer
- [ ] Test **RAM** mode with explicit Memory Cap and **Temp Disk** mode with explicit Disk Cap.
- [ ] Test **Match Recording Stream** (zero extra encoder overhead) vs **Independent Replay Profile** (confirm GPU load advisory).
- [ ] Trigger `Save Replay` via hotkey (`F11`), Home button, and Floating HUD — verify actual saved clip duration (`15s`/`30s`/`60s`/`90s`/`120s`/Custom) and immediate playback with zero dropped frames during flush.

### 5. Video Compressor, Before/After Preview & Batch Queue
- [ ] **Lossless Mode**: verify mathematically lossless playback and confirm UI honestly warns that output file size may equal or exceed original.
- [ ] **Visually Lossless Mode**: inspect compressed output side-by-side in Before/After split slider and verify smaller output size with preserved visual fidelity.
- [ ] **Smart Compression**: confirm `ffprobe` metadata readout, realistic size estimate, and optimal codec selection (`H.265` / `AV1` / `H.264`).
- [ ] **Non-Overwrite Protection**: verify original source video is untouched and output writes to `<name>_compressed.<ext>`.
- [ ] **Batch Queue & Cancellation**: queue 3+ videos, reorder queued items, cancel active job mid-encode (verify FFmpeg terminates cleanly and partial `.af_part` temp file is deleted), and test Retry on a simulated failure.

### 6. Real Hardware Telemetry & Long-Session Stability
- [ ] Compare AFTER FREAM **CPU**, **GPU**, **GPU Encoder**, **RAM**, and **VRAM** readings against Windows Task Manager while idle and during 1080p60/4K60 recording.
- [ ] Run a **30–60 minute** continuous recording + replay buffer session — monitor RAM footprint for leaks, verify dropped frames stay near `0.0%`, and verify final output playback.

### 7. Clean Windows Installation & Lifecycle
- [ ] Run `AFTER FREAM_1.0.0_x64-setup.exe` (NSIS) and `.msi` (WiX) on a clean Windows 10/11 account **without** Node.js, Rust, or Visual Studio installed.
- [ ] Verify per-user install (no unnecessary UAC admin prompt), automatic WebView2 bootstrapper behavior if missing, official `AF` icon on Start Menu, Desktop shortcut, Taskbar, and System Tray.
- [ ] Complete the 6-step First-Run Wizard, test **English (LTR) ↔ Persian / فارسی (RTL)** live switching, test missing/unwritable output folder error recovery, and verify clean **Uninstall** removes app files without deleting user recordings in `Videos\AFTER FREAM`.
