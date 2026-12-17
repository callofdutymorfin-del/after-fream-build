use crate::config::resolve_output_path;
use crate::modules::encoder::probe_available_encoders;
use base64::Engine as _;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};
use tracing::{info, warn};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoProbeMetadata {
    pub file_path: String,
    pub name: String,
    pub size_bytes: u64,
    pub duration_seconds: Option<f64>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub fps: Option<f64>,
    pub codec: Option<String>,
    pub bitrate_kbps: Option<u64>,
    pub audio_streams: u32,
    pub recommended_codec: String,
    pub recommended_encoder: String,
    pub estimated_smart_bytes: u64,
    pub estimated_smart_reduction_pct: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompressionRequest {
    pub job_id: Option<String>,
    pub input_path: String,
    pub output_folder: String,
    pub mode: String, // "lossless" | "visually-lossless" | "smart"
    pub output_format: String, // "mp4" | "mkv" | "webm"
    pub allow_overwrite: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompressionStartResult {
    pub job_id: Option<String>,
    pub output_path: Option<String>,
    pub error_code: Option<String>,
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompressionProgressEvent {
    pub job_id: String,
    pub status: String, // "running" | "paused" | "completed" | "failed" | "cancelled"
    pub progress: f64,
    pub speed_label: String,
    pub eta_label: String,
    pub output_path: Option<String>,
    pub output_size_bytes: Option<u64>,
    pub saved_percent: Option<i32>,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ComparisonPreviewResult {
    pub before_data_url: Option<String>,
    pub after_data_url: Option<String>,
    pub encoder_used: String,
    pub note: String,
}

struct ActiveJobHandle {
    child: Child,
    temp_path: PathBuf,
    cancelled: bool,
}

/// Layer 9: Stage 7 FFmpeg/FFprobe Video Compression Engine.
/// Supports Lossless, Visually Lossless, and Smart Compression, real `-progress pipe:1`
/// streaming, Before/After comparison frame extraction, strict non-overwrite protection,
/// and clean cancellation removing partial temp files.
pub struct CompressorService {
    active_jobs: Arc<Mutex<HashMap<String, ActiveJobHandle>>>,
}

impl CompressorService {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            active_jobs: Arc::new(Mutex::new(HashMap::new())),
        })
    }

    fn resolve_sidecar(binary_base: &str) -> PathBuf {
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                let candidate = dir.join(format!("{binary_base}.exe"));
                if candidate.exists() {
                    return candidate;
                }
                let triple_candidate =
                    dir.join(format!("{binary_base}-x86_64-pc-windows-msvc.exe"));
                if triple_candidate.exists() {
                    return triple_candidate;
                }
            }
        }
        PathBuf::from(binary_base)
    }

    /// Runs `ffprobe` to inspect real video metadata & compute Smart Compression recommendation.
    pub fn probe_video(&self, input_path: &str) -> Result<VideoProbeMetadata, String> {
        let path = Path::new(input_path);
        if input_path.trim().is_empty() || !path.exists() {
            return Err("FILE_ACCESS_DENIED: video file does not exist or is unreadable.".into());
        }

        let size_bytes = std::fs::metadata(path).map(|m| m.len()).unwrap_or(0);
        let name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("video.mp4")
            .to_string();

        let ffprobe = Self::resolve_sidecar("ffprobe");
        let output = Command::new(&ffprobe)
            .args([
                "-v",
                "quiet",
                "-print_format",
                "json",
                "-show_format",
                "-show_streams",
                input_path,
            ])
            .output()
            .map_err(|_| "MISSING_FFMPEG_BINARY: ffprobe sidecar not found.".to_string())?;

        if !output.status.success() {
            return Err("CORRUPTED_MEDIA_FILE: ffprobe could not inspect the selected video.".into());
        }

        let json: serde_json::Value = serde_json::from_slice(&output.stdout)
            .map_err(|_| "CORRUPTED_MEDIA_FILE: invalid ffprobe JSON metadata.".to_string())?;

        let duration_seconds = json
            .get("format")
            .and_then(|f| f.get("duration"))
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse::<f64>().ok());

        let format_bitrate = json
            .get("format")
            .and_then(|f| f.get("bit_rate"))
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse::<u64>().ok())
            .map(|bps| bps / 1000);

        let mut width = None;
        let mut height = None;
        let mut fps = None;
        let mut codec = None;
        let mut audio_streams = 0u32;

        if let Some(streams) = json.get("streams").and_then(|s| s.as_array()) {
            for s in streams {
                match s.get("codec_type").and_then(|v| v.as_str()) {
                    Some("video") if width.is_none() => {
                        width = s.get("width").and_then(|v| v.as_u64()).map(|n| n as u32);
                        height = s.get("height").and_then(|v| v.as_u64()).map(|n| n as u32);
                        codec = s
                            .get("codec_name")
                            .and_then(|v| v.as_str())
                            .map(|c| c.to_uppercase());
                        fps = s
                            .get("avg_frame_rate")
                            .and_then(|v| v.as_str())
                            .and_then(parse_fraction_fps);
                    }
                    Some("audio") => audio_streams += 1,
                    _ => {}
                }
            }
        }

        let enc_report = probe_available_encoders(None);
        let (recommended_codec, recommended_encoder) =
            Self::select_smart_encoder(&enc_report, "mp4");

        // Realistic estimation based on existing codec efficiency & source bitrate
        let is_already_hevc_or_av1 = matches!(
            codec.as_deref(),
            Some("HEVC") | Some("H265") | Some("AV1")
        );
        let ratio = if is_already_hevc_or_av1 {
            0.72
        } else if format_bitrate.unwrap_or(12_000) > 18_000 {
            0.38
        } else {
            0.52
        };
        let estimated_smart_bytes = ((size_bytes as f64) * ratio).round() as u64;
        let estimated_smart_reduction_pct = ((1.0 - ratio) * 100.0).round() as i32;

        Ok(VideoProbeMetadata {
            file_path: input_path.to_string(),
            name,
            size_bytes,
            duration_seconds,
            width,
            height,
            fps,
            codec,
            bitrate_kbps: format_bitrate,
            audio_streams,
            recommended_codec,
            recommended_encoder,
            estimated_smart_bytes,
            estimated_smart_reduction_pct,
        })
    }

    fn select_smart_encoder(
        report: &crate::modules::encoder::EncoderProbeReport,
        format: &str,
    ) -> (String, String) {
        if format.eq_ignore_ascii_case("webm") {
            return ("AV1".into(), "libsvtav1".into());
        }
        // Prefer hardware HEVC/AV1 where available, fallback cleanly to libx265 / libx264
        if report.nvenc_available {
            return ("H.265 / HEVC".into(), "hevc_nvenc".into());
        }
        if report.qsv_available {
            return ("H.265 / HEVC".into(), "hevc_qsv".into());
        }
        if report.amf_available {
            return ("H.265 / HEVC".into(), "hevc_amf".into());
        }
        ("H.265 / HEVC".into(), "libx265".into())
    }

    /// Generates real Before & After comparison JPEG frames encoded with the selected mode.
    pub fn generate_comparison_preview(
        &self,
        input_path: &str,
        mode: &str,
        timestamp_sec: f64,
    ) -> Result<ComparisonPreviewResult, String> {
        let path = Path::new(input_path);
        if !path.exists() {
            return Err("FILE_ACCESS_DENIED: source video missing for preview.".into());
        }

        let ffmpeg = Self::resolve_sidecar("ffmpeg");
        let tmp_dir = std::env::temp_dir().join("after_fream_preview");
        let _ = std::fs::create_dir_all(&tmp_dir);

        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let before_jpg = tmp_dir.join(format!("before_{stamp}.jpg"));
        let sample_mp4 = tmp_dir.join(format!("sample_{stamp}.mp4"));
        let after_jpg = tmp_dir.join(format!("after_{stamp}.jpg"));

        let ts_str = format!("{:.2}", timestamp_sec.max(0.0));

        // 1. Extract original frame
        let status_before = Command::new(&ffmpeg)
            .args([
                "-y",
                "-ss",
                &ts_str,
                "-i",
                input_path,
                "-frames:v",
                "1",
                "-q:v",
                "2",
                before_jpg.to_string_lossy().as_ref(),
            ])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map_err(|_| "MISSING_FFMPEG_BINARY: ffmpeg sidecar unavailable.".to_string())?;

        if !status_before.success() || !before_jpg.exists() {
            return Err("COMPRESSION_FAILED: failed to extract reference frame.".into());
        }

        // 2. Encode 1-second sample using selected compression mode & extract frame
        let enc_report = probe_available_encoders(None);
        let (encoder_used, codec_args) = Self::build_mode_args(mode, "mp4", &enc_report);

        let mut cmd = Command::new(&ffmpeg);
        cmd.args(["-y", "-ss", &ts_str, "-t", "1", "-i", input_path, "-an"]);
        cmd.args(&codec_args);
        cmd.arg(sample_mp4.to_string_lossy().as_ref());
        let _ = cmd.stdout(Stdio::null()).stderr(Stdio::null()).status();

        if sample_mp4.exists() {
            let _ = Command::new(&ffmpeg)
                .args([
                    "-y",
                    "-i",
                    sample_mp4.to_string_lossy().as_ref(),
                    "-frames:v",
                    "1",
                    "-q:v",
                    "2",
                    after_jpg.to_string_lossy().as_ref(),
                ])
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status();
        }

        let before_b64 = std::fs::read(&before_jpg).ok().map(|b| {
            format!(
                "data:image/jpeg;base64,{}",
                base64::engine::general_purpose::STANDARD.encode(b)
            )
        });
        let after_b64 = std::fs::read(&after_jpg).ok().map(|b| {
            format!(
                "data:image/jpeg;base64,{}",
                base64::engine::general_purpose::STANDARD.encode(b)
            )
        });

        let _ = std::fs::remove_file(&before_jpg);
        let _ = std::fs::remove_file(&sample_mp4);
        let _ = std::fs::remove_file(&after_jpg);

        Ok(ComparisonPreviewResult {
            before_data_url: before_b64,
            after_data_url: after_b64,
            encoder_used,
            note: format!("Generated real Before/After comparison frames for {mode} mode."),
        })
    }

    fn build_mode_args(
        mode: &str,
        output_format: &str,
        report: &crate::modules::encoder::EncoderProbeReport,
    ) -> (String, Vec<String>) {
        match mode {
            // Mode 1: Mathematically Lossless (preserves decoded pixels; may increase size)
            "lossless" => match output_format {
                "mkv" => (
                    "libx265 (lossless)".into(),
                    vec![
                        "-c:v".into(),
                        "libx265".into(),
                        "-x265-params".into(),
                        "lossless=1".into(),
                        "-preset".into(),
                        "fast".into(),
                    ],
                ),
                "webm" => (
                    "libvpx-vp9 (lossless)".into(),
                    vec![
                        "-c:v".into(),
                        "libvpx-vp9".into(),
                        "-lossless".into(),
                        "1".into(),
                    ],
                ),
                _ => (
                    "libx264 (crf 0 lossless)".into(),
                    vec![
                        "-c:v".into(),
                        "libx264".into(),
                        "-crf".into(),
                        "0".into(),
                        "-preset".into(),
                        "ultrafast".into(),
                    ],
                ),
            },
            // Mode 2: Visually Lossless (high perceptual fidelity at smaller size)
            "visually-lossless" => {
                if output_format == "webm" {
                    return (
                        "libsvtav1 (crf 20)".into(),
                        vec![
                            "-c:v".into(),
                            "libsvtav1".into(),
                            "-crf".into(),
                            "20".into(),
                            "-preset".into(),
                            "6".into(),
                        ],
                    );
                }
                if report.nvenc_available {
                    (
                        "hevc_nvenc (cq 18)".into(),
                        vec![
                            "-c:v".into(),
                            "hevc_nvenc".into(),
                            "-rc".into(),
                            "vbr".into(),
                            "-cq".into(),
                            "18".into(),
                            "-preset".into(),
                            "p5".into(),
                        ],
                    )
                } else if report.qsv_available {
                    (
                        "hevc_qsv (icq 18)".into(),
                        vec![
                            "-c:v".into(),
                            "hevc_qsv".into(),
                            "-global_quality".into(),
                            "18".into(),
                        ],
                    )
                } else if report.amf_available {
                    (
                        "hevc_amf (cqp 18)".into(),
                        vec![
                            "-c:v".into(),
                            "hevc_amf".into(),
                            "-rc".into(),
                            "cqp".into(),
                            "-qp_i".into(),
                            "18".into(),
                            "-qp_p".into(),
                            "18".into(),
                        ],
                    )
                } else {
                    (
                        "libx265 (crf 18)".into(),
                        vec![
                            "-c:v".into(),
                            "libx265".into(),
                            "-crf".into(),
                            "18".into(),
                            "-preset".into(),
                            "medium".into(),
                        ],
                    )
                }
            }
            // Mode 3: Smart Compression (balanced size reduction & broad compatibility)
            _ => {
                if output_format == "webm" {
                    return (
                        "libsvtav1 (crf 26)".into(),
                        vec![
                            "-c:v".into(),
                            "libsvtav1".into(),
                            "-crf".into(),
                            "26".into(),
                            "-preset".into(),
                            "7".into(),
                        ],
                    );
                }
                if report.nvenc_available {
                    (
                        "hevc_nvenc (cq 24)".into(),
                        vec![
                            "-c:v".into(),
                            "hevc_nvenc".into(),
                            "-rc".into(),
                            "vbr".into(),
                            "-cq".into(),
                            "24".into(),
                            "-preset".into(),
                            "p4".into(),
                        ],
                    )
                } else if report.qsv_available {
                    (
                        "hevc_qsv (icq 24)".into(),
                        vec![
                            "-c:v".into(),
                            "hevc_qsv".into(),
                            "-global_quality".into(),
                            "24".into(),
                        ],
                    )
                } else if report.amf_available {
                    (
                        "hevc_amf (cqp 24)".into(),
                        vec![
                            "-c:v".into(),
                            "hevc_amf".into(),
                            "-rc".into(),
                            "cqp".into(),
                            "-qp_i".into(),
                            "24".into(),
                            "-qp_p".into(),
                            "24".into(),
                        ],
                    )
                } else {
                    (
                        "libx265 (crf 24)".into(),
                        vec![
                            "-c:v".into(),
                            "libx265".into(),
                            "-crf".into(),
                            "24".into(),
                            "-preset".into(),
                            "fast".into(),
                        ],
                    )
                }
            }
        }
    }

    /// Computes a non-destructive output path (`<stem>_compressed.<ext>`) that NEVER
    /// overwrites the source file unless explicitly confirmed.
    pub fn build_safe_output_path(
        input_path: &Path,
        output_folder: &str,
        output_format: &str,
        allow_overwrite: bool,
    ) -> PathBuf {
        let dir = resolve_output_path(output_folder);
        let _ = std::fs::create_dir_all(&dir);

        let stem = input_path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("video");
        let ext = output_format.to_lowercase();

        let mut candidate = dir.join(format!("{stem}_compressed.{ext}"));
        if allow_overwrite && candidate != input_path {
            return candidate;
        }

        let mut suffix = 2u32;
        while candidate.exists() || candidate == input_path {
            candidate = dir.join(format!("{stem}_compressed_{suffix}.{ext}"));
            suffix += 1;
        }
        candidate
    }

    /// Starts an asynchronous FFmpeg compression job streaming `-progress pipe:1` events.
    pub fn start_job(
        self: &Arc<Self>,
        app: AppHandle,
        req: CompressionRequest,
    ) -> CompressionStartResult {
        let input = PathBuf::from(&req.input_path);
        if req.input_path.trim().is_empty() || !input.exists() {
            return CompressionStartResult {
                job_id: None,
                output_path: None,
                error_code: Some("FILE_ACCESS_DENIED".into()),
                detail: Some("Input video file does not exist or cannot be read.".into()),
            };
        }

        let job_id = req.job_id.unwrap_or_else(|| {
            let ms = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_millis())
                .unwrap_or(0);
            format!("af-comp-{ms}")
        });

        let final_path = Self::build_safe_output_path(
            &input,
            &req.output_folder,
            &req.output_format,
            req.allow_overwrite.unwrap_or(false),
        );
        let temp_path = final_path.with_extension(format!("af_part.{}", req.output_format));

        let source_size = std::fs::metadata(&input).map(|m| m.len()).unwrap_or(0);
        let total_duration_us = self
            .probe_video(&req.input_path)
            .ok()
            .and_then(|m| m.duration_seconds)
            .map(|sec| (sec * 1_000_000.0) as u64)
            .unwrap_or(0);

        let enc_report = probe_available_encoders(None);
        let (encoder_used, video_args) =
            Self::build_mode_args(&req.mode, &req.output_format, &enc_report);

        let ffmpeg = Self::resolve_sidecar("ffmpeg");
        let mut cmd = Command::new(&ffmpeg);
        cmd.args(["-y", "-i", &req.input_path, "-progress", "pipe:1", "-nostats"]);
        cmd.args(&video_args);
        if req.output_format.eq_ignore_ascii_case("webm") {
            cmd.args(["-c:a", "libopus", "-b:a", "160k"]);
        } else {
            cmd.args(["-c:a", "copy"]);
        }
        if req.output_format.eq_ignore_ascii_case("mp4") {
            cmd.args(["-movflags", "+faststart"]);
        }
        cmd.arg(temp_path.to_string_lossy().as_ref());
        cmd.stdout(Stdio::piped()).stderr(Stdio::null());

        let mut child = match cmd.spawn() {
            Ok(c) => c,
            Err(e) => {
                return CompressionStartResult {
                    job_id: Some(job_id),
                    output_path: None,
                    error_code: Some("MISSING_FFMPEG_BINARY".into()),
                    detail: Some(format!("Failed to launch FFmpeg ({encoder_used}): {e}")),
                };
            }
        };

        let stdout = child.stdout.take();
        {
            let mut map = self.active_jobs.lock().unwrap();
            map.insert(
                job_id.clone(),
                ActiveJobHandle {
                    child,
                    temp_path: temp_path.clone(),
                    cancelled: false,
                },
            );
        }

        let service = Arc::clone(self);
        let job_id_bg = job_id.clone();
        let final_path_str = final_path.to_string_lossy().to_string();
        let temp_path_bg = temp_path.clone();

        info!("Started AFTER FREAM compression job {job_id} using {encoder_used}");

        std::thread::spawn(move || {
            let mut last_speed = "—".to_string();
            let mut last_progress = 0.0f64;

            if let Some(out) = stdout {
                let reader = BufReader::new(out);
                for line in reader.lines().map_while(Result::ok) {
                    if let Some(val) = line.strip_prefix("out_time_us=") {
                        if let Ok(us) = val.trim().parse::<u64>() {
                            if total_duration_us > 0 {
                                last_progress =
                                    ((us as f64 / total_duration_us as f64) * 100.0).min(99.0);
                            }
                        }
                    } else if let Some(val) = line.strip_prefix("speed=") {
                        let clean = val.trim();
                        if !clean.is_empty() && clean != "N/A" {
                            last_speed = clean.to_string();
                        }
                    } else if line.starts_with("progress=continue") {
                        let eta = estimate_eta_label(
                            total_duration_us,
                            last_progress,
                            &last_speed,
                        );
                        let _ = app.emit(
                            "compression-progress",
                            CompressionProgressEvent {
                                job_id: job_id_bg.clone(),
                                status: "running".into(),
                                progress: last_progress.round(),
                                speed_label: last_speed.clone(),
                                eta_label: eta,
                                output_path: Some(final_path_str.clone()),
                                output_size_bytes: None,
                                saved_percent: None,
                                error_message: None,
                            },
                        );
                    }
                }
            }

            // Wait for exit and finalize atomically
            let (was_cancelled, exit_ok) = {
                let mut map = service.active_jobs.lock().unwrap();
                if let Some(mut handle) = map.remove(&job_id_bg) {
                    let ok = handle.child.wait().map(|s| s.success()).unwrap_or(false);
                    (handle.cancelled, ok)
                } else {
                    (true, false)
                }
            };

            if was_cancelled {
                let _ = std::fs::remove_file(&temp_path_bg);
                let _ = app.emit(
                    "compression-progress",
                    CompressionProgressEvent {
                        job_id: job_id_bg,
                        status: "cancelled".into(),
                        progress: last_progress.round(),
                        speed_label: "—".into(),
                        eta_label: "—".into(),
                        output_path: None,
                        output_size_bytes: None,
                        saved_percent: None,
                        error_message: None,
                    },
                );
                return;
            }

            if exit_ok && temp_path_bg.exists() {
                if let Err(err) = std::fs::rename(&temp_path_bg, &final_path) {
                    warn!("Rename failed, falling back to copy+remove: {err}");
                    let _ = std::fs::copy(&temp_path_bg, &final_path);
                    let _ = std::fs::remove_file(&temp_path_bg);
                }
                let out_size = std::fs::metadata(&final_path).map(|m| m.len()).unwrap_or(0);
                let saved_pct = if source_size > 0 {
                    (((source_size as f64 - out_size as f64) / source_size as f64) * 100.0).round()
                        as i32
                } else {
                    0
                };
                let _ = app.emit(
                    "compression-progress",
                    CompressionProgressEvent {
                        job_id: job_id_bg,
                        status: "completed".into(),
                        progress: 100.0,
                        speed_label: last_speed,
                        eta_label: "0s".into(),
                        output_path: Some(final_path_str),
                        output_size_bytes: Some(out_size),
                        saved_percent: Some(saved_pct),
                        error_message: None,
                    },
                );
            } else {
                let _ = std::fs::remove_file(&temp_path_bg);
                let _ = app.emit(
                    "compression-progress",
                    CompressionProgressEvent {
                        job_id: job_id_bg,
                        status: "failed".into(),
                        progress: last_progress.round(),
                        speed_label: "—".into(),
                        eta_label: "—".into(),
                        output_path: None,
                        output_size_bytes: None,
                        saved_percent: None,
                        error_message: Some(
                            "COMPRESSION_FAILED: FFmpeg exited abnormally. Check disk space or source integrity."
                                .into(),
                        ),
                    },
                );
            }
        });

        CompressionStartResult {
            job_id: Some(job_id),
            output_path: Some(final_path.to_string_lossy().to_string()),
            error_code: None,
            detail: None,
        }
    }

    /// Cleanly kills FFmpeg for `job_id` and removes the partial temporary output file.
    pub fn cancel_job(&self, job_id: &str) -> bool {
        let mut map = self.active_jobs.lock().unwrap();
        if let Some(handle) = map.get_mut(job_id) {
            handle.cancelled = true;
            let _ = handle.child.kill();
            let _ = std::fs::remove_file(&handle.temp_path);
            return true;
        }
        false
    }
}

fn parse_fraction_fps(raw: &str) -> Option<f64> {
    if let Some((num, den)) = raw.split_once('/') {
        let n: f64 = num.parse().ok()?;
        let d: f64 = den.parse().ok()?;
        if d > 0.0 {
            return Some((n / d * 100.0).round() / 100.0);
        }
    }
    raw.parse::<f64>().ok()
}

fn estimate_eta_label(total_us: u64, progress_pct: f64, speed_label: &str) -> String {
    if total_us == 0 || progress_pct <= 0.5 {
        return "—".into();
    }
    let speed_x = speed_label
        .trim_end_matches('x')
        .parse::<f64>()
        .unwrap_or(1.0)
        .max(0.1);
    let remaining_sec = ((total_us as f64 / 1_000_000.0) * (1.0 - progress_pct / 100.0) / speed_x)
        .max(0.0)
        .round() as u64;
    if remaining_sec >= 60 {
        format!("{}m {}s", remaining_sec / 60, remaining_sec % 60)
    } else {
        format!("{remaining_sec}s")
    }
}
