use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use tauri::{AppHandle, Emitter};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tracing::{info, warn};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutBindingPayload {
    pub id: String,
    pub keys: String,
    pub enabled: bool,
}

/// Stage 6.2: OS-Level Global Keyboard Shortcuts via `tauri-plugin-global-shortcut`.
/// Default bindings: F9 (Start/Stop), F10 (Screenshot), F11 (Save Replay), F8 (Toggle HUD), Ctrl+F9 (Pause).
/// Emits `global-hotkey-triggered` with the matched action ID even while games have focus
/// (subject to Windows UIPI when a game runs elevated as Administrator).
pub fn sync_global_shortcuts(
    app: &AppHandle,
    bindings: Vec<ShortcutBindingPayload>,
) -> Result<bool, String> {
    let mgr = app.global_shortcut();
    let _ = mgr.unregister_all();

    let mut seen = HashSet::new();
    for binding in bindings {
        if !binding.enabled || binding.keys.trim().is_empty() {
            continue;
        }
        let normalized = normalize_tauri_shortcut(&binding.keys);
        if !seen.insert(normalized.to_ascii_lowercase()) {
            return Err("HOTKEY_CONFLICT".to_string());
        }

        let action_id = binding.id.clone();
        let app_clone = app.clone();
        match mgr.on_shortcut(normalized.as_str(), move |_app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                let _ = app_clone.emit("global-hotkey-triggered", &action_id);
            }
        }) {
            Ok(()) => {
                info!("Registered global shortcut {} -> {}", normalized, binding.id);
            }
            Err(err) => {
                warn!("Could not register global shortcut {}: {err}", normalized);
            }
        }
    }

    Ok(true)
}

fn normalize_tauri_shortcut(keys: &str) -> String {
    keys.split('+')
        .map(|part| {
            let trimmed = part.trim();
            match trimmed.to_ascii_lowercase().as_str() {
                "ctrl" | "control" => "CommandOrControl".to_string(),
                "alt" => "Alt".to_string(),
                "shift" => "Shift".to_string(),
                "space" => "Space".to_string(),
                _ => trimmed.to_string(),
            }
        })
        .collect::<Vec<_>>()
        .join("+")
}
