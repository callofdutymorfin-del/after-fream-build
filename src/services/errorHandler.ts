import type { LanguageCode } from '../types/app';

export type AppErrorCode =
  | 'NO_GAME_DETECTED'
  | 'GAME_CAPTURE_UNAVAILABLE'
  | 'UNSUPPORTED_RENDER_API'
  | 'ENCODER_UNAVAILABLE'
  | 'INSUFFICIENT_DISK_SPACE'
  | 'INVALID_OUTPUT_FOLDER'
  | 'MICROPHONE_UNAVAILABLE'
  | 'RECORDING_INIT_FAILED'
  | 'COMPRESSION_FAILED'
  | 'MISSING_FFMPEG_BINARY'
  | 'FILE_ACCESS_DENIED'
  | 'CORRUPTED_MEDIA'
  | 'INVALID_SETTINGS'
  | 'HOTKEY_CONFLICT';

export const ALL_APP_ERROR_CODES: readonly AppErrorCode[] = [
  'NO_GAME_DETECTED',
  'GAME_CAPTURE_UNAVAILABLE',
  'UNSUPPORTED_RENDER_API',
  'ENCODER_UNAVAILABLE',
  'INSUFFICIENT_DISK_SPACE',
  'INVALID_OUTPUT_FOLDER',
  'MICROPHONE_UNAVAILABLE',
  'RECORDING_INIT_FAILED',
  'COMPRESSION_FAILED',
  'MISSING_FFMPEG_BINARY',
  'FILE_ACCESS_DENIED',
  'CORRUPTED_MEDIA',
  'INVALID_SETTINGS',
  'HOTKEY_CONFLICT',
] as const;

export type ErrorRecoveryActionId =
  | 'open-capture'
  | 'switch-borderless-or-desktop'
  | 'open-video-settings'
  | 'open-storage-settings'
  | 'open-audio-settings'
  | 'open-shortcuts'
  | 'retry'
  | 'export-diagnostics';

export interface LocalizedErrorEntry {
  title: string;
  message: string;
  recoveryHint: string;
  actionLabel: string;
  actionId: ErrorRecoveryActionId;
}

export interface AppErrorDescriptor extends LocalizedErrorEntry {
  code: AppErrorCode;
  detail?: string;
}

