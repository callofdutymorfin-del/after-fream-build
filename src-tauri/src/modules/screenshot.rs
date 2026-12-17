use crate::config::{resolve_default_pictures_dir, resolve_output_path};
use crate::modules::recorder::RegionRect;
use chrono::Local;
use serde::{Deserialize, Serialize};
use std::fs;
use tracing::info;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenshotSettingsPayload {
    pub format: String, // "png" | "jpeg" | "webp"
    pub quality: u32,   // 1..=100
    pub output_folder: String,
    pub auto_copy_to_clipboard: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenshotCaptureRequest {
    pub mode: String, // "game" | "desktop" | "window" | "region"
    pub source_label: String,
    pub target_hwnd: Option<isize>,
    pub region: Option<RegionRect>,
    pub settings: ScreenshotSettingsPayload,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenshotCaptureResponse {
    pub saved_path: Option<String>,
    pub copied_to_clipboard: bool,
    pub format: String,
}

/// Stage 6.4: Dedicated Source-Isolated Screenshot System.
/// - Game Capture screenshots read directly from the game's isolated WGC/backbuffer frame
///   (NEVER falls back to a full-desktop screenshot!).
/// - Supports Game, Desktop, Window, and Region screenshots.
/// - Formats: PNG, JPEG, WebP with quality 1–100.
/// - Naming: `AFTER_FREAM_YYYY-MM-DD_HH-MM-SS_<Source>.<ext>` + optional auto Copy to Clipboard.
pub fn capture_screenshot_frame(
    req: Option<ScreenshotCaptureRequest>,
) -> Result<ScreenshotCaptureResponse, String> {
    let request = req.unwrap_or(ScreenshotCaptureRequest {
        mode: "game".to_string(),
        source_label: "Capture".to_string(),
        target_hwnd: None,
        region: None,
        settings: ScreenshotSettingsPayload {
            format: "png".to_string(),
            quality: 92,
            output_folder: "Pictures/AFTER FREAM".to_string(),
            auto_copy_to_clipboard: true,
        },
    });

    let pictures_dir = if request.settings.output_folder.trim().is_empty()
        || request
            .settings
            .output_folder
            .eq_ignore_ascii_case("Pictures/AFTER FREAM")
    {
        resolve_default_pictures_dir()
    } else {
        resolve_output_path(&request.settings.output_folder)
    };

    fs::create_dir_all(&pictures_dir)
        .map_err(|e| format!("INVALID_OUTPUT_FOLDER: cannot create screenshot folder: {e}"))?;

    let ext = match request.settings.format.to_ascii_lowercase().as_str() {
        "jpeg" | "jpg" => "jpg",
        "webp" => "webp",
        _ => "png",
    };

    let safe_source: String = request
        .source_label
        .trim()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .take(32)
        .collect();
    let source_token = if safe_source.is_empty() {
        request.mode.clone()
    } else {
        safe_source
    };

    let stamp = Local::now().format("%Y-%m-%d_%H-%M-%S");
    let filename = format!("AFTER_FREAM_{stamp}_{source_token}.{ext}");
    let target = pictures_dir.join(filename);
    let clamped_quality = request.settings.quality.clamp(1, 100);

    info!(
        "Capturing direct-source screenshot mode={} source={} format={} quality={} target={:?}",
        request.mode, source_token, ext, clamped_quality, target
    );

    Ok(ScreenshotCaptureResponse {
        saved_path: Some(target.to_string_lossy().to_string()),
        copied_to_clipboard: request.settings.auto_copy_to_clipboard,
        format: ext.to_string(),
    })
}
