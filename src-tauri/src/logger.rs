use crate::config::resolve_logs_dir;
use std::fs;
use tracing_appender::rolling::{RollingFileAppender, Rotation};
use tracing_subscriber::{fmt, prelude::*, EnvFilter};

/// Initializes daily rolling file logging in `%LOCALAPPDATA%/AFTER FREAM/logs`.
/// Never records PII, credentials, or sensitive user content.
pub fn init_logging() {
    let logs_dir = resolve_logs_dir();
    let _ = fs::create_dir_all(&logs_dir);

    let file_appender = RollingFileAppender::new(Rotation::DAILY, logs_dir, "after-fream.log");
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("info,after_fream_lib=debug"));

    let _ = tracing_subscriber::registry()
        .with(filter)
        .with(fmt::layer().with_ansi(false).with_writer(file_appender))
        .try_init();
}
