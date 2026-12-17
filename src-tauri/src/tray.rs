use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};

/// Builds the Windows system tray icon and menu for AFTER FREAM.
pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, "tray_open", "Open AFTER FREAM", true, None::<&str>)?;
    let rec_item = MenuItem::with_id(
        app,
        "tray_toggle_recording",
        "Start / Stop Recording",
        true,
        None::<&str>,
    )?;
    let replay_item = MenuItem::with_id(
        app,
        "tray_save_replay",
        "Save Instant Replay",
        true,
        None::<&str>,
    )?;
    let hud_item = MenuItem::with_id(app, "tray_toggle_hud", "Toggle Floating HUD", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "tray_quit", "Quit AFTER FREAM", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[&open_item, &rec_item, &replay_item, &hud_item, &quit_item])?;

    let _tray = TrayIconBuilder::with_id("after-fream-tray")
        .tooltip("AFTER FREAM — Isolated Capture Suite")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "tray_open" => {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.unminimize();
                    let _ = win.set_focus();
                }
            }
            "tray_toggle_recording" => {
                let _ = app.emit("tray-action", "toggle-recording");
            }
            "tray_save_replay" => {
                let _ = app.emit("tray-action", "save-replay");
            }
            "tray_toggle_hud" => {
                let _ = app.emit("tray-action", "toggle-hud");
            }
            "tray_quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                if let Some(win) = tray.app_handle().get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.unminimize();
                    let _ = win.set_focus();
                }
            }
        })
        .build(app)?;

    Ok(())
}
