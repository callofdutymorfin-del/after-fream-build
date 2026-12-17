pub mod config;
pub mod logger;
pub mod modules;
pub mod tray;
pub mod window_mgr;

use config::{
    clear_temp_cache_dir, load_config_json, query_storage_readout, resolve_output_path,
    save_config_atomic, StorageReadout,
};
use modules::audio::{list_audio_devices as enumerate_audio_devices, AudioDeviceInfo, AudioMeterService};
use modules::capture::{CaptureEngine, LeakTestResult, MonitorInfo, WindowTargetInfo};
use modules::compressor::{
    ComparisonPreviewResult, CompressionRequest, CompressionStartResult, CompressorService,
    VideoProbeMetadata,
};
use modules::encoder::{probe_available_encoders, EncoderProbeReport};
use modules::game_detector::{DetectedGameInfo, GameDetector};
use modules::hotkeys::{sync_global_shortcuts, ShortcutBindingPayload};
use modules::hud::{HudExclusionStatus, HudManager, HudSettingsPayload};
use modules::library::{scan_media_library, MediaItemRecord};
use modules::recorder::{
    RecorderService, RecoveryActionResult, StartRecordingRequest, StartRecordingResponse,
    UnfinishedRecordingManifest,
};
use modules::replay::{
    ReplayBufferEngine, ReplayBufferSettings, ReplaySaveResult, ReplayStatusSnapshot,
};
use modules::screenshot::{
    capture_screenshot_frame, ScreenshotCaptureRequest, ScreenshotCaptureResponse,
};
use modules::telemetry::{TelemetryManager, TelemetrySample};
use serde_json::Value;
use std::sync::Arc;
use tauri::{AppHandle, Manager, State};
use tracing::{error, info};

pub struct AppBackendState {
    pub telemetry: Arc<TelemetryManager>,
    pub capture: Arc<CaptureEngine>,
    pub detector: Arc<GameDetector>,
    pub recorder: Arc<RecorderService>,
    pub audio_meter: Arc<AudioMeterService>,
    pub hud: Arc<HudManager>,
    pub replay: Arc<ReplayBufferEngine>,
    pub compressor: Arc<CompressorService>,
    _single_instance: Option<window_mgr::SingleInstanceGuard>,
}

#[tauri::command]
fn load_app_config() -> Result<Option<Value>, String> {
    load_config_json()
}

#[tauri::command]
fn save_app_config(config: Value) -> Result<bool, String> {
    save_config_atomic(&config)
}

#[tauri::command]
fn get_storage_readout(output_folder: String) -> StorageReadout {
    query_storage_readout(&output_folder)
}

#[tauri::command]
fn open_output_folder(path: String) -> Result<bool, String> {
    let resolved = resolve_output_path(&path);
    std::fs::create_dir_all(&resolved)
        .map_err(|e| format!("INVALID_OUTPUT_FOLDER: cannot access folder: {e}"))?;
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer")
            .arg(resolved)
            .spawn();
    }
    Ok(true)
}

#[tauri::command]
fn clear_temp_cache() -> Result<bool, String> {
    clear_temp_cache_dir()
}

#[tauri::command]
async fn get_telemetry_snapshot(
    state: State<'_, AppBackendState>,
) -> Result<Option<TelemetrySample>, String> {
    Ok(state.telemetry.get_latest().await)
}

#[tauri::command]
fn set_telemetry_polling(interval_ms: u64, state: State<'_, AppBackendState>) {
    state.telemetry.set_polling_interval(interval_ms);
}

#[tauri::command]
fn probe_hardware_encoders() -> EncoderProbeReport {
    probe_available_encoders(None)
}

#[tauri::command]
fn check_unfinished_recordings() -> Vec<UnfinishedRecordingManifest> {
    RecorderService::check_unfinished_recordings()
}

#[tauri::command]
fn recover_unfinished_recording(session_id: String) -> RecoveryActionResult {
    RecorderService::recover_unfinished_recording(&session_id)
}

