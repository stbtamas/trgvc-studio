import type { StorageLike } from './presetStorage';
import {
  detectInterruptedExport,
  parseRecoveryQueryFlags,
  RECOVERY_DB_NAME,
} from './projectRecoveryStore';

const STUDIO_STORAGE_KEY_PREFIXES = ['trgvc', 'vexora'] as const;

export const STUDIO_KNOWN_STORAGE_KEYS: readonly string[] = [
  'trgvc:project-config-backup:v1',
  'trgvc:project-recovery-meta:v1',
  'trgvc:export-in-progress:v1',
  'trgvc:gpu-profile:v1',
  'trgvc:hardware-manual-override:v1',
  'trgvc.exportGuardSensitivity.v1',
  'trgvc.exportGpuUtilization.v1',
  'trgvc.saved-projects.v1',
  'trgvc.custom-presets.v1',
  'trgvc.mega400.pinned.v1',
  'trgvc-studio-theme',
  'trgvc-export-crash-recovered',
  'vexora-studio-theme',
  'vexora.mega400.pinned.v1',
] as const;

interface EnumerableStorageLike extends StorageLike {
  length?: number;
  key?: (index: number) => string | null;
  removeItem?: (key: string) => void;
}

declare global {
  interface Window {
    __trgvcIsClosing?: boolean;
    __trgvcCleanCloseBound?: boolean;
  }
}

export function isStudioPersistedStorageKey(key: string): boolean {
  const lower = key.trim().toLowerCase();
  if (!lower) return false;
  return STUDIO_STORAGE_KEY_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

export function isStudioClosing(): boolean {
  if (typeof window === 'undefined') return false;
  return window.__trgvcIsClosing === true;
}

export function markStudioClosing(closing: boolean): void {
  if (typeof window === 'undefined') return;
  window.__trgvcIsClosing = closing;
}

export function shouldPreserveCrashRecoveryOnStartup(options?: {
  search?: string;
  storage?: StorageLike | null;
}): boolean {
  const search =
    options?.search ?? (typeof window !== 'undefined' ? window.location.search : '');
  const urlFlags = parseRecoveryQueryFlags(search);
  if (urlFlags.recoveredFromCrash) {
    return true;
  }
  const storage =
    options?.storage !== undefined
      ? options.storage
      : typeof window !== 'undefined'
        ? (() => {
            try {
              return window.localStorage;
            } catch {
              return null;
            }
          })()
        : null;
  return Boolean(detectInterruptedExport(storage));
}

function removeKeysFromStorage(storage: EnumerableStorageLike | null | undefined): number {
  if (!storage) return 0;
  const keysToRemove = new Set<string>(STUDIO_KNOWN_STORAGE_KEYS);

  try {
    if (typeof storage.length === 'number' && typeof storage.key === 'function') {
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (typeof k === 'string' && isStudioPersistedStorageKey(k)) {
          keysToRemove.add(k);
        }
      }
    }
  } catch {
    // Ignore restricted storage iteration
  }

  let removedCount = 0;
  for (const key of keysToRemove) {
    try {
      const existed = storage.getItem(key) !== null;
      if (typeof storage.removeItem === 'function') {
        storage.removeItem(key);
      } else {
        storage.setItem(key, '');
      }
      if (existed) removedCount += 1;
    } catch {
      // Ignore individual storage removal errors
    }
  }
  return removedCount;
}

export function clearStudioLocalStorageSync(options?: {
  localStorage?: EnumerableStorageLike | null;
  sessionStorage?: EnumerableStorageLike | null;
}): { localRemoved: number; sessionRemoved: number } {
  let ls: EnumerableStorageLike | null = options?.localStorage ?? null;
  let ss: EnumerableStorageLike | null = options?.sessionStorage ?? null;

  if (options?.localStorage === undefined && typeof window !== 'undefined') {
    try {
      ls = window.localStorage;
    } catch {
      ls = null;
    }
  }
  if (options?.sessionStorage === undefined && typeof window !== 'undefined') {
    try {
      ss = window.sessionStorage;
    } catch {
      ss = null;
    }
  }

  return {
    localRemoved: removeKeysFromStorage(ls),
    sessionRemoved: removeKeysFromStorage(ss),
  };
}

export function deleteStudioIndexedDbAsync(): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(RECOVERY_DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Runs at app bootstrap before React mounts so every normal launch starts with
 * a clean slate (default settings, no previous session artifacts).
 * Preserves crash-recovery checkpoints ONLY if the previous run crashed mid-export.
 */
export function wipeStudioSessionOnStartup(options?: {
  search?: string;
  localStorage?: EnumerableStorageLike | null;
  sessionStorage?: EnumerableStorageLike | null;
  skipIndexedDb?: boolean;
}): { wiped: boolean; preservedForCrashRecovery: boolean } {
  markStudioClosing(false);
  const preserveCrash = shouldPreserveCrashRecoveryOnStartup({
    search: options?.search,
    storage: options?.localStorage,
  });

  if (preserveCrash) {
    return { wiped: false, preservedForCrashRecovery: true };
  }

  clearStudioLocalStorageSync({
    localStorage: options?.localStorage,
    sessionStorage: options?.sessionStorage,
  });

  if (!options?.skipIndexedDb) {
    void deleteStudioIndexedDbAsync();
  }

  return { wiped: true, preservedForCrashRecovery: false };
}

/**
 * Registers clean-close handlers (`pagehide` + `beforeunload`) so closing the
 * window/tab immediately purges all persisted studio settings, backups, and
 * IndexedDB checkpoints before shutdown completes.
 */
export function registerCleanCloseDataWipe(): void {
  if (typeof window === 'undefined' || window.__trgvcCleanCloseBound) {
    return;
  }
  window.__trgvcCleanCloseBound = true;

  const performCloseWipe = () => {
    markStudioClosing(true);
    clearStudioLocalStorageSync();
    void deleteStudioIndexedDbAsync();
  };

  window.addEventListener('pagehide', performCloseWipe);
  window.addEventListener('beforeunload', performCloseWipe);
}
