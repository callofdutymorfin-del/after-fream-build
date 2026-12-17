use crate::config::resolve_output_path;
use serde::{Deserialize, Serialize};
use std::fs;
use std::time::UNIX_EPOCH;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaItemRecord {
    pub id: String,
    pub name: String,
    pub category: String,
    pub kind: String,
    pub format: String,
    pub size_bytes: u64,
    pub duration_seconds: Option<f64>,
    pub created_at_ms: u64,
    pub favorite: bool,
    pub file_path: String,
}

/// Layer 10: Real Media Library Folder Scanner.
/// Reads genuine files from the user's configured capture folder with zero fake entries.
pub fn scan_media_library(output_folder: &str) -> Vec<MediaItemRecord> {
    let dir = resolve_output_path(output_folder);
    let Ok(entries) = fs::read_dir(&dir) else {
        return Vec::new();
    };

    let mut items = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        let (kind, category) = match ext.as_str() {
            "mp4" | "mkv" | "mov" | "avi" | "webm" => {
                let name_lower = path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("")
                    .to_ascii_lowercase();
                let cat = if name_lower.contains("replay") {
                    "replays"
                } else if name_lower.contains("compressed") {
                    "compressed"
                } else {
                    "recordings"
                };
                ("video", cat)
            }
            "png" | "jpg" | "jpeg" | "webp" => ("image", "screenshots"),
            _ => continue,
        };

        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        let created_at_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        let name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("capture")
            .to_string();
        let file_path = path.to_string_lossy().to_string();

        items.push(MediaItemRecord {
            id: format!("fs-{created_at_ms}-{name}"),
            name,
            category: category.to_string(),
            kind: kind.to_string(),
            format: ext.to_ascii_uppercase(),
            size_bytes: meta.len(),
            duration_seconds: None,
            created_at_ms,
            favorite: false,
            file_path,
        });
    }

    items.sort_by(|a, b| b.created_at_ms.cmp(&a.created_at_ms));
    items
}