#[tauri::command]
fn dismiss_unfinished_recording(session_id: String) {
    RecorderService::dismiss_unfinished_recording(&session_id);
}

#[tauri::command]
fn list_audio_devices() -> Vec<AudioDeviceInfo> {
    enumerate_audio_devices()
}

#[tauri::command]
async fn list_detected_games(
    state: State<'_, AppBackendState>,
) -> Result<Vec<DetectedGameInfo>, String> {
    Ok(state.detector.list_detected_games().await)
}

#[tauri::command]
fn list_monitors(state: State<'_, AppBackendState>) -> Vec<MonitorInfo> {
    state.capture.list_monitors()
}

#[tauri::command]
fn list_windows(state: State<'_, AppBackendState>) -> Vec<WindowTargetInfo> {
    state.capture.list_windows()
}

#[tauri::command]
async fn run_isolation_leak_test(
    method: String,
    strict_isolation_lock: bool,
    target_hwnd: Option<isize>,
    state: State<'_, AppBackendState>,
) -> Result<LeakTestResult, String> {
    Ok(state
        .capture
        .run_isolation_leak_test(&method, strict_isolation_lock, target_hwnd)
        .await)
}

#[tauri::command]
async fn start_recording(
    request: StartRecordingRequest,
    state: State<'_, AppBackendState>,
) -> Result<StartRecordingResponse, String> {
    let resp = state.recorder.start(request, &state.capture).await;
    if resp.started {
        state
            .telemetry
            .set_recording_stats(true, 60.0, state.recorder.dropped_frames_percent(), 0);
        state.audio_meter.set_metering_active(true);
    }
    Ok(resp)
}

#[tauri::command]
async fn pause_recording(state: State<'_, AppBackendState>) {
    state.recorder.pause().await;
}

#[tauri::command]
async fn resume_recording(state: State<'_, AppBackendState>) {
    state.recorder.resume().await;
}

#[tauri::command]
async fn stop_recording(state: State<'_, AppBackendState>) {
    state.recorder.stop().await;
    state.telemetry.set_recording_stats(false, 0.0, 0.0, 0);
    state.audio_meter.set_metering_active(false);
}

#[tauri::command]
async fn get_hud_exclusion_status(
    state: State<'_, AppBackendState>,
) -> Result<HudExclusionStatus, String> {
    Ok(state.hud.get_exclusion_status().await)
}

#[tauri::command]
fn set_hud_visibility(visible: bool, app: AppHandle, state: State<'_, AppBackendState>) {
    state.hud.set_visibility(&app, visible);
}

#[tauri::command]
fn update_hud_settings(
    hud: HudSettingsPayload,
    app: AppHandle,
    state: State<'_, AppBackendState>,
) {
    state.hud.update_settings(&app, &hud);
}

#[tauri::command]
fn take_screenshot(
    request: Option<ScreenshotCaptureRequest>,
) -> Result<ScreenshotCaptureResponse, String> {
    capture_screenshot_frame(request)
}

#[tauri::command]
async fn configure_replay_buffer(
    settings: ReplayBufferSettings,
    output_folder: String,
    state: State<'_, AppBackendState>,
) {
    state.replay.configure(settings, output_folder).await;
}

#[tauri::command]
async fn get_replay_status(
    state: State<'_, AppBackendState>,
) -> Result<ReplayStatusSnapshot, String> {
    Ok(state.replay.status().await)
}

#[tauri::command]
async fn save_instant_replay(
    window_seconds: u32,
    state: State<'_, AppBackendState>,
) -> Result<ReplaySaveResult, String> {
    state.replay.flush_window(window_seconds).await
}

#[tauri::command]
fn list_media_library(output_folder: String) -> Vec<MediaItemRecord> {
    scan_media_library(&output_folder)
}

#[tauri::command]
fn probe_video_file(
    input_path: String,
    state: State<'_, AppBackendState>,
) -> Result<VideoProbeMetadata, String> {
    state.compressor.probe_video(&input_path)
}

