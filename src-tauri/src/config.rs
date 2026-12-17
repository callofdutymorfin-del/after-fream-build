use directories::{BaseDirs, UserDirs};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use tracing::{info, warn};

const APP_FOLDER_NAME: &str = "AFTER FREAM";
const CONFIG_FILE_NAME: &str = "config.json";
const CONFIG_TMP_FILE_NAME: &str = "config.json.tmp";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageReadout {
    pub free_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
    pub drive_label: Option<String>,
}

/// Resolves `%APPDATA%/AFTER FREAM` on Windows (or OS equivalent config dir).
/// Zero hardcoded developer paths.
pub fn resolve_config_dir() -> PathBuf {
    if let Some(base) = BaseDirs::new() {
        return base.config_dir().join(APP_FOLDER_NAME);
    }
    std::env::temp_dir().join(APP_FOLDER_NAME)
}

/// Resolves `%LOCALAPPDATA%/AFTER FREAM/logs` for rolling diagnostic logs.
pub fn resolve_logs_dir() -> PathBuf {
    if let Some(base) = BaseDirs::new() {
        return base.data_local_dir().join(APP_FOLDER_NAME).join("logs");
    }
    std::env::temp_dir().join(APP_FOLDER_NAME).join("logs")
}

/// Resolves `%LOCALAPPDATA%/AFTER FREAM/cache` for temporary segments and thumbnails.
pub fn resolve_cache_dir() -> PathBuf {
    if let Some(base) = BaseDirs::new() {
        return base.cache_dir().join(APP_FOLDER_NAME);
    }
    std::env::temp_dir().join(APP_FOLDER_NAME).join("cache")
}

/// Resolves the default user Videos/AFTER FREAM directory dynamically via OS APIs.
pub fn resolve_default_videos_dir() -> PathBuf {
    if let Some(user) = UserDirs::new() {
        if let Some(videos) = user.video_dir() {
            return videos.join(APP_FOLDER_NAME);
        }
        return user.home_dir().join("Videos").join(APP_FOLDER_NAME);
    }
    PathBuf::from("Videos").join(APP_FOLDER_NAME)
}

/// Resolves the default user Pictures/AFTER FREAM directory dynamically via OS APIs.
pub fn resolve_default_pictures_dir() -> PathBuf {
    if let Some(user) = UserDirs::new() {
        if let Some(pictures) = user.picture_dir() {
            return pictures.join(APP_FOLDER_NAME);
        }
        return user.home_dir().join("Pictures").join(APP_FOLDER_NAME);
    }
    PathBuf::from("Pictures").join(APP_FOLDER_NAME)
}

/// Resolves a user-configured output path (supporting relative defaults like "Videos/AFTER FREAM").
pub fn resolve_output_path(configured: &str) -> PathBuf {
    let trimmed = configured.trim();
    if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("Videos/AFTER FREAM") {
        return resolve_default_videos_dir();
    }
    let path = PathBuf::from(trimmed);
    if path.is_absolute() {
        path
    } else if let Some(user) = UserDirs::new() {
        user.home_dir().join(path)
    } else {
        path
    }
}

/// Loads persisted JSON config from `%APPDATA%/AFTER FREAM/config.json`.
pub fn load_config_json() -> Result<Option<Value>, String> {
    let config_path = resolve_config_dir().join(CONFIG_FILE_NAME);
    if !config_path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&config_path)
        .map_err(|e| format!("FILE_ACCESS_DENIED: failed to read config: {e}"))?;
    let parsed: Value = serde_json::from_str(&raw)
        .map_err(|e| format!("INVALID_SETTINGS: corrupted config json: {e}"))?;
    Ok(Some(parsed))
}

/// Atomically writes config JSON via temp file + rename so crashes never corrupt settings.
pub fn save_config_atomic(config: &Value) -> Result<bool, String> {
    let dir = resolve_config_dir();
    fs::create_dir_all(&dir)
        .map_err(|e| format!("FILE_ACCESS_DENIED: unable to create config directory: {e}"))?;

    let tmp_path = dir.join(CONFIG_TMP_FILE_NAME);
    let final_path = dir.join(CONFIG_FILE_NAME);
    let serialized = serde_json::to_string_pretty(config)
        .map_err(|e| format!("INVALID_SETTINGS: failed to serialize config: {e}"))?;

    fs::write(&tmp_path, serialized.as_bytes())
        .map_err(|e| format!("FILE_ACCESS_DENIED: failed to write temp config: {e}"))?;

    if let Err(rename_err) = fs::rename(&tmp_path, &final_path) {
        // On Windows, replacing an existing file can require removing destination or retrying
        let _ = fs::remove_file(&final_path);
        fs::rename(&tmp_path, &final_path).map_err(|e| {
            warn!("Atomic config rename fallback failed: {rename_err} / {e}");
            format!("FILE_ACCESS_DENIED: failed to commit config file: {e}")
        })?;
    }

    info!("Persisted AFTER FREAM configuration atomically");
    Ok(true)
}

/// Clears temporary cache segments safely — NEVER touches or deletes user media files.
pub fn clear_temp_cache_dir() -> Result<bool, String> {
    let cache_dir = resolve_cache_dir();
    if cache_dir.exists() {
        fs::remove_dir_all(&cache_dir)
            .map_err(|e| format!("FILE_ACCESS_DENIED: failed to clear cache: {e}"))?;
    }
    fs::create_dir_all(&cache_dir)
        .map_err(|e| format!("FILE_ACCESS_DENIED: failed to recreate cache dir: {e}"))?;
    Ok(true)
}

/// Reads real disk free/total space on the output drive via Win32 `GetDiskFreeSpaceExW`.
pub fn query_storage_readout(output_folder: &str) -> StorageReadout {
    let target = resolve_output_path(output_folder);
    let probe_path = if target.exists() {
        target.clone()
    } else {
        target
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(resolve_config_dir)
    };

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::ffi::OsStrExt;
        use windows::core::PCWSTR;
        use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;

        let wide: Vec<u16> = probe_path
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        let mut free_avail: u64 = 0;
        let mut total_bytes: u64 = 0;
        let mut total_free: u64 = 0;
        let ok = unsafe {
            GetDiskFreeSpaceExW(
                PCWSTR(wide.as_ptr()),
                Some(&mut free_avail),
                Some(&mut total_bytes),
                Some(&mut total_free),
            )
            .is_ok()
        };
        if ok {
            let drive_label = probe_path
                .to_string_lossy()
                .chars()
                .take(2)
                .collect::<String>();
            return StorageReadout {
                free_bytes: Some(free_avail),
                total_bytes: Some(total_bytes),
                drive_label: if drive_label.ends_with(':') {
                    Some(drive_label)
                } else {
                    None
                },
            };
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = probe_path;
    }

    StorageReadout {
        free_bytes: None,
        total_bytes: None,
        drive_label: None,
    }
}
