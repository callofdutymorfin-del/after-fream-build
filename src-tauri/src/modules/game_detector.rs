use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::RwLock;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectedGameInfo {
    pub id: String,
    pub title: String,
    pub executable: String,
    pub process_id: u32,
    pub hwnd: isize,
    pub graphics_api: String,
    pub display_mode: String,
    pub compatibility: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveGameSessionPayload {
    pub title: Option<String>,
    pub executable: Option<String>,
    pub process_id: Option<u32>,
    pub hwnd: Option<isize>,
    pub graphics_api: String,
    pub display_mode: String,
    pub cover_url: Option<String>,
    pub compatibility: String,
    pub compatibility_label: String,
}

/// Lightweight 2-second background scanner that detects active 3D games, their loaded
/// graphics API (DX11/DX12/Vulkan/OpenGL), display mode (Borderless/Windowed/Exclusive Fullscreen),
/// and honest 4-state compatibility (`supported`, `limited`, `unsupported`, `unavailable`).
pub struct GameDetector {
    detected: RwLock<Vec<DetectedGameInfo>>,
    remembered_executables: RwLock<HashSet<String>>,
}

impl GameDetector {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            detected: RwLock::new(Vec::new()),
            remembered_executables: RwLock::new(HashSet::new()),
        })
    }

    pub async fn list_detected_games(&self) -> Vec<DetectedGameInfo> {
        self.detected.read().await.clone()
    }

    pub async fn remember_executable(&self, exe: String) {
        self.remembered_executables
            .write()
            .await
            .insert(exe.to_ascii_lowercase());
    }

    /// Spawns a lightweight 2000ms background scan emitting `game-detected` and `game-closed`.
    pub fn spawn_background_scanner(self: Arc<Self>, app: AppHandle) {
        tauri::async_runtime::spawn(async move {
            let mut last_active_pid: Option<u32> = None;

            loop {
                tokio::time::sleep(Duration::from_millis(2000)).await;
                let remembered = self.remembered_executables.read().await.clone();
                let games = scan_active_3d_games(&remembered);
                let primary = games.first().cloned();
                *self.detected.write().await = games;

                match primary {
                    Some(game) => {
                        if last_active_pid != Some(game.process_id) {
                            last_active_pid = Some(game.process_id);
                            let payload = ActiveGameSessionPayload {
                                title: Some(game.title.clone()),
                                executable: Some(game.executable.clone()),
                                process_id: Some(game.process_id),
                                hwnd: Some(game.hwnd),
                                graphics_api: game.graphics_api.clone(),
                                display_mode: game.display_mode.clone(),
                                cover_url: None,
                                compatibility: match game.compatibility.as_str() {
                                    "supported" => "ready".to_string(),
                                    "limited" => "warning".to_string(),
                                    _ => "unsupported".to_string(),
                                },
                                compatibility_label: game.compatibility.clone(),
                            };
                            let _ = app.emit("game-detected", &payload);
                        }
                    }
                    None => {
                        if last_active_pid.is_some() {
                            last_active_pid = None;
                            let _ = app.emit("game-closed", ());
                        }
                    }
                }
            }
        });
    }
}

/// Evaluates honest 4-state compatibility from graphics API + display mode + anti-cheat status.
pub fn classify_game_compatibility(
    graphics_api: &str,
    display_mode: &str,
    has_kernel_anticheat: bool,
) -> &'static str {
    if display_mode == "Exclusive Fullscreen" && has_kernel_anticheat {
        return "unavailable";
    }
    if display_mode == "Exclusive Fullscreen" {
        return "limited";
    }
    match graphics_api {
        "DX11" | "DX12" | "Vulkan" | "OpenGL" => "supported",
        _ => "unsupported",
    }
}

