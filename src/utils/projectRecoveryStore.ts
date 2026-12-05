import type { LyricCue, TimelineMarker, VisualizerConfig } from '../types';
import type { StorageLike } from './presetStorage';
import { sanitizeProjectConfig } from './projectBackup';

export type StudioPrimarySection = 'audio' | 'video' | 'picture' | 'ai' | 'export';

export const EXPORT_IN_PROGRESS_KEY = 'trgvc:export-in-progress:v1';
export const RECOVERY_META_KEY = 'trgvc:project-recovery-meta:v1';
export const RECOVERY_DB_NAME = 'trgvc-studio-recovery-v1';
export const RECOVERY_STORE_NAME = 'checkpoints';
export const RECOVERY_ACTIVE_KEY = 'active-session';

// Bound persisted binary media so IndexedDB never exhausts disk quota on massive uncompressed WAVs
export const MAX_RECOVERY_AUDIO_BYTES = 150 * 1024 * 1024; // 150 MB
export const MAX_RECOVERY_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB

export interface ExportSentinelRecord {
  startedAt: number;
  resolution: string;
  fps: number;
  videoFormat: string;
  trackTitle: string;
}

export interface ProjectRecoveryMeta {
  version: 2;
  updatedAt: number;
  activeProjectName: string | null;
  activeSection: StudioPrimarySection;
  fileName: string;
  isDemoTrack: boolean;
  bgImageName: string | null;
  cuesCount: number;
  markersCount: number;
  hasAudioBlob: boolean;
  hasBgImageBlob: boolean;
  reason: 'autosave' | 'pre-export' | 'manual';
}

export interface ProjectRecoverySnapshot {
  version: 2;
  updatedAt: number;
  config: VisualizerConfig;
  cues: LyricCue[];
  timelineMarkers: TimelineMarker[];
  activeProjectName: string | null;
  activeSection: StudioPrimarySection;
  fileName: string;
  isDemoTrack: boolean;
  bgImageName: string | null;
  audioBlob: Blob | null;
  bgImageBlob: Blob | null;
  reason: 'autosave' | 'pre-export' | 'manual';
}

function getBrowserLocalStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function sanitizeStudioSection(raw: unknown): StudioPrimarySection {
  if (raw === 'audio' || raw === 'video' || raw === 'picture' || raw === 'ai' || raw === 'export') {
    return raw;
  }
  return 'audio';
}

export function sanitizeRecoveryCues(raw: unknown): LyricCue[] {
  if (!Array.isArray(raw)) return [];
  const clean: LyricCue[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const c = item as Partial<LyricCue>;
    const startTime = typeof c.startTime === 'number' && Number.isFinite(c.startTime) ? Math.max(0, c.startTime) : 0;
    const endTime = typeof c.endTime === 'number' && Number.isFinite(c.endTime) ? Math.max(startTime, c.endTime) : startTime + 2;
    const text = typeof c.text === 'string' ? c.text : '';
    clean.push({
      id: typeof c.id === 'string' && c.id ? c.id : `cue-rec-${i}`,
      startTime,
      endTime,
      text,
    });
  }
  return clean;
}

export function sanitizeRecoveryMarkers(raw: unknown): TimelineMarker[] {
  if (!Array.isArray(raw)) return [];
  const clean: TimelineMarker[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const m = item as Partial<TimelineMarker>;
    const timeSec = typeof m.timeSec === 'number' && Number.isFinite(m.timeSec) ? Math.max(0, m.timeSec) : 0;
    clean.push({
      id: typeof m.id === 'string' && m.id ? m.id : `marker-rec-${i}`,
      timeSec,
      label: typeof m.label === 'string' && m.label.trim() ? m.label : `Marker ${i + 1}`,
    });
  }
  return clean;
}

