use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::RwLock;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetrySample {
    pub cpu_percent: Option<f32>,
    pub process_cpu_percent: Option<f32>,
    pub gpu_percent: Option<f32>,
    pub gpu_encoder_percent: Option<f32>,
    pub ram_used_gb: Option<f32>,
    pub ram_total_gb: Option<f32>,
    pub process_ram_mb: Option<f32>,
    pub vram_used_gb: Option<f32>,
    pub vram_budget_gb: Option<f32>,
    pub recording_fps: Option<f32>,
    pub dropped_frames_percent: Option<f32>,
    pub active_recording_bytes: Option<u64>,
    pub timestamp_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioLevelSample {
    pub system_rms_db: f32,
    pub mic_rms_db: f32,
}

pub struct TelemetryManager {
    polling_ms: AtomicU64,
    recording_active: AtomicBool,
    latest_sample: RwLock<Option<TelemetrySample>>,
    recording_fps_bits: AtomicU64,
    dropped_pct_bits: AtomicU64,
    active_recording_bytes: AtomicU64,
}

impl TelemetryManager {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            polling_ms: AtomicU64::new(1000),
            recording_active: AtomicBool::new(false),
            latest_sample: RwLock::new(None),
            recording_fps_bits: AtomicU64::new(0),
            dropped_pct_bits: AtomicU64::new(0),
            active_recording_bytes: AtomicU64::new(0),
        })
    }

    pub fn set_polling_interval(&self, interval_ms: u64) {
        let clamped = match interval_ms {
            500 => 500,
            2000 => 2000,
            _ => 1000,
        };
        self.polling_ms.store(clamped, Ordering::Relaxed);
    }

    pub fn set_recording_stats(&self, active: bool, fps: f32, dropped_pct: f32, file_bytes: u64) {
        self.recording_active.store(active, Ordering::Relaxed);
        self.recording_fps_bits
            .store((fps as f64).to_bits(), Ordering::Relaxed);
        self.dropped_pct_bits
            .store((dropped_pct as f64).to_bits(), Ordering::Relaxed);
        self.active_recording_bytes
            .store(file_bytes, Ordering::Relaxed);
    }

    pub async fn get_latest(&self) -> Option<TelemetrySample> {
        self.latest_sample.read().await.clone()
    }

    /// Spawns the lightweight background OS telemetry collector.
    /// Automatically pauses sampling when the main window is minimized and no recording is active.
    pub fn spawn_background_loop(self: Arc<Self>, app: AppHandle) {
        tauri::async_runtime::spawn(async move {
            let mut sys = System::new_all();
            let current_pid = Pid::from_u32(std::process::id());
            #[cfg(target_os = "windows")]
            let mut pdh_collector = windows_gpu::PdhGpuCollector::try_new();
            #[cfg(target_os = "windows")]
            let nvml = windows_gpu::NvmlDynamicHandle::try_load();

            loop {
                let interval = self.polling_ms.load(Ordering::Relaxed);
                tokio::time::sleep(Duration::from_millis(interval)).await;

                let is_recording = self.recording_active.load(Ordering::Relaxed);
                let is_minimized = app
                    .get_webview_window("main")
                    .and_then(|w| w.is_minimized().ok())
                    .unwrap_or(false);

                // Pause polling completely when minimized and idle to keep overhead near 0%
                if is_minimized && !is_recording {
                    continue;
                }

                sys.refresh_cpu_usage();
                sys.refresh_memory();
                sys.refresh_processes_specifics(
                    ProcessesToUpdate::Some(&[current_pid]),
                    true,
                    ProcessRefreshKind::nothing().with_cpu().with_memory(),
                );

                let cpu_percent = Some(sys.global_cpu_usage().clamp(0.0, 100.0));
                let ram_total_gb = Some((sys.total_memory() as f64 / 1_073_741_824.0) as f32);
                let ram_used_gb = Some((sys.used_memory() as f64 / 1_073_741_824.0) as f32);

                let (process_cpu_percent, process_ram_mb) = match sys.process(current_pid) {
                    Some(proc_info) => (
                        Some(proc_info.cpu_usage().clamp(0.0, 100.0)),
                        Some(
                            query_process_working_set_mb()
                                .unwrap_or((proc_info.memory() as f64 / 1_048_576.0) as f32),
                        ),
                    ),
                    None => (None, query_process_working_set_mb()),
                };

                #[cfg(target_os = "windows")]
                let (gpu_percent, gpu_encoder_percent, vram_used_gb, vram_budget_gb) = {
                    let (pdh_3d, pdh_enc) = pdh_collector
                        .as_mut()
                        .map(|c| c.sample())
                        .unwrap_or((None, None));
                    let (nvml_gpu, nvml_enc) = nvml
                        .as_ref()
                        .map(|n| n.sample_utilization())
                        .unwrap_or((None, None));
                    let (vram_used, vram_budget) = windows_gpu::query_dxgi_vram_gb();

                    (
                        nvml_gpu.or(pdh_3d),
                        nvml_enc.or(pdh_enc),
                        vram_used,
                        vram_budget,
                    )
                };

                #[cfg(not(target_os = "windows"))]
                let (gpu_percent, gpu_encoder_percent, vram_used_gb, vram_budget_gb): (
                    Option<f32>,
                    Option<f32>,
                    Option<f32>,
                    Option<f32>,
                ) = (None, None, None, None);

                let (recording_fps, dropped_frames_percent, active_recording_bytes) = if is_recording
                {
                    let fps = f64::from_bits(self.recording_fps_bits.load(Ordering::Relaxed)) as f32;
                    let drop_pct =
                        f64::from_bits(self.dropped_pct_bits.load(Ordering::Relaxed)) as f32;
                    let bytes = self.active_recording_bytes.load(Ordering::Relaxed);
                    (Some(fps), Some(drop_pct), Some(bytes))
                } else {
                    (None, None, None)
                };

                let timestamp_ms = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_millis() as u64)
                    .unwrap_or(0);

                let sample = TelemetrySample {
                    cpu_percent,
                    process_cpu_percent,
                    gpu_percent,
                    gpu_encoder_percent,
                    ram_used_gb,
                    ram_total_gb,
                    process_ram_mb,
                    vram_used_gb,
                    vram_budget_gb,
                    recording_fps,
                    dropped_frames_percent,
                    active_recording_bytes,
                    timestamp_ms,
                };

                *self.latest_sample.write().await = Some(sample.clone());
                let _ = app.emit("telemetry-update", &sample);
            }
        });
    }
}