const ERROR_CATALOG: Record<AppErrorCode, Record<LanguageCode, LocalizedErrorEntry>> = {
  NO_GAME_DETECTED: {
    en: {
      title: 'No Active Game Detected',
      message: 'AFTER FREAM could not find an active game window to attach isolated capture.',
      recoveryHint: 'Launch a game first or select a specific window/mode in Capture.',
      actionLabel: 'Open Capture Modes',
      actionId: 'open-capture',
    },
    fa: {
      title: 'هیچ بازی فعالی شناسایی نشد',
      message: 'برنامه AFTER FREAM پنجره بازی فعالی برای اتصال ضبط ایزوله پیدا نکرد.',
      recoveryHint: 'ابتدا بازی را اجرا کنید یا یک پنجره/حالت دیگر را در بخش ضبط انتخاب کنید.',
      actionLabel: 'باز کردن حالت‌های ضبط',
      actionId: 'open-capture',
    },
  },
  GAME_CAPTURE_UNAVAILABLE: {
    en: {
      title: 'Isolated Game Capture Blocked',
      message:
        'Strict Isolation Lock prevented silent desktop fallback because the game is in Exclusive Fullscreen or protected from hooks.',
      recoveryHint:
        'Switch the game to Borderless Fullscreen for WGC Per-Window isolation, or explicitly choose Desktop Capture.',
      actionLabel: 'Adjust Capture Mode',
      actionId: 'switch-borderless-or-desktop',
    },
    fa: {
      title: 'ضبط ایزوله بازی مسدود شد',
      message:
        'قفل ایزوله‌سازی سخت‌گیرانه مانع بازگشت مخفی به ضبط دسکتاپ شد زیرا بازی در حالت تمام‌صفحه انحصاری است یا هوک گرافیکی مسدود شده.',
      recoveryHint:
        'بازی را به حالت Borderless Fullscreen تغییر دهید یا به‌صورت آگاهانه حالت ضبط دسکتاپ را انتخاب کنید.',
      actionLabel: 'تنظیم حالت ضبط',
      actionId: 'switch-borderless-or-desktop',
    },
  },
  UNSUPPORTED_RENDER_API: {
    en: {
      title: 'Unsupported Rendering API',
      message: 'The selected target uses a graphics pipeline not supported by the active capture backend.',
      recoveryHint: 'Try WGC Per-Window capture in Borderless mode or select Window Capture.',
      actionLabel: 'Switch Capture Method',
      actionId: 'open-capture',
    },
    fa: {
      title: 'رابط گرافیکی پشتیبانی نمی‌شود',
      message: 'هدف انتخاب‌شده از یک خط لوله گرافیکی استفاده می‌کند که توسط موتور ضبط فعلی پشتیبانی نمی‌شود.',
      recoveryHint: 'روش ایزوله WGC در حالت Borderless یا ضبط پنجره را امتحان کنید.',
      actionLabel: 'تغییر روش ضبط',
      actionId: 'open-capture',
    },
  },
  ENCODER_UNAVAILABLE: {
    en: {
      title: 'Hardware Encoder Unavailable',
      message: 'The chosen GPU hardware encoder (NVENC / QSV / AMF) is not available or busy.',
      recoveryHint: 'Switch Hardware Encoder to Auto or Software in Recording Settings.',
      actionLabel: 'Open Video Settings',
      actionId: 'open-video-settings',
    },
    fa: {
      title: 'انکودر سخت‌افزاری در دسترس نیست',
      message: 'انکودر گرافیکی انتخاب‌شده (NVENC / QSV / AMF) در این سیستم پشتیبانی نمی‌شود یا مشغول است.',
      recoveryHint: 'در تنظیمات ویدیو گزینه انکودر را روی Auto یا Software قرار دهید.',
      actionLabel: 'تنظیمات ویدیو',
      actionId: 'open-video-settings',
    },
  },
  INSUFFICIENT_DISK_SPACE: {
    en: {
      title: 'Insufficient Disk Space',
      message: 'Free storage on the selected drive is below the safe recording threshold.',
      recoveryHint: 'Free up space or choose another drive in Storage Settings.',
      actionLabel: 'Open Storage Settings',
      actionId: 'open-storage-settings',
    },
    fa: {
      title: 'فضای دیسک کافی نیست',
      message: 'فضای آزاد درایو انتخاب‌شده کمتر از حد ایمن برای شروع ضبط است.',
      recoveryHint: 'فضای دیسک را آزاد کنید یا مسیر ذخیره دیگری در تنظیمات انتخاب نمایید.',
      actionLabel: 'تنظیمات ذخیره‌سازی',
      actionId: 'open-storage-settings',
    },
  },
  INVALID_OUTPUT_FOLDER: {
    en: {
      title: 'Output Folder Unavailable',
      message: 'The configured recording folder could not be created or accessed.',
      recoveryHint: 'Select a valid writable directory in Storage Settings.',
      actionLabel: 'Choose Output Folder',
      actionId: 'open-storage-settings',
    },
    fa: {
      title: 'پوشه خروجی نامعتبر است',
      message: 'امکان ایجاد یا دسترسی به پوشه ذخیره‌سازی تنظیم‌شده وجود ندارد.',
      recoveryHint: 'یک مسیر معتبر و قابل نوشتن در تنظیمات ذخیره‌سازی انتخاب کنید.',
      actionLabel: 'انتخاب پوشه خروجی',
      actionId: 'open-storage-settings',
    },
  },
  MICROPHONE_UNAVAILABLE: {
    en: {
      title: 'Microphone Unavailable',
      message: 'The selected microphone device is disconnected or access was denied.',
      recoveryHint: 'Pick another microphone or disable mic input in Audio Settings.',
      actionLabel: 'Open Audio Settings',
      actionId: 'open-audio-settings',
    },
    fa: {
      title: 'میکروفون در دسترس نیست',
      message: 'دستگاه میکروفون انتخاب‌شده متصل نیست یا دسترسی به آن مسدود شده است.',
      recoveryHint: 'دستگاه دیگری انتخاب کنید یا ورودی میکروفون را در تنظیمات صدا غیرفعال نمایید.',
      actionLabel: 'تنظیمات صدا',
      actionId: 'open-audio-settings',
    },
  },
  RECORDING_INIT_FAILED: {
    en: {
      title: 'Recording Failed to Initialize',
      message: 'The capture pipeline could not initialize with the current resolution, FPS, or audio track setup.',
      recoveryHint: 'Verify your capture target and try Balanced preset (1080p • 60 FPS).',
      actionLabel: 'Review Settings',
      actionId: 'open-video-settings',
    },
    fa: {
      title: 'خطا در راه‌اندازی ضبط',
      message: 'خط لوله ضبط با ترکیب فعلی رزولوشن، نرخ فریم یا صدا آغاز به کار نکرد.',
      recoveryHint: 'هدف ضبط را بررسی کنید و پروفایل متعادل (1080p • 60 FPS) را امتحان نمایید.',
      actionLabel: 'بررسی تنظیمات',
      actionId: 'open-video-settings',
    },
  },
  COMPRESSION_FAILED: {
    en: {
      title: 'Video Compression Failed',
      message: 'The compression job stopped unexpectedly. Your original source file remains untouched.',
      recoveryHint: 'Check output folder permissions or retry with Visually Lossless mode.',
      actionLabel: 'Retry Job',
      actionId: 'retry',
    },
    fa: {
      title: 'فشرده‌سازی ویدیو ناموفق بود',
      message: 'فرآیند فشرده‌سازی متوقف شد. فایل اصلی شما کاملاً دست‌نخورده باقی مانده است.',
      recoveryHint: 'دسترسی پوشه خروجی را بررسی کنید یا دوباره با حالت Visually Lossless تلاش کنید.',
      actionLabel: 'تلاش مجدد',
      actionId: 'retry',
    },
  },
  MISSING_FFMPEG_BINARY: {
    en: {
      title: 'FFmpeg Engine Not Found',
      message: 'The bundled FFmpeg / FFprobe sidecar binary is missing from the application bundle.',
      recoveryHint: 'Reinstall AFTER FREAM or place ffmpeg.exe and ffprobe.exe in src-tauri/binaries/.',
      actionLabel: 'Export Diagnostics',
      actionId: 'export-diagnostics',
    },
    fa: {
      title: 'موتور FFmpeg یافت نشد',
      message: 'فایل اجرایی همراه FFmpeg / FFprobe در بسته برنامه پیدا نشد.',
      recoveryHint: 'برنامه را مجدداً نصب کنید یا فایل‌های ffmpeg.exe و ffprobe.exe را بررسی نمایید.',
      actionLabel: 'گزارش عیب‌یابی',
      actionId: 'export-diagnostics',
    },
  },
  FILE_ACCESS_DENIED: {
    en: {
      title: 'File Access Denied',
      message: 'Windows denied read or write access to the target media path.',
      recoveryHint: 'Close any application locking the file or choose an unlocked folder.',
      actionLabel: 'Open Storage Settings',
      actionId: 'open-storage-settings',
    },
    fa: {
      title: 'عدم دسترسی به فایل',
      message: 'سیستم‌عامل دسترسی خواندن یا نوشتن در مسیر رسانه را مسدود کرد.',
      recoveryHint: 'برنامه‌های در حال استفاده از فایل را ببندید یا مسیر دیگری انتخاب کنید.',
      actionLabel: 'تنظیمات ذخیره‌سازی',
      actionId: 'open-storage-settings',
    },
  },
  CORRUPTED_MEDIA: {
    en: {
      title: 'Corrupted or Unreadable Media',
      message: 'The media container headers appear incomplete or damaged.',
      recoveryHint: 'Use MKV container for crash resilience or inspect the source file.',
      actionLabel: 'Open Video Settings',
      actionId: 'open-video-settings',
    },
    fa: {
      title: 'فایل رسانه خراب یا غیرقابل خواندن است',
      message: 'ساختار هدر این فایل ویدیویی یا تصویری ناقص یا آسیب‌دیده است.',
      recoveryHint: 'برای ایمنی بیشتر در برابر خطا، قالب خروجی MKV را انتخاب کنید.',
      actionLabel: 'تنظیمات ویدیو',
      actionId: 'open-video-settings',
    },
  },
  INVALID_SETTINGS: {
    en: {
      title: 'Invalid Recording Configuration',
      message: 'One or more video or audio parameters fall outside supported encoder limits.',
      recoveryHint: 'Reset to Balanced defaults or adjust custom resolution and bitrate.',
      actionLabel: 'Fix Video Settings',
      actionId: 'open-video-settings',
    },
    fa: {
      title: 'تنظیمات ضبط نامعتبر است',
      message: 'یک یا چند پارامتر ویدیو یا صدا خارج از محدوده مجاز انکودر قرار دارد.',
      recoveryHint: 'تنظیمات را به حالت متعادل بازنشانی کنید یا رزولوشن و بیت‌ریت را اصلاح نمایید.',
      actionLabel: 'اصلاح تنظیمات',
      actionId: 'open-video-settings',
    },
  },
  HOTKEY_CONFLICT: {
    en: {
      title: 'Global Shortcut Conflict',
      message: 'Two active shortcuts share the same key combination or collide with another app.',
      recoveryHint: 'Open Shortcuts to rebind or disable the conflicting hotkey.',
      actionLabel: 'Open Shortcuts',
      actionId: 'open-shortcuts',
    },
    fa: {
      title: 'تداخل کلیدهای میانبر',
      message: 'دو عملکرد فعال از یک ترکیب کلید مشترک استفاده می‌کنند یا با برنامه دیگری تداخل دارند.',
      recoveryHint: 'بخش کلیدهای میانبر را باز کرده و کلید تکراری را تغییر دهید.',
      actionLabel: 'تنظیم میانبرها',
      actionId: 'open-shortcuts',
    },
  },
};

