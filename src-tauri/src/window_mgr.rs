use tauri::{AppHandle, Manager};

/// Windows single-instance named mutex guard (`CreateMutexW`) preventing duplicate processes.
pub struct SingleInstanceGuard {
    #[cfg(target_os = "windows")]
    handle: Option<windows::Win32::Foundation::HANDLE>,
}

impl SingleInstanceGuard {
    pub fn acquire() -> Result<Self, String> {
        #[cfg(target_os = "windows")]
        {
            use windows::core::w;
            use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS};
            use windows::Win32::System::Threading::CreateMutexW;

            let handle = unsafe {
                CreateMutexW(None, false, w!("Global\\AFTER_FREAM_SINGLE_INSTANCE_MUTEX"))
            }
            .map_err(|e| format!("Failed to create single-instance mutex: {e}"))?;

            let err = unsafe { GetLastError() };
            if err == ERROR_ALREADY_EXISTS {
                return Err("AFTER FREAM is already running".to_string());
            }

            return Ok(Self {
                handle: Some(handle),
            });
        }

        #[cfg(not(target_os = "windows"))]
        {
            Ok(Self {})
        }
    }
}

impl Drop for SingleInstanceGuard {
    fn drop(&mut self) {
        #[cfg(target_os = "windows")]
        if let Some(h) = self.handle.take() {
            unsafe {
                let _ = windows::Win32::Foundation::CloseHandle(h);
            }
        }
    }
}

pub fn minimize_main_window(app: &AppHandle) -> bool {
    if let Some(win) = app.get_webview_window("main") {
        return win.minimize().is_ok();
    }
    false
}

pub fn toggle_maximize_main_window(app: &AppHandle) -> bool {
    if let Some(win) = app.get_webview_window("main") {
        let is_max = win.is_maximized().unwrap_or(false);
        if is_max {
            return win.unmaximize().is_ok();
        }
        return win.maximize().is_ok();
    }
    false
}

pub fn close_or_hide_main_window(app: &AppHandle, behavior: &str) -> bool {
    if behavior == "minimize-tray" {
        if let Some(win) = app.get_webview_window("main") {
            return win.hide().is_ok();
        }
        return false;
    }
    app.exit(0);
    true
}

pub fn set_hud_window_visibility(app: &AppHandle, visible: bool) {
    if let Some(hud) = app.get_webview_window("hud") {
        if visible {
            let _ = hud.show();
        } else {
            let _ = hud.hide();
        }
    }
}