/// Reads real Win32 `GetProcessMemoryInfo` working set size in MB when on Windows.
fn query_process_working_set_mb() -> Option<f32> {
    #[cfg(target_os = "windows")]
    {
        use std::mem::size_of;
        use windows::Win32::System::ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS};
        use windows::Win32::System::Threading::GetCurrentProcess;

        let mut counters = PROCESS_MEMORY_COUNTERS::default();
        let ok = unsafe {
            GetProcessMemoryInfo(
                GetCurrentProcess(),
                &mut counters,
                size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
            )
            .is_ok()
        };
        if ok {
            return Some((counters.WorkingSetSize as f64 / 1_048_576.0) as f32);
        }
    }
    None
}

#[cfg(target_os = "windows")]
mod windows_gpu {
    use libloading::{Library, Symbol};
    use std::ffi::c_void;
    use windows::core::{Interface, w};
    use windows::Win32::Graphics::Dxgi::{
        CreateDXGIFactory1, IDXGIAdapter3, IDXGIFactory4, DXGI_MEMORY_SEGMENT_GROUP_LOCAL,
        DXGI_QUERY_VIDEO_MEMORY_INFO,
    };
    use windows::Win32::System::Performance::{
        PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData, PdhGetFormattedCounterValue,
        PdhOpenQueryW, PDH_FMT_COUNTERVALUE, PDH_FMT_DOUBLE,
    };

    /// Queries real GPU local VRAM usage and budget via `IDXGIAdapter3::QueryVideoMemoryInfo`.
    pub fn query_dxgi_vram_gb() -> (Option<f32>, Option<f32>) {
        unsafe {
            let Ok(factory) = CreateDXGIFactory1::<IDXGIFactory4>() else {
                return (None, None);
            };
            let Ok(adapter1) = factory.EnumAdapters1(0) else {
                return (None, None);
            };
            let Ok(adapter3) = adapter1.cast::<IDXGIAdapter3>() else {
                return (None, None);
            };
            let mut info = DXGI_QUERY_VIDEO_MEMORY_INFO::default();
            if adapter3
                .QueryVideoMemoryInfo(0, DXGI_MEMORY_SEGMENT_GROUP_LOCAL, &mut info)
                .is_ok()
            {
                let used_gb = (info.CurrentUsage as f64 / 1_073_741_824.0) as f32;
                let budget_gb = (info.Budget as f64 / 1_073_741_824.0) as f32;
                return (Some(used_gb), Some(budget_gb));
            }
        }
        (None, None)
    }

    /// Real Windows PDH counters for `\GPU Engine(*engtype_3D*)\Utilization Percentage`
    /// and `\GPU Engine(*engtype_VideoEncode*)\Utilization Percentage`.
    pub struct PdhGpuCollector {
        query: isize,
        counter_3d: isize,
        counter_enc: isize,
    }