export function getLocalizedAppError(
  code: AppErrorCode,
  language: LanguageCode,
  detail?: string
): AppErrorDescriptor {
  const entry = ERROR_CATALOG[code][language] ?? ERROR_CATALOG[code].en;
  return {
    code,
    ...entry,
    detail,
  };
}

export function isAppErrorCode(value: string): value is AppErrorCode {
  return (ALL_APP_ERROR_CODES as readonly string[]).includes(value);
}

/**
 * Safely maps unknown Rust IPC or browser errors to a structured localized AppErrorDescriptor.
 */
export function normalizeRuntimeError(
  err: unknown,
  language: LanguageCode,
  fallbackCode: AppErrorCode = 'RECORDING_INIT_FAILED'
): AppErrorDescriptor {
  if (typeof err === 'string' && isAppErrorCode(err)) {
    return getLocalizedAppError(err, language);
  }
  if (err && typeof err === 'object') {
    const maybe = err as { code?: string; message?: string };
    if (maybe.code && isAppErrorCode(maybe.code)) {
      return getLocalizedAppError(maybe.code, language, maybe.message);
    }
    if (typeof maybe.message === 'string') {
      const upper = maybe.message.toUpperCase();
      for (const code of ALL_APP_ERROR_CODES) {
        if (upper.includes(code)) {
          return getLocalizedAppError(code, language, maybe.message);
        }
      }
      return getLocalizedAppError(fallbackCode, language, maybe.message);
    }
  }
  return getLocalizedAppError(fallbackCode, language);
}