#[tauri::command]
fn generate_compression_preview(
    input_path: String,
    mode: String,
    timestamp_sec: f64,
    state: State<'_, AppBackendState>,
) -> Result<ComparisonPreviewResult, String> {
    state
        .compressor
        .generate_comparison_preview(&input_path, &mode, timestamp_sec)
}

#[tauri::command]
fn start_compression(
    request: CompressionRequest,
    app: AppHandle,
    state: State<'_, AppBackendState>,
) -> CompressionStartResult {
    state.compressor.start_job(app, request)
}

#[tauri::command]
fn cancel_compression(job_id: String, state: State<'_, AppBackendState>) -> bool {
    state.compressor.cancel_job(&job_id)
}

#[tauri::command]
fn register_global_shortcuts(
    shortcuts: Vec<ShortcutBindingPayload>,
    app: AppHandle,
) -> Result<bool, String> {
    sync_global_shortcuts(&app, shortcuts)
}

#[tauri::command]
fn window_minimize(app: AppHandle) -> bool {
    window_mgr::minimize_main_window(&app)
}

#[tauri::command]
fn window_toggle_maximize(app: AppHandle) -> bool {
    window_mgr::toggle_maximize_main_window(&app)
}

#[tauri::command]
fn window_close(behavior: String, app: AppHandle) -> bool {
    window_mgr::close_or_hide_main_window(&app, &behavior)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    logger::init_logging();

    let single_instance = match window_mgr::SingleInstanceGuard::acquire() {
        Ok(guard) => Some(guard),
        Err(msg) => {
            error!("{msg}");
            return;
        }
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(move |app| {
            let resource_dir = app.path().resource_dir().ok();
            let telemetry = TelemetryManager::new();
            let capture = CaptureEngine::new(resource_dir);
            let detector = GameDetector::new();
            let recorder = RecorderService::new();
            let audio_meter = AudioMeterService::new();
            let hud = HudManager::new();
            let replay = ReplayBufferEngine::new();
            let compressor = CompressorService::new();

            if let Err(err) = tray::setup_tray(app.handle()) {
                error!("Failed to setup system tray: {err}");
            }

            // Apply WDA_EXCLUDEFROMCAPTURE immediately on HUD window initialization
            let hud_clone = hud.clone();
            let app_handle_for_hud = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                hud_clone.init_hud_window(&app_handle_for_hud).await;
            });

            telemetry.clone().spawn_background_loop(app.handle().clone());
            detector
                .clone()
                .spawn_background_scanner(app.handle().clone());
            audio_meter.clone().spawn_meter_loop(app.handle().clone());

            app.manage(AppBackendState {
                telemetry,
                capture,
                detector,
                recorder,
                audio_meter,
                hud,
                replay,
                compressor,
                _single_instance: single_instance,
            });

            info!("AFTER FREAM native Windows backend initialized (Stages 3-8)");
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_app_config,
            save_app_config,
            get_storage_readout,
            open_output_folder,
            clear_temp_cache,
            get_telemetry_snapshot,
            set_telemetry_polling,
            probe_hardware_encoders,
            check_unfinished_recordings,
            recover_unfinished_recording,
            dismiss_unfinished_recording,
            list_audio_devices,
            list_detected_games,
            list_monitors,
            list_windows,
            run_isolation_leak_test,
            start_recording,
            pause_recording,
            resume_recording,
            stop_recording,
            get_hud_exclusion_status,
            set_hud_visibility,
            update_hud_settings,
            take_screenshot,
            configure_replay_buffer,
            get_replay_status,
            save_instant_replay,
            list_media_library,
            probe_video_file,
            generate_compression_preview,
            start_compression,
            cancel_compression,
            register_global_shortcuts,
            window_minimize,
            window_toggle_maximize,
            window_close,
        ])
        .run(tauri::generate_context!())
        .expect("error while running AFTER FREAM Tauri application");
}
