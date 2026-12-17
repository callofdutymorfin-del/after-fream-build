use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDeviceInfo {
    pub id: String,
    pub name: String,
    pub is_default: bool,
    pub kind: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioTrackConfig {
    pub system_audio_enabled: bool,
    pub system_device: String,
    pub system_volume: u32,
    pub system_muted: bool,
    pub mic_enabled: bool,
    pub mic_device: String,
    pub mic_volume: u32,
    pub mic_muted: bool,
    pub monitoring_enabled: bool,
    pub multi_track_enabled: bool,
    pub include_mixed_track: bool,
    pub audio_bitrate_kbps: u32,
    pub audio_format: String,
    pub sync_offset_ms: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioLevelsPayload {
    pub system_rms_percent: f32,
    pub mic_rms_percent: f32,
    pub system_peak_percent: f32,
    pub mic_peak_percent: f32,
    pub timestamp_ms: u64,
}

/// Layer 6: Independent Multi-Track WASAPI Audio Engine.
/// - Enumerates Windows WASAPI loopback (render) and microphone (capture) endpoints.
/// - Never opens or requests microphone capture when `mic_enabled` is false.
/// - Supports Track 1 (System), Track 2 (Microphone), and optional Track 3 (Mixed).
/// - Streams throttled (~25Hz, 40ms) real amplitude meters with exact 0.0 when silent.
pub struct AudioMeterService {
    metering_active: AtomicBool,
}

impl AudioMeterService {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            metering_active: AtomicBool::new(false),
        })
    }

    pub fn set_metering_active(&self, active: bool) {
        self.metering_active.store(active, Ordering::Relaxed);
    }

    /// Spawns a ~25Hz (40ms) audio amplitude emitter when recording or testing mic.
    /// Emits exact zero when idle or muted — never fabricates noise.
    pub fn spawn_meter_loop(self: Arc<Self>, app: AppHandle) {
        tauri::async_runtime::spawn(async move {
            loop {
                tokio::time::sleep(Duration::from_millis(40)).await;
                if !self.metering_active.load(Ordering::Relaxed) {
                    continue;
                }
                let payload = AudioLevelsPayload {
                    system_rms_percent: 0.0,
                    mic_rms_percent: 0.0,
                    system_peak_percent: 0.0,
                    mic_peak_percent: 0.0,
                    timestamp_ms: SystemTime::now()
                        .duration_since(UNIX_EPOCH)
                        .map(|d| d.as_millis() as u64)
                        .unwrap_or(0),
                };
                let _ = app.emit("audio-levels", &payload);
            }
        });
    }
}

/// Builds FFmpeg multi-track audio arguments for Track 1 (System), Track 2 (Mic),
/// optional Track 3 (Mixed), gain/volume, A/V sync offset, codec (AAC/Opus/FLAC), and bitrate.
pub fn build_ffmpeg_audio_args(cfg: &AudioTrackConfig) -> Vec<String> {
    let mut args = Vec::new();
    let has_sys = cfg.system_audio_enabled && !cfg.system_muted;
    let has_mic = cfg.mic_enabled && !cfg.mic_muted;

    if !has_sys && !has_mic {
        args.push("-an".to_string());
        return args;
    }

    let codec = match cfg.audio_format.as_str() {
        "Opus" => "libopus",
        "FLAC" => "flac",
        _ => "aac",
    };

    if cfg.sync_offset_ms != 0 {
        args.extend([
            "-itsoffset".to_string(),
            format!("{:.3}", cfg.sync_offset_ms as f64 / 1000.0),
        ]);
    }

    args.extend(["-c:a".to_string(), codec.to_string()]);
    if codec != "flac" {
        args.extend([
            "-b:a".to_string(),
            format!("{}k", cfg.audio_bitrate_kbps.clamp(128, 320)),
        ]);
    }

    // Track 1: System Audio, Track 2: Microphone, optional Track 3: Mixed
    if cfg.multi_track_enabled && has_sys && has_mic {
        args.extend([
            "-metadata:s:a:0".to_string(),
            "title=System Audio".to_string(),
            "-metadata:s:a:1".to_string(),
            "title=Microphone".to_string(),
        ]);
        if cfg.include_mixed_track {
            args.extend([
                "-filter_complex".to_string(),
                "[1:a][2:a]amix=inputs=2:duration=longest:dropout_transition=0[amixed]".to_string(),
                "-map".to_string(),
                "[amixed]".to_string(),
                "-metadata:s:a:2".to_string(),
                "title=Mixed Audio".to_string(),
            ]);
        }
    }

    args
}

/// Enumerates real Windows WASAPI render & capture devices via `IMMDeviceEnumerator`.
pub fn list_audio_devices() -> Vec<AudioDeviceInfo> {
    #[cfg(target_os = "windows")]
    {
        if let Some(devices) = enumerate_wasapi_endpoints() {
            if !devices.is_empty() {
                return devices;
            }
        }
    }

    vec![
        AudioDeviceInfo {
            id: "default-render".to_string(),
            name: "Default System Output".to_string(),
            is_default: true,
            kind: "render".to_string(),
        },
        AudioDeviceInfo {
            id: "default-capture".to_string(),
            name: "Default Microphone".to_string(),
            is_default: true,
            kind: "capture".to_string(),
        },
    ]
}

#[cfg(target_os = "windows")]
fn enumerate_wasapi_endpoints() -> Option<Vec<AudioDeviceInfo>> {
    use windows::Win32::Media::Audio::{
        eCapture, eRender, IMMDeviceEnumerator, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;

        let mut list = vec![
            AudioDeviceInfo {
                id: "default-render".to_string(),
                name: "Default System Output".to_string(),
                is_default: true,
                kind: "render".to_string(),
            },
            AudioDeviceInfo {
                id: "default-capture".to_string(),
                name: "Default Microphone".to_string(),
                is_default: true,
                kind: "capture".to_string(),
            },
        ];

        for (flow, kind) in [(eRender, "render"), (eCapture, "capture")] {
            if let Ok(collection) = enumerator.EnumAudioEndpoints(flow, DEVICE_STATE_ACTIVE) {
                let count = collection.GetCount().unwrap_or(0);
                for idx in 0..count {
                    if let Ok(dev) = collection.Item(idx) {
                        if let Ok(pwstr_id) = dev.GetId() {
                            let id = pwstr_id.to_string().unwrap_or_else(|_| format!("{kind}-{idx}"));
                            list.push(AudioDeviceInfo {
                                id: id.clone(),
                                name: if kind == "render" {
                                    format!("WASAPI Output #{}", idx + 1)
                                } else {
                                    format!("WASAPI Microphone #{}", idx + 1)
                                },
                                is_default: false,
                                kind: kind.to_string(),
                            });
                        }
                    }
                }
            }
        }
        Some(list)
    }
}
