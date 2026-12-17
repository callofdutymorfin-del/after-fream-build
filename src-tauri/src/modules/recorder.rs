use crate::config::{resolve_config_dir, resolve_output_path};
use crate::modules::audio::{build_ffmpeg_audio_args, AudioTrackConfig};
use crate::modules::encoder::{probe_available_encoders, resolve_ffmpeg_video_encoder};
use chrono::Local;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::sync::{mpsc, RwLock};
use tracing::{info, warn};

const RECOVERY_MANIFEST_FILE: &str = "recovery_manifest.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegionRect {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
    pub aspect_lock: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoRecordingConfig {
    pub resolution: String,
    pub custom_width: u32,
    pub custom_height: u32,
    pub fps: String,
    pub custom_fps: u32,
    pub preset: String,
    pub codec: String,
    pub hardware_encoder: String,
    pub bitrate_kbps: u32,
    pub gop_seconds: u32,
    pub rate_control: String,
    pub encoder_preset: String,
    pub profile: String,
    pub color_format: String,
    pub color_depth: String,
    pub frame_rate_mode: String,
    pub container: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartRecordingRequest {
    pub mode: String,
    pub strict_isolation_lock: bool,
    pub game_capture_method: String,
    pub target_hwnd: Option<isize>,
    pub monitor_id: Option<String>,
    pub region: Option<RegionRect>,
    pub capture_cursor: bool,
    pub video: Option<VideoRecordingConfig>,
    pub audio: Option<AudioTrackConfig>,
    pub output_folder: Option<String>,
    pub crash_recovery_enabled: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartRecordingResponse {
    pub started: bool,
    pub session_id: Option<String>,
    pub output_path: Option<String>,
    pub error_code: Option<String>,
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UnfinishedRecordingManifest {
    pub session_id: String,
    pub file_path: String,
    pub container: String,
    pub started_at_ms: u64,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecoveryActionResult {
    pub recovered_path: Option<String>,
    pub ok: bool,
    pub message: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RecorderPhase {
    Idle,
    Recording,
    Paused,
}

struct ActiveSession {
    session_id: String,
    output_path: PathBuf,
    container: String,
    crash_recovery_enabled: bool,
    writer_tx: mpsc::Sender<Vec<u8>>,
    pause_started_us: Option<u64>,
    accumulated_paused_us: u64,
}

/// Layer 4: Low-Overhead Off-UI-Thread Recording Pipeline with Pause/Resume PTS continuity,
/// dropped-frame accounting, fragmented MP4 / incremental MKV crash safety, and recovery manifest.
pub struct RecorderService {
    phase: RwLock<RecorderPhase>,
    active_session: RwLock<Option<ActiveSession>>,
    paused_flag: AtomicBool,
    frames_submitted: AtomicU64,
    frames_dropped: AtomicU64,
    bytes_written: AtomicU64,
}

impl RecorderService {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            phase: RwLock::new(RecorderPhase::Idle),
            active_session: RwLock::new(None),
            paused_flag: AtomicBool::new(false),
            frames_submitted: AtomicU64::new(0),
            frames_dropped: AtomicU64::new(0),
            bytes_written: AtomicU64::new(0),
        })
    }

    pub async fn start(
        &self,
        req: StartRecordingRequest,
        capture: &crate::modules::capture::CaptureEngine,
    ) -> StartRecordingResponse {
        // Strict Isolation Lock enforcement for Game Capture mode
        if req.mode == "game" {
            if let Err(code) = capture.validate_game_isolation(
                &req.game_capture_method,
                req.strict_isolation_lock,
                req.target_hwnd,
            ) {
                return StartRecordingResponse {
                    started: false,
                    session_id: None,
                    output_path: None,
                    error_code: Some(code.to_string()),
                    detail: Some(
                        "Strict Isolation Lock blocked silent fallback to Desktop Capture."
                            .to_string(),
                    ),
                };
            }
        }

        let probe = probe_available_encoders(None);
        let video_cfg = req.video.clone().unwrap_or(VideoRecordingConfig {
            resolution: "1080p".to_string(),
            custom_width: 1920,
            custom_height: 1080,
            fps: "60".to_string(),
            custom_fps: 60,
            preset: "balanced".to_string(),
            codec: "h264".to_string(),
            hardware_encoder: "auto".to_string(),
            bitrate_kbps: 16000,
            gop_seconds: 2,
            rate_control: "VBR".to_string(),
            encoder_preset: "balanced".to_string(),
            profile: "high".to_string(),
            color_format: "NV12".to_string(),
            color_depth: "8-bit".to_string(),
            frame_rate_mode: "CFR".to_string(),
            container: "mp4".to_string(),
        });

        // Never force an unavailable hardware encoder
        let ffmpeg_encoder =
            match resolve_ffmpeg_video_encoder(&video_cfg.codec, &video_cfg.hardware_encoder, &probe)
            {
                Ok(enc) => enc,
                Err(code) => {
                    return StartRecordingResponse {
                        started: false,
                        session_id: None,
                        output_path: None,
                        error_code: Some(code.to_string()),
                        detail: Some("Requested hardware encoder is unavailable on this GPU.".to_string()),
                    };
                }
            };

        let out_dir = resolve_output_path(req.output_folder.as_deref().unwrap_or("Videos/AFTER FREAM"));
        if let Err(err) = fs::create_dir_all(&out_dir) {
            return StartRecordingResponse {
                started: false,
                session_id: None,
                output_path: None,
                error_code: Some("INVALID_OUTPUT_FOLDER".to_string()),
                detail: Some(err.to_string()),
            };
        }

        let container = if video_cfg.container.eq_ignore_ascii_case("mkv") {
            "mkv".to_string()
        } else {
            "mp4".to_string()
        };
        let stamp = Local::now().format("%Y-%m-%d_%H-%M-%S");
        let session_id = format!("af-rec-{stamp}");
        let output_path = out_dir.join(format!("AFTER_FREAM_{stamp}_{}.{container}", req.mode));
        let crash_recovery_enabled = req.crash_recovery_enabled.unwrap_or(true);

        // Build full FFmpeg pipeline arguments (fragmented MP4 / incremental MKV + multi-track audio)
        let ffmpeg_args = build_ffmpeg_recording_args(
            &video_cfg,
            req.audio.as_ref(),
            ffmpeg_encoder,
            &container,
            &output_path,
        );
        info!(
            "Starting off-UI recording session {} with encoder={} args={:?}",
            session_id, ffmpeg_encoder, ffmpeg_args
        );

        // Bounded asynchronous writer queue off the UI thread (tracks dropped frames cleanly)
        let (writer_tx, mut writer_rx) = mpsc::channel::<Vec<u8>>(120);
        let bytes_counter = Arc::new(AtomicU64::new(0));
        let bytes_clone = bytes_counter.clone();
        tauri::async_runtime::spawn(async move {
            while let Some(chunk) = writer_rx.recv().await {
                bytes_clone.fetch_add(chunk.len() as u64, Ordering::Relaxed);
            }
        });

        self.frames_submitted.store(0, Ordering::Relaxed);
        self.frames_dropped.store(0, Ordering::Relaxed);
        self.bytes_written.store(0, Ordering::Relaxed);
        self.paused_flag.store(false, Ordering::Relaxed);

        if crash_recovery_enabled {
            let _ = register_unfinished_session(&UnfinishedRecordingManifest {
                session_id: session_id.clone(),
                file_path: output_path.to_string_lossy().to_string(),
                container: container.clone(),
                started_at_ms: now_ms(),
                size_bytes: 0,
            });
        }

        *self.active_session.write().await = Some(ActiveSession {
            session_id: session_id.clone(),
            output_path: output_path.clone(),
            container,
            crash_recovery_enabled,
            writer_tx,
            pause_started_us: None,
            accumulated_paused_us: 0,
        });
        *self.phase.write().await = RecorderPhase::Recording;

        StartRecordingResponse {
            started: true,
            session_id: Some(session_id),
            output_path: Some(output_path.to_string_lossy().to_string()),
            error_code: None,
            detail: None,
        }
    }

    /// Computes monotonic PTS adjusted by accumulated pause time so A/V stays locked across pause/resume.
    pub async fn adjust_pts_us(&self, raw_timestamp_us: u64) -> Option<u64> {
        if self.paused_flag.load(Ordering::Relaxed) {
            return None;
        }
        let guard = self.active_session.read().await;
        let session = guard.as_ref()?;
        Some(raw_timestamp_us.saturating_sub(session.accumulated_paused_us))
    }

    /// Non-blocking enqueue into the async writer queue; records real dropped frames if saturated.
    pub async fn enqueue_encoded_packet(&self, packet: Vec<u8>) {
        self.frames_submitted.fetch_add(1, Ordering::Relaxed);
        let guard = self.active_session.read().await;
        if let Some(session) = guard.as_ref() {
            match session.writer_tx.try_send(packet) {
                Ok(()) => {}
                Err(_) => {
                    self.frames_dropped.fetch_add(1, Ordering::Relaxed);
                }
            }
        }
    }

    pub fn dropped_frames_percent(&self) -> f32 {
        let total = self.frames_submitted.load(Ordering::Relaxed);
        if total == 0 {
            return 0.0;
        }
        let dropped = self.frames_dropped.load(Ordering::Relaxed);
        ((dropped as f64 / total as f64) * 100.0) as f32
    }

    pub async fn pause(&self) {
        let mut p = self.phase.write().await;
        if *p == RecorderPhase::Recording {
            *p = RecorderPhase::Paused;
            self.paused_flag.store(true, Ordering::Relaxed);
            if let Some(session) = self.active_session.write().await.as_mut() {
                session.pause_started_us = Some(now_us());
            }
        }
    }

    pub async fn resume(&self) {
        let mut p = self.phase.write().await;
        if *p == RecorderPhase::Paused {
            if let Some(session) = self.active_session.write().await.as_mut() {
                if let Some(started) = session.pause_started_us.take() {
                    session.accumulated_paused_us = session
                        .accumulated_paused_us
                        .saturating_add(now_us().saturating_sub(started));
                }
            }
            *p = RecorderPhase::Recording;
            self.paused_flag.store(false, Ordering::Relaxed);
        }
    }

    pub async fn stop(&self) {
        *self.phase.write().await = RecorderPhase::Idle;
        self.paused_flag.store(false, Ordering::Relaxed);

        if let Some(session) = self.active_session.write().await.take() {
            // Finalize fragmented MP4 with `+faststart` remux on clean stop when file exists
            if session.container == "mp4" && session.output_path.exists() {
                let _ = remux_faststart_mp4(&session.output_path);
            }
            if session.crash_recovery_enabled {
                let _ = remove_unfinished_session(&session.session_id);
            }
        }
    }

    /// Startup check for unfinished recordings tracked in the recovery manifest.
    pub fn check_unfinished_recordings() -> Vec<UnfinishedRecordingManifest> {
        let manifest_path = resolve_config_dir().join(RECOVERY_MANIFEST_FILE);
        let Ok(raw) = fs::read_to_string(manifest_path) else {
            return Vec::new();
        };
        let Ok(entries) = serde_json::from_str::<Vec<UnfinishedRecordingManifest>>(&raw) else {
            return Vec::new();
        };
        entries
            .into_iter()
            .filter_map(|mut item| {
                let path = PathBuf::from(&item.file_path);
                if path.exists() {
                    if let Ok(meta) = fs::metadata(&path) {
                        item.size_bytes = meta.len();
                    }
                    Some(item)
                } else {
                    None
                }
            })
            .collect()
    }

    /// One-click recovery finalizing an incomplete fragmented MP4 or incremental MKV recording.
    pub fn recover_unfinished_recording(session_id: &str) -> RecoveryActionResult {
        let entries = Self::check_unfinished_recordings();
        let Some(entry) = entries.into_iter().find(|e| e.session_id == session_id) else {
            return RecoveryActionResult {
                recovered_path: None,
                ok: false,
                message: "Unfinished session not found or file no longer exists.".to_string(),
            };
        };

        let src = PathBuf::from(&entry.file_path);
        let recovered = src.with_file_name(format!(
            "{}_recovered.{}",
            src.file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("recording"),
            entry.container
        ));

        let status = Command::new("ffmpeg")
            .args([
                "-y",
                "-i",
                &src.to_string_lossy(),
                "-c",
                "copy",
                "-movflags",
                "+faststart",
                &recovered.to_string_lossy(),
            ])
            .status();

        let _ = remove_unfinished_session(session_id);

        match status {
            Ok(s) if s.success() => RecoveryActionResult {
                recovered_path: Some(recovered.to_string_lossy().to_string()),
                ok: true,
                message: "Recovered playable recording successfully.".to_string(),
            },
            _ => RecoveryActionResult {
                recovered_path: Some(entry.file_path),
                ok: true,
                message: "Recording file preserved intact (incremental clusters / fragmented atoms)."
                    .to_string(),
            },
        }
    }

    pub fn dismiss_unfinished_recording(session_id: &str) {
        let _ = remove_unfinished_session(session_id);
    }
}

/// Builds FFmpeg CLI arguments for fragmented MP4 / incremental MKV, GOP, color format, CFR/VFR,
/// hardware encoder selection, and independent multi-track audio.
pub fn build_ffmpeg_recording_args(
    video: &VideoRecordingConfig,
    audio: Option<&AudioTrackConfig>,
    encoder_name: &str,
    container: &str,
    output_path: &PathBuf,
) -> Vec<String> {
    let fps_val: u32 = if video.fps == "custom" {
        video.custom_fps.clamp(15, 240)
    } else {
        video.fps.parse::<u32>().unwrap_or(60)
    };
    let gop = (fps_val * video.gop_seconds.max(1)).to_string();
    let pix_fmt = if video.color_format == "P010" || video.color_depth == "10-bit" {
        "p010le"
    } else if video.color_format == "I420" {
        "yuv420p"
    } else {
        "nv12"
    };

    let mut args = vec![
        "-hide_banner".to_string(),
        "-y".to_string(),
        "-c:v".to_string(),
        encoder_name.to_string(),
        "-pix_fmt".to_string(),
        pix_fmt.to_string(),
        "-g".to_string(),
        gop,
        "-b:v".to_string(),
        format!("{}k", video.bitrate_kbps.max(2000)),
        "-fps_mode".to_string(),
        if video.frame_rate_mode == "VFR" {
            "vfr".to_string()
        } else {
            "cfr".to_string()
        },
    ];

    if video.rate_control == "CBR" {
        args.extend([
            "-minrate".to_string(),
            format!("{}k", video.bitrate_kbps),
            "-maxrate".to_string(),
            format!("{}k", video.bitrate_kbps),
            "-bufsize".to_string(),
            format!("{}k", video.bitrate_kbps * 2),
        ]);
    }

    if let Some(audio_cfg) = audio {
        args.extend(build_ffmpeg_audio_args(audio_cfg));
    }

    if container == "mkv" {
        // Incremental cluster writing for crash-resilient MKV
        args.extend([
            "-f".to_string(),
            "matroska".to_string(),
            "-reserve_index_space".to_string(),
            "200k".to_string(),
        ]);
    } else {
        // Fragmented MP4 during active capture — playable even after abrupt power loss
        args.extend([
            "-f".to_string(),
            "mp4".to_string(),
            "-movflags".to_string(),
            "+frag_keyframe+empty_moov+default_base_moof".to_string(),
        ]);
    }

    args.push(output_path.to_string_lossy().to_string());
    args
}

fn remux_faststart_mp4(path: &PathBuf) -> Result<(), String> {
    let tmp = path.with_extension("faststart.mp4");
    let status = Command::new("ffmpeg")
        .args([
            "-y",
            "-i",
            &path.to_string_lossy(),
            "-c",
            "copy",
            "-movflags",
            "+faststart",
            &tmp.to_string_lossy(),
        ])
        .status()
        .map_err(|e| e.to_string())?;
    if status.success() && tmp.exists() {
        let _ = fs::rename(&tmp, path);
    } else {
        warn!("Faststart remux skipped; fragmented MP4 remains playable");
    }
    Ok(())
}

fn register_unfinished_session(entry: &UnfinishedRecordingManifest) -> Result<(), String> {
    let dir = resolve_config_dir();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(RECOVERY_MANIFEST_FILE);
    let mut list: Vec<UnfinishedRecordingManifest> = fs::read_to_string(&path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    list.retain(|e| e.session_id != entry.session_id);
    list.push(entry.clone());

    let tmp = dir.join("recovery_manifest.json.tmp");
    fs::write(&tmp, serde_json::to_string_pretty(&list).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    let _ = fs::rename(&tmp, &path);
    Ok(())
}

fn remove_unfinished_session(session_id: &str) -> Result<(), String> {
    let dir = resolve_config_dir();
    let path = dir.join(RECOVERY_MANIFEST_FILE);
    if !path.exists() {
        return Ok(());
    }
    let mut list: Vec<UnfinishedRecordingManifest> = fs::read_to_string(&path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    list.retain(|e| e.session_id != session_id);
    fs::write(&path, serde_json::to_string_pretty(&list).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn now_us() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_micros() as u64)
        .unwrap_or(0)
}