export function buildRecoveryMetaFromSnapshot(snapshot: ProjectRecoverySnapshot): ProjectRecoveryMeta {
  return {
    version: 2,
    updatedAt: snapshot.updatedAt,
    activeProjectName: snapshot.activeProjectName,
    activeSection: sanitizeStudioSection(snapshot.activeSection),
    fileName: snapshot.fileName,
    isDemoTrack: Boolean(snapshot.isDemoTrack),
    bgImageName: snapshot.bgImageName,
    cuesCount: snapshot.cues.length,
    markersCount: snapshot.timelineMarkers.length,
    hasAudioBlob: Boolean(snapshot.audioBlob && snapshot.audioBlob.size > 0),
    hasBgImageBlob: Boolean(snapshot.bgImageBlob && snapshot.bgImageBlob.size > 0),
    reason: snapshot.reason,
  };
}

export function markExportInProgress(
  info: Omit<ExportSentinelRecord, 'startedAt'>,
  storage?: StorageLike | null,
  nowMs: number = Date.now()
): void {
  const store = storage === undefined ? getBrowserLocalStorage() : storage;
  if (!store) return;
  try {
    const payload: ExportSentinelRecord = {
      startedAt: nowMs,
      resolution: info.resolution,
      fps: info.fps,
      videoFormat: info.videoFormat,
      trackTitle: info.trackTitle,
    };
    store.setItem(EXPORT_IN_PROGRESS_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearExportInProgress(storage?: StorageLike | null): void {
  const store = storage === undefined ? getBrowserLocalStorage() : storage;
  if (!store) return;
  try {
    if ('removeItem' in store && typeof (store as Storage).removeItem === 'function') {
      (store as Storage).removeItem(EXPORT_IN_PROGRESS_KEY);
    } else {
      store.setItem(EXPORT_IN_PROGRESS_KEY, '');
    }
  } catch {
    // Ignore
  }
}

export function detectInterruptedExport(storage?: StorageLike | null): ExportSentinelRecord | null {
  const store = storage === undefined ? getBrowserLocalStorage() : storage;
  if (!store) return null;
  try {
    const raw = store.getItem(EXPORT_IN_PROGRESS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ExportSentinelRecord>;
    if (typeof parsed.startedAt !== 'number' || !Number.isFinite(parsed.startedAt)) {
      return null;
    }
    return {
      startedAt: parsed.startedAt,
      resolution: typeof parsed.resolution === 'string' ? parsed.resolution : 'fhd',
      fps: typeof parsed.fps === 'number' ? parsed.fps : 30,
      videoFormat: typeof parsed.videoFormat === 'string' ? parsed.videoFormat : 'mp4-hevc',
      trackTitle: typeof parsed.trackTitle === 'string' ? parsed.trackTitle : 'Untitled Project',
    };
  } catch {
    return null;
  }
}

export function parseRecoveryQueryFlags(search: string): {
  recoveredFromCrash: boolean;
  forceSafeExport: boolean;
  reason: string | null;
} {
  try {
    const params = new URLSearchParams(search || '');
    const recoveredFromCrash = params.get('recovered') === '1';
    const forceSafeExport = params.get('safeExport') === '1';
    const reason = params.get('reason');
    return {
      recoveredFromCrash,
      forceSafeExport: forceSafeExport || recoveredFromCrash,
      reason: reason && reason.trim() ? reason.trim() : null,
    };
  } catch {
    return { recoveredFromCrash: false, forceSafeExport: false, reason: null };
  }
}

export function shouldRestoreRecoverySnapshot(
  snapshot: ProjectRecoverySnapshot | null,
  interruptedExport: ExportSentinelRecord | null,
  urlRecovered: boolean
): boolean {
  if (!snapshot) return false;
  if (interruptedExport || urlRecovered) return true;
  // Also restore automatically if the user had a non-demo audio track, background image, custom markers, or named project
  if (!snapshot.isDemoTrack && snapshot.audioBlob && snapshot.audioBlob.size > 0) return true;
  if (snapshot.bgImageBlob && snapshot.bgImageBlob.size > 0) return true;
  if (snapshot.timelineMarkers.length > 0) return true;
  if (snapshot.activeProjectName && snapshot.activeProjectName.trim().length > 0) return true;
  return false;
}

function openRecoveryDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(RECOVERY_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(RECOVERY_STORE_NAME)) {
          db.createObjectStore(RECOVERY_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveFullProjectRecovery(
  input: Omit<ProjectRecoverySnapshot, 'version' | 'updatedAt'>,
  nowMs: number = Date.now()
): Promise<boolean> {
  const safeAudioBlob =
    input.audioBlob && input.audioBlob.size > 0 && input.audioBlob.size <= MAX_RECOVERY_AUDIO_BYTES
      ? input.audioBlob
      : null;
  const safeBgBlob =
    input.bgImageBlob && input.bgImageBlob.size > 0 && input.bgImageBlob.size <= MAX_RECOVERY_IMAGE_BYTES
      ? input.bgImageBlob
      : null;

  const snapshot: ProjectRecoverySnapshot = {
    version: 2,
    updatedAt: nowMs,
    config: sanitizeProjectConfig(input.config, input.config),
    cues: sanitizeRecoveryCues(input.cues),
    timelineMarkers: sanitizeRecoveryMarkers(input.timelineMarkers),
    activeProjectName: input.activeProjectName ?? null,
    activeSection: sanitizeStudioSection(input.activeSection),
    fileName: input.fileName || 'trgvc-nocturne-demo.wav',
    isDemoTrack: Boolean(input.isDemoTrack),
    bgImageName: input.bgImageName ?? null,
    audioBlob: safeAudioBlob,
    bgImageBlob: safeBgBlob,
    reason: input.reason,
  };

  // Persist lightweight metadata synchronously to localStorage as an immediate fallback
  const store = getBrowserLocalStorage();
  if (store) {
    try {
      store.setItem(RECOVERY_META_KEY, JSON.stringify(buildRecoveryMetaFromSnapshot(snapshot)));
    } catch {
      // Ignore
    }
  }

  const db = await openRecoveryDatabase();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(RECOVERY_STORE_NAME, 'readwrite');
      const objectStore = tx.objectStore(RECOVERY_STORE_NAME);
      objectStore.put(snapshot, RECOVERY_ACTIVE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadFullProjectRecovery(
  fallbackConfig: VisualizerConfig
): Promise<ProjectRecoverySnapshot | null> {
  const db = await openRecoveryDatabase();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(RECOVERY_STORE_NAME, 'readonly');
      const req = tx.objectStore(RECOVERY_STORE_NAME).get(RECOVERY_ACTIVE_KEY);
      req.onsuccess = () => {
        db.close();
        const raw = req.result as Partial<ProjectRecoverySnapshot> | undefined;
        if (!raw || typeof raw !== 'object' || raw.version !== 2) {
          resolve(null);
          return;
        }
        resolve({
          version: 2,
          updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
          config: sanitizeProjectConfig(raw.config, fallbackConfig),
          cues: sanitizeRecoveryCues(raw.cues),
          timelineMarkers: sanitizeRecoveryMarkers(raw.timelineMarkers),
          activeProjectName: typeof raw.activeProjectName === 'string' ? raw.activeProjectName : null,
          activeSection: sanitizeStudioSection(raw.activeSection),
          fileName: typeof raw.fileName === 'string' ? raw.fileName : 'recovered-audio.wav',
          isDemoTrack: Boolean(raw.isDemoTrack),
          bgImageName: typeof raw.bgImageName === 'string' ? raw.bgImageName : null,
          audioBlob: raw.audioBlob instanceof Blob ? raw.audioBlob : null,
          bgImageBlob: raw.bgImageBlob instanceof Blob ? raw.bgImageBlob : null,
          reason: raw.reason === 'pre-export' || raw.reason === 'manual' ? raw.reason : 'autosave',
        });
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function clearFullProjectRecovery(): Promise<void> {
  clearExportInProgress();
  const store = getBrowserLocalStorage();
  if (store) {
    try {
      if ('removeItem' in store && typeof (store as Storage).removeItem === 'function') {
        (store as Storage).removeItem(RECOVERY_META_KEY);
      }
    } catch {
      // Ignore
    }
  }
  const db = await openRecoveryDatabase();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(RECOVERY_STORE_NAME, 'readwrite');
      tx.objectStore(RECOVERY_STORE_NAME).delete(RECOVERY_ACTIVE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
