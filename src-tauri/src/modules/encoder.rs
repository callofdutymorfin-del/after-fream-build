use serde::{Deserialize, Serialize};
use std::process::Command;
use tracing::{info, warn};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CodecAvailability {
    pub codec: String,
    pub label: String,
    pub nvenc: bool,
    pub qsv: bool,
    pub amf: bool,
    pub software: bool,
    pub recommended_backend: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EncoderProbeReport {
    pub probed: bool,
    pub gpu_name: Option<String>,
    pub nvenc_available: bool,
    pub qsv_available: bool,
    pub amf_available: bool,
    pub software_available: bool,
    pub codecs: Vec<CodecAvailability>,
    pub supported_fps: Vec<u32>,
    pub recommended_encoder: String,
}

#[derive(Debug, Clone, Default)]
struct DxgiGpuInfo {
    name: Option<String>,
    has_nvidia: bool,
    has_intel: bool,
    has_amd: bool,
}

/// Layer 5: Real Hardware Encoder Probing & Safe Selection.
/// Combines DXGI GPU adapter enumeration with `ffmpeg -hide_banner -encoders` probing.
/// Never forces an unavailable hardware encoder.
pub fn probe_available_encoders(ffmpeg_path: Option<&str>) -> EncoderProbeReport {
    let gpu = enumerate_dxgi_gpu();
    let ffmpeg_output = run_ffmpeg_encoder_list(ffmpeg_path.unwrap_or("ffmpeg"));

    let has_enc = |name: &str| -> bool {
        ffmpeg_output
            .as_deref()
            .map(|out| out.contains(name))
            .unwrap_or(false)
    };

    // Require BOTH GPU vendor presence (via DXGI on Windows) AND FFmpeg encoder support
    let nvenc_h264 = gpu.has_nvidia && has_enc("h264_nvenc");
    let nvenc_hevc = gpu.has_nvidia && has_enc("hevc_nvenc");
    let nvenc_av1 = gpu.has_nvidia && has_enc("av1_nvenc");

    let qsv_h264 = gpu.has_intel && has_enc("h264_qsv");
    let qsv_hevc = gpu.has_intel && has_enc("hevc_qsv");
    let qsv_av1 = gpu.has_intel && has_enc("av1_qsv");

    let amf_h264 = gpu.has_amd && has_enc("h264_amf");
    let amf_hevc = gpu.has_amd && has_enc("hevc_amf");
    let amf_av1 = gpu.has_amd && has_enc("av1_amf");

    let sw_h264 = ffmpeg_output.is_none() || has_enc("libx264");
    let sw_hevc = ffmpeg_output.is_none() || has_enc("libx265");
    let sw_av1 = ffmpeg_output.is_none() || has_enc("libsvtav1");

    let pick_backend = |nv: bool, qs: bool, am: bool| -> String {
        if nv {
            "nvenc".to_string()
        } else if qs {
            "qsv".to_string()
        } else if am {
            "amf".to_string()
        } else {
            "software".to_string()
        }
    };

    let nvenc_available = nvenc_h264 || nvenc_hevc || nvenc_av1;
    let qsv_available = qsv_h264 || qsv_hevc || qsv_av1;
    let amf_available = amf_h264 || amf_hevc || amf_av1;
    let software_available = sw_h264 || sw_hevc || sw_av1;

    let recommended_encoder = if nvenc_available {
        "nvenc".to_string()
    } else if qsv_available {
        "qsv".to_string()
    } else if amf_available {
        "amf".to_string()
    } else {
        "software".to_string()
    };

    let supported_fps = if nvenc_available || qsv_available || amf_available {
        vec![24, 30, 48, 60, 90, 120, 144, 165, 240]
    } else {
        vec![24, 30, 48, 60]
    };

    info!(
        "Hardware encoder probe complete: gpu={:?}, nvenc={}, qsv={}, amf={}, recommended={}",
        gpu.name, nvenc_available, qsv_available, amf_available, recommended_encoder
    );

    EncoderProbeReport {
        probed: true,
        gpu_name: gpu.name,
        nvenc_available,
        qsv_available,
        amf_available,
        software_available,
        codecs: vec![
            CodecAvailability {
                codec: "h264".to_string(),
                label: "H.264 / AVC".to_string(),
                nvenc: nvenc_h264,
                qsv: qsv_h264,
                amf: amf_h264,
                software: sw_h264,
                recommended_backend: pick_backend(nvenc_h264, qsv_h264, amf_h264),
            },
            CodecAvailability {
                codec: "h265".to_string(),
                label: "H.265 / HEVC".to_string(),
                nvenc: nvenc_hevc,
                qsv: qsv_hevc,
                amf: amf_hevc,
                software: sw_hevc,
                recommended_backend: pick_backend(nvenc_hevc, qsv_hevc, amf_hevc),
            },
            CodecAvailability {
                codec: "av1".to_string(),
                label: "AV1".to_string(),
                nvenc: nvenc_av1,
                qsv: qsv_av1,
                amf: amf_av1,
                software: sw_av1,
                recommended_backend: pick_backend(nvenc_av1, qsv_av1, amf_av1),
            },
        ],
        supported_fps,
        recommended_encoder,
    }
}

/// Safely resolves the concrete FFmpeg video encoder name, guaranteeing we NEVER force an
/// unavailable hardware encoder.
pub fn resolve_ffmpeg_video_encoder(
    codec: &str,
    requested_backend: &str,
    report: &EncoderProbeReport,
) -> Result<&'static str, &'static str> {
    let cap = report
        .codecs
        .iter()
        .find(|c| c.codec == codec)
        .ok_or("INVALID_SETTINGS")?;

    let backend = if requested_backend == "auto" {
        cap.recommended_backend.as_str()
    } else {
        requested_backend
    };

    match (codec, backend) {
        ("h264", "nvenc") if cap.nvenc => Ok("h264_nvenc"),
        ("h264", "qsv") if cap.qsv => Ok("h264_qsv"),
        ("h264", "amf") if cap.amf => Ok("h264_amf"),
        ("h264", "software") if cap.software => Ok("libx264"),

        ("h265", "nvenc") if cap.nvenc => Ok("hevc_nvenc"),
        ("h265", "qsv") if cap.qsv => Ok("hevc_qsv"),
        ("h265", "amf") if cap.amf => Ok("hevc_amf"),
        ("h265", "software") if cap.software => Ok("libx265"),

        ("av1", "nvenc") if cap.nvenc => Ok("av1_nvenc"),
        ("av1", "qsv") if cap.qsv => Ok("av1_qsv"),
        ("av1", "amf") if cap.amf => Ok("av1_amf"),
        ("av1", "software") if cap.software => Ok("libsvtav1"),

        (_, "auto") => Ok("libx264"),
        _ => Err("ENCODER_UNAVAILABLE"),
    }
}

fn run_ffmpeg_encoder_list(ffmpeg_bin: &str) -> Option<String> {
    match Command::new(ffmpeg_bin)
        .args(["-hide_banner", "-encoders"])
        .output()
    {
        Ok(out) if out.status.success() => Some(String::from_utf8_lossy(&out.stdout).to_string()),
        Ok(_) => {
            warn!("FFmpeg encoder probe returned non-zero status");
            None
        }
        Err(_) => None,
    }
}

fn enumerate_dxgi_gpu() -> DxgiGpuInfo {
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::Graphics::Dxgi::{CreateDXGIFactory1, IDXGIFactory4};

        let mut info = DxgiGpuInfo::default();
        unsafe {
            if let Ok(factory) = CreateDXGIFactory1::<IDXGIFactory4>() {
                let mut idx = 0;
                while let Ok(adapter) = factory.EnumAdapters1(idx) {
                    if let Ok(desc) = adapter.GetDesc1() {
                        // Skip Microsoft Basic Render Driver (software adapter flag 0x2)
                        if (desc.Flags & 2) == 0 {
                            let len = desc
                                .Description
                                .iter()
                                .position(|&c| c == 0)
                                .unwrap_or(desc.Description.len());
                            let name = String::from_utf16_lossy(&desc.Description[..len]);
                            if info.name.is_none() {
                                info.name = Some(name);
                            }
                            match desc.VendorId {
                                0x10DE => info.has_nvidia = true,
                                0x8086 => info.has_intel = true,
                                0x1002 | 0x1022 => info.has_amd = true,
                                _ => {}
                            }
                        }
                    }
                    idx += 1;
                }
            }
        }
        return info;
    }

    #[cfg(not(target_os = "windows"))]
    {
        DxgiGpuInfo::default()
    }
}