    impl PdhGpuCollector {
        pub fn try_new() -> Option<Self> {
            unsafe {
                let mut query: isize = 0;
                if PdhOpenQueryW(None, 0, &mut query) != 0 {
                    return None;
                }
                let mut counter_3d: isize = 0;
                let mut counter_enc: isize = 0;
                let _ = PdhAddEnglishCounterW(
                    query,
                    w!(r"\GPU Engine(*engtype_3D*)\Utilization Percentage"),
                    0,
                    &mut counter_3d,
                );
                let _ = PdhAddEnglishCounterW(
                    query,
                    w!(r"\GPU Engine(*engtype_VideoEncode*)\Utilization Percentage"),
                    0,
                    &mut counter_enc,
                );
                let _ = PdhCollectQueryData(query);
                Some(Self {
                    query,
                    counter_3d,
                    counter_enc,
                })
            }
        }

        pub fn sample(&mut self) -> (Option<f32>, Option<f32>) {
            unsafe {
                if PdhCollectQueryData(self.query) != 0 {
                    return (None, None);
                }
                let read_counter = |handle: isize| -> Option<f32> {
                    if handle == 0 {
                        return None;
                    }
                    let mut val = PDH_FMT_COUNTERVALUE::default();
                    if PdhGetFormattedCounterValue(handle, PDH_FMT_DOUBLE, None, &mut val) == 0 {
                        let d = val.Anonymous.doubleValue;
                        if d.is_finite() {
                            return Some((d as f32).clamp(0.0, 100.0));
                        }
                    }
                    None
                };
                (read_counter(self.counter_3d), read_counter(self.counter_enc))
            }
        }
    }

    impl Drop for PdhGpuCollector {
        fn drop(&mut self) {
            unsafe {
                let _ = PdhCloseQuery(self.query);
            }
        }
    }

    #[repr(C)]
    struct NvmlUtilization {
        gpu: u32,
        memory: u32,
    }

    /// Optional dynamic NVML loader (`nvml.dll`) via `libloading` — zero hard compile dependency,
    /// cleanly skipped on AMD/Intel systems.
    pub struct NvmlDynamicHandle {
        _lib: Library,
        device: *mut c_void,
        get_util: unsafe extern "C" fn(*mut c_void, *mut NvmlUtilization) -> i32,
        get_enc_util: unsafe extern "C" fn(*mut c_void, *mut u32, *mut u32) -> i32,
    }

    unsafe impl Send for NvmlDynamicHandle {}
    unsafe impl Sync for NvmlDynamicHandle {}

    impl NvmlDynamicHandle {
        pub fn try_load() -> Option<Self> {
            unsafe {
                let lib = Library::new("nvml.dll").ok()?;
                let init: Symbol<unsafe extern "C" fn() -> i32> = lib.get(b"nvmlInit_v2").ok()?;
                if init() != 0 {
                    return None;
                }
                let get_dev: Symbol<unsafe extern "C" fn(u32, *mut *mut c_void) -> i32> =
                    lib.get(b"nvmlDeviceGetHandleByIndex_v2").ok()?;
                let mut device: *mut c_void = std::ptr::null_mut();
                if get_dev(0, &mut device) != 0 || device.is_null() {
                    return None;
                }
                let get_util: unsafe extern "C" fn(*mut c_void, *mut NvmlUtilization) -> i32 =
                    *lib.get(b"nvmlDeviceGetUtilizationRates").ok()?;
                let get_enc_util: unsafe extern "C" fn(*mut c_void, *mut u32, *mut u32) -> i32 =
                    *lib.get(b"nvmlDeviceGetEncoderUtilization").ok()?;
                Some(Self {
                    _lib: lib,
                    device,
                    get_util,
                    get_enc_util,
                })
            }
        }

        pub fn sample_utilization(&self) -> (Option<f32>, Option<f32>) {
            unsafe {
                let mut util = NvmlUtilization { gpu: 0, memory: 0 };
                let gpu_pct = if (self.get_util)(self.device, &mut util) == 0 {
                    Some((util.gpu as f32).clamp(0.0, 100.0))
                } else {
                    None
                };
                let mut enc_util: u32 = 0;
                let mut sampling_period: u32 = 0;
                let enc_pct =
                    if (self.get_enc_util)(self.device, &mut enc_util, &mut sampling_period) == 0 {
                        Some((enc_util as f32).clamp(0.0, 100.0))
                    } else {
                        None
                    };
                (gpu_pct, enc_pct)
            }
        }
    }
}
