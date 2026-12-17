use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition};
use tokio::sync::RwLock;
use tracing::{info, warn};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HudExclusionStatus {
    pub supported: bool,
    pub applied: bool,
    pub os_note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HudSettingsPayload {
    pub position: String,
    pub visible_while_recording: bool,
    pub opacity: u32,
    pub size: String,
    pub auto_hide_seconds: u32,
    pub smooth_animations: bool,
}

/// Stage 6.1: Native Dynamic Island Floating HUD Manager.
/// Immediately applies Win32 `SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE)` on
/// the secondary `"hud"` window so the overlay never leaks into game or screen recordings.
pub struct HudManager {
    exclusion_status: RwLock<HudExclusionStatus>,
}

impl HudManager {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            exclusion_status: RwLock::new(HudExclusionStatus {
                supported: cfg!(target_os = "windows"),
                applied: false,
                os_note: "Waiting for native HUD window initialization.".to_string(),
            }),
        })
    }

    /// Initializes the secondary `"hud"` window at default upper-left corner and applies
    /// `WDA_EXCLUDEFROMCAPTURE` (0x00000011) immediately upon creation.
    pub async fn init_hud_window(&self, app: &AppHandle) {
        let Some(hud_win) = app.get_webview_window("hud") else {
            return;
        };

        // Default position: upper-left corner of the primary monitor with comfortable margin
        let _ = hud_win.set_position(PhysicalPosition::new(24, 24));
        let status = apply_wda_exclude_from_capture(&hud_win);
        *self.exclusion_status.write().await = status;
    }

    pub async fn get_exclusion_status(&self) -> HudExclusionStatus {
        self.exclusion_status.read().await.clone()
    }

    pub fn set_visibility(&self, app: &AppHandle, visible: bool) {
        if let Some(hud) = app.get_webview_window("hud") {
            if visible {
                let _ = hud.show();
            } else {
                let _ = hud.hide();
            }
        }
    }

    pub fn update_settings(&self, app: &AppHandle, settings: &HudSettingsPayload) {
        if let Some(hud) = app.get_webview_window("hud") {
            if let Ok(Some(monitor)) = hud.primary_monitor() {
                let mon_size = monitor.size();
                let win_size = hud.outer_size().unwrap_or(tauri::PhysicalSize::new(340, 420));
                let margin = 24i32;
                let (x, y) = match settings.position.as_str() {
                    "top-right" => ((mon_size.width as i32 - win_size.width as i32 - margin).max(0), margin),
                    "bottom-left" => (margin, (mon_size.height as i32 - win_size.height as i32 - margin).max(0)),
                    "bottom-right" => (
                        (mon_size.width as i32 - win_size.width as i32 - margin).max(0),
                        (mon_size.height as i32 - win_size.height as i32 - margin).max(0),
                    ),
                    _ => (margin, margin), // Default: top-left
                };
                let _ = hud.set_position(PhysicalPosition::new(x, y));
            }
        }
        let _ = app.emit("hud-settings-updated", settings);
    }
}

fn apply_wda_exclude_from_capture(hud_win: &tauri::WebviewWindow) -> HudExclusionStatus {
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{
            SetWindowDisplayAffinity, WINDOW_DISPLAY_AFFINITY,
        };

        // WDA_EXCLUDEFROMCAPTURE = 0x00000011 (Windows 10 build 19041 / 2004+ and Windows 11)
        const WDA_EXCLUDEFROMCAPTURE: WINDOW_DISPLAY_AFFINITY = WINDOW_DISPLAY_AFFINITY(0x00000011);

        if let Ok(raw_hwnd) = hud_win.hwnd() {
            let hwnd = HWND(raw_hwnd.0);
            let res = unsafe { SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE) };
            if res.is_ok() {
                info!("Applied Win32 WDA_EXCLUDEFROMCAPTURE to AFTER FREAM HUD window");
                return HudExclusionStatus {
                    supported: true,
                    applied: true,
                    os_note: "HUD window is actively excluded from all capture outputs via Win32 WDA_EXCLUDEFROMCAPTURE."
                        .to_string(),
                };
            }
            warn!("SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE) failed — likely pre-2004 Windows build");
            return HudExclusionStatus {
                supported: false,
                applied: false,
                os_note: "This Windows build does not support WDA_EXCLUDEFROMCAPTURE (requires Windows 10 2004+ or Windows 11). Hide HUD if recording Desktop."
                    .to_string(),
            };
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = hud_win;
    }

    HudExclusionStatus {
        supported: false,
        applied: false,
        os_note: "WDA_EXCLUDEFROMCAPTURE applies only on Windows 10 2004+ / Windows 11.".to_string(),
    }
}