fn scan_active_3d_games(remembered: &HashSet<String>) -> Vec<DetectedGameInfo> {
    #[cfg(target_os = "windows")]
    {
        use std::ffi::OsString;
        use std::os::windows::ffi::OsStringExt;
        use windows::Win32::Foundation::{CloseHandle, RECT};
        use windows::Win32::System::Diagnostics::ToolHelp::{
            CreateToolhelp32Snapshot, Module32FirstW, Module32NextW, MODULEENTRY32W,
            TH32CS_SNAPMODULE, TH32CS_SNAPMODULE32,
        };
        use windows::Win32::UI::WindowsAndMessaging::{
            GetForegroundWindow, GetSystemMetrics, GetWindowLongW, GetWindowRect,
            GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId, GWL_STYLE,
            SM_CXSCREEN, SM_CYSCREEN, WS_CAPTION,
        };

        let fg = unsafe { GetForegroundWindow() };
        if fg.0.is_null() {
            return Vec::new();
        }

        let mut pid: u32 = 0;
        unsafe { GetWindowThreadProcessId(fg, Some(&mut pid)) };
        if pid == 0 || pid == std::process::id() {
            return Vec::new();
        }

        let len = unsafe { GetWindowTextLengthW(fg) };
        if len <= 0 {
            return Vec::new();
        }
        let mut buf = vec![0u16; (len + 1) as usize];
        let copied = unsafe { GetWindowTextW(fg, &mut buf) };
        let title = String::from_utf16_lossy(&buf[..copied.max(0) as usize]);
        if title.trim().is_empty() || title.contains("AFTER FREAM") {
            return Vec::new();
        }

        // Inspect loaded graphics modules to detect DX12 / DX11 / Vulkan / OpenGL
        let mut detected_api: Option<&'static str> = None;
        let mut exe_name = format!("process_{pid}.exe");
        let mut kernel_anticheat = false;

        if let Ok(snap) =
            unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid) }
        {
            let mut me = MODULEENTRY32W::default();
            me.dwSize = std::mem::size_of::<MODULEENTRY32W>() as u32;
            if unsafe { Module32FirstW(snap, &mut me).is_ok() } {
                let mut first = true;
                loop {
                    let mod_len = me
                        .szModule
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(me.szModule.len());
                    let mod_name = OsString::from_wide(&me.szModule[..mod_len])
                        .to_string_lossy()
                        .to_ascii_lowercase();
                    if first {
                        exe_name = mod_name.clone();
                        first = false;
                    }
                    if mod_name == "d3d12.dll" {
                        detected_api = Some("DX12");
                    } else if mod_name == "d3d11.dll" && detected_api.is_none() {
                        detected_api = Some("DX11");
                    } else if mod_name == "vulkan-1.dll" && detected_api.is_none() {
                        detected_api = Some("Vulkan");
                    } else if mod_name == "opengl32.dll" && detected_api.is_none() {
                        detected_api = Some("OpenGL");
                    }
                    if mod_name.contains("easyanticheat")
                        || mod_name.contains("battleye")
                        || mod_name.contains("vgk")
                    {
                        kernel_anticheat = true;
                    }
                    if unsafe { Module32NextW(snap, &mut me).is_err() } {
                        break;
                    }
                }
            }
            unsafe {
                let _ = CloseHandle(snap);
            }
        }

        let is_remembered = remembered.contains(&exe_name.to_ascii_lowercase());
        let Some(api) = detected_api.or(if is_remembered { Some("Unknown") } else { None }) else {
            return Vec::new();
        };

        // Ignore common browsers/editors unless explicitly remembered
        if !is_remembered
            && matches!(
                exe_name.as_str(),
                "chrome.exe" | "msedge.exe" | "firefox.exe" | "code.exe" | "explorer.exe"
            )
        {
            return Vec::new();
        }

        let mut rect = RECT::default();
        unsafe {
            let _ = GetWindowRect(fg, &mut rect);
        }
        let screen_w = unsafe { GetSystemMetrics(SM_CXSCREEN) };
        let screen_h = unsafe { GetSystemMetrics(SM_CYSCREEN) };
        let style = unsafe { GetWindowLongW(fg, GWL_STYLE) } as u32;
        let has_caption = (style & WS_CAPTION.0) == WS_CAPTION.0;
        let fills_screen =
            (rect.right - rect.left) >= screen_w && (rect.bottom - rect.top) >= screen_h;

        let display_mode = if fills_screen && !has_caption {
            "Borderless"
        } else if has_caption {
            "Windowed"
        } else {
            "Exclusive Fullscreen"
        };

        let compat = classify_game_compatibility(api, display_mode, kernel_anticheat);

        return vec![DetectedGameInfo {
            id: format!("pid-{pid}"),
            title,
            executable: exe_name,
            process_id: pid,
            hwnd: fg.0 as isize,
            graphics_api: api.to_string(),
            display_mode: display_mode.to_string(),
            compatibility: compat.to_string(),
        }];
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = remembered;
        Vec::new()
    }
}
