import type { AppConfig, MediaItem } from '../types/app';
import {
  createDefaultAppConfig,
  loadPersistedConfig,
  savePersistedConfig,
} from '../utils/appLogic';
import { nativeBridge } from './nativeBridge';

export interface CompressionHistoryEntry {
  id: string;
  fileName: string;
  sourceSizeBytes: number;
  outputSizeBytes: number | null;
  completedAtMs: number;
  mode: string;
}

export interface PersistedMetadataStore {
  favorites: string[];
  compressionHistory: CompressionHistoryEntry[];
}

const METADATA_STORAGE_KEY = 'after_fream_metadata_v3';

export function mergeWithDefaults(partial: Partial<AppConfig> | null | undefined): AppConfig {
  const defaults = createDefaultAppConfig();
  if (!partial) return defaults;
  return {
    ...defaults,
    ...partial,
    region: { ...defaults.region, ...(partial.region ?? {}) },
    video: { ...defaults.video, ...(partial.video ?? {}) },
    audio: { ...defaults.audio, ...(partial.audio ?? {}) },
    replay: { ...defaults.replay, ...(partial.replay ?? {}) },
    screenshot: { ...defaults.screenshot, ...(partial.screenshot ?? {}) },
    general: { ...defaults.general, ...(partial.general ?? {}) },
    hud: { ...defaults.hud, ...(partial.hud ?? {}) },
    storage: { ...defaults.storage, ...(partial.storage ?? {}) },
    performance: { ...defaults.performance, ...(partial.performance ?? {}) },
    advanced: { ...defaults.advanced, ...(partial.advanced ?? {}) },
    shortcuts:
      Array.isArray(partial.shortcuts) && partial.shortcuts.length > 0
        ? partial.shortcuts
        : defaults.shortcuts,
  };
}

/**
 * Atomic persistent config & metadata store.
 * - Windows Desktop (Tauri 2): delegates to atomic write-and-rename JSON in %APPDATA%/AFTER FREAM/
 * - Browser Preview: gracefully persists to localStorage
 * Never deletes original user media automatically.
 */
export const configStore = {
  loadSync(): AppConfig {
    return mergeWithDefaults(loadPersistedConfig());
  },

  async hydrate(): Promise<AppConfig> {
    if (nativeBridge.isNative()) {
      const nativeCfg = await nativeBridge.loadNativeConfig();
      if (nativeCfg) {
        const merged = mergeWithDefaults(nativeCfg);
        savePersistedConfig(merged);
        return merged;
      }
    }
    return this.loadSync();
  },

  async persist(config: AppConfig): Promise<void> {
    savePersistedConfig(config);
    if (nativeBridge.isNative()) {
      await nativeBridge.saveNativeConfig(config);
    }
  },

  loadMetadata(): PersistedMetadataStore {
    if (typeof window === 'undefined') {
      return { favorites: [], compressionHistory: [] };
    }
    try {
      const raw = window.localStorage.getItem(METADATA_STORAGE_KEY);
      if (!raw) return { favorites: [], compressionHistory: [] };
      const parsed = JSON.parse(raw) as Partial<PersistedMetadataStore>;
      return {
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
        compressionHistory: Array.isArray(parsed.compressionHistory)
          ? parsed.compressionHistory
          : [],
      };
    } catch {
      return { favorites: [], compressionHistory: [] };
    }
  },

  saveMetadata(store: PersistedMetadataStore): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(METADATA_STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore sandbox quota errors gracefully
    }
  },

  applySavedFavorites(items: MediaItem[]): MediaItem[] {
    const { favorites } = this.loadMetadata();
    if (favorites.length === 0) return items;
    const set = new Set(favorites);
    return items.map((item) => (set.has(item.filePath) ? { ...item, favorite: true } : item));
  },
};
