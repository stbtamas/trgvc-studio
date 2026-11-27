import type {
  AspectRatioId,
  ExportFps,
  ExportResolutionId,
  ExportVideoFormatId,
  PalettePreset,
  VisualizerConfig,
  VisualizerTemplateId,
} from '../types';
import { getResolutionDimensions } from './exportResolution';

export type BatchExportItemStatus =
  | 'queued'
  | 'decoding'
  | 'rendering'
  | 'encoding'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type BatchExportDurationMode = 'full' | 'preview-5s' | 'preview-15s' | 'preview-30s';

export type BatchExportFormatId = Extract<
  ExportVideoFormatId,
  'mp4-h264' | 'mp4-hevc' | 'webm-vp9'
>;

export interface BatchTemplateSnapshot {
  templateId: VisualizerTemplateId;
  templateName: string;
  paletteId: string;
  paletteName: string;
  palette: PalettePreset;
  aspectRatio: AspectRatioId;
  exportResolution: ExportResolutionId;
  exportFps: ExportFps;
  capturedAtMs: number;
  configSnapshot: VisualizerConfig;
}

export interface BatchExportJobItem {
  id: string;
  file: File;
  fileName: string;
  relativePath: string;
  folderName: string;
  trackTitle: string;
  artistName: string;
  fileSizeBytes: number;
  durationSec: number | null;
  status: BatchExportItemStatus;
  progressPct: number;
  phaseLabel: string;
  appliedTemplate: BatchTemplateSnapshot;
  outputBlob: Blob | null;
  outputUrl: string | null;
  outputFileName: string | null;
  outputBytes: number;
  outputMimeType: string | null;
  encoderLabel: string | null;
  errorMessage: string | null;
  addedAtMs: number;
  startedAtMs: number | null;
  completedAtMs: number | null;
}

export interface BatchQueueSummary {
  total: number;
  queued: number;
  active: number;
  completed: number;
  failed: number;
  cancelled: number;
  overallProgressPct: number;
  activeJobId: string | null;
  activeJobTitle: string | null;
  totalOutputBytes: number;
  isRunning: boolean;
  isPaused: boolean;
}

export interface BatchFileDescriptor {
  name: string;
  relativePath?: string;
  size: number;
  type?: string;
}

const SUPPORTED_AUDIO_EXTENSIONS = new Set([
  'mp3',
  'wav',
  'wave',
  'flac',
  'ogg',
  'oga',
  'm4a',
  'aac',
  'opus',
  'aif',
  'aiff',
  'wma',
  'webm',
  'mp4',
]);

const IGNORED_SYSTEM_FILENAMES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini']);

/**
 * Checks whether a file discovered inside a folder upload or multi-file drop
 * is a supported audio track (ignoring macOS/Windows metadata & non-audio assets).
 */
export function isSupportedBatchAudioFile(fileName: string, mimeType = ''): boolean {
  const trimmed = fileName.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  const baseName = lower.split(/[\\/]/).pop() ?? lower;
  if (baseName.startsWith('._') || IGNORED_SYSTEM_FILENAMES.has(baseName)) {
    return false;
  }

  const lowerMime = mimeType.trim().toLowerCase();
  if (lowerMime.startsWith('audio/')) {
    return true;
  }

  const dotIdx = baseName.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === baseName.length - 1) {
    return false;
  }
  const ext = baseName.slice(dotIdx + 1);
  // Treat video/mp4 or video/webm as non-audio unless extension is clearly audio
  if (lowerMime.startsWith('video/') && ext === 'mp4') {
    return false;
  }
  return SUPPORTED_AUDIO_EXTENSIONS.has(ext);
}

/**
 * Converts a raw audio filename like "01 - Midnight_Signal (Master).wav" into
 * a clean display title ("Midnight Signal (Master)").
 */
export function deriveTrackTitleFromFilename(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName;
  const withoutExt = base.replace(/\.[^.]+$/, '');
  const withoutLeadingTrackNum = withoutExt.replace(/^\s*\d{1,3}\s*[-._)]\s*/, '');
  const cleaned = withoutLeadingTrackNum
    .replace(/[_]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || withoutExt.trim() || 'Untitled Track';
}

/**
 * Extracts the top-level or immediate folder label from a browser webkitRelativePath.
 */
export function extractFolderNameFromRelativePath(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!normalized || !normalized.includes('/')) {
    return 'Single Files';
  }
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length <= 1) return 'Single Files';
  return parts.slice(0, -1).join('/');
}

/**
 * Captures a deep, immutable snapshot of the currently active visualizer template,
 * palette, and configuration so queued items render with the exact look applied.
 */
export function createBatchTemplateSnapshot(
  config: VisualizerConfig,
  activePalette: PalettePreset,
  templateName: string,
  capturedAtMs = Date.now()
): BatchTemplateSnapshot {
  const paletteCopy: PalettePreset = { ...activePalette };
  const configCopy: VisualizerConfig = {
    ...config,
    syncWithAlbumArt: false,
    paletteId: paletteCopy.id,
    customPalette: paletteCopy,
    audioEffects: { ...config.audioEffects },
    audioMaster: { ...config.audioMaster },
    audioTrim: { ...config.audioTrim },
    visualizerOffset: { ...config.visualizerOffset },
    visualizerChanges: { ...config.visualizerChanges },
    lyricOffset: { ...config.lyricOffset },
    textAppearance: { ...config.textAppearance },
    cinemaFx: config.cinemaFx ? { ...config.cinemaFx } : undefined,
  };

  return {
    templateId: config.template,
    templateName: templateName || config.template,
    paletteId: paletteCopy.id,
    paletteName: paletteCopy.name,
    palette: paletteCopy,
    aspectRatio: config.aspectRatio,
    exportResolution: config.exportResolution,
    exportFps: config.exportFps,
    capturedAtMs,
    configSnapshot: configCopy,
  };
}

/**
 * Builds deterministic queue items from a list of uploaded folder or multi-select files,
 * filtering out non-audio files and deduplicating identical relativePath+size pairs.
 */
export function partitionBatchAudioCandidates<T extends BatchFileDescriptor>(
  files: readonly T[],
  existingKeys: ReadonlySet<string> = new Set()
): {
  accepted: Array<{
    source: T;
    dedupeKey: string;
    relativePath: string;
    folderName: string;
    trackTitle: string;
  }>;
  skippedNonAudio: number;
  skippedDuplicates: number;
} {
  const seen = new Set(existingKeys);
  const accepted: Array<{
    source: T;
    dedupeKey: string;
    relativePath: string;
    folderName: string;
    trackTitle: string;
  }> = [];
  let skippedNonAudio = 0;
  let skippedDuplicates = 0;

  const sorted = [...files].sort((a, b) => {
    const pathA = (a.relativePath || a.name).toLowerCase();
    const pathB = (b.relativePath || b.name).toLowerCase();
    return pathA.localeCompare(pathB, undefined, { numeric: true });
  });

  for (const item of sorted) {
    if (!isSupportedBatchAudioFile(item.name, item.type)) {
      skippedNonAudio += 1;
      continue;
    }
    const relativePath = (item.relativePath && item.relativePath.trim()) || item.name;
    const dedupeKey = `${relativePath.toLowerCase()}::${item.size}`;
    if (seen.has(dedupeKey)) {
      skippedDuplicates += 1;
      continue;
    }
    seen.add(dedupeKey);
    accepted.push({
      source: item,
      dedupeKey,
      relativePath,
      folderName: extractFolderNameFromRelativePath(relativePath),
      trackTitle: deriveTrackTitleFromFilename(item.name),
    });
  }

  return { accepted, skippedNonAudio, skippedDuplicates };
}

export function isActiveBatchStatus(status: BatchExportItemStatus): boolean {
  return status === 'decoding' || status === 'rendering' || status === 'encoding';
}

/**
 * Re-stamps the current active template & palette onto queued (or all non-active) items.
 * When `scope === 'all'`, completed/failed/cancelled items also get updated and can optionally
 * be re-queued if `requeueCompleted` is true.
 */
export function applyTemplateSnapshotToBatchItems<
  T extends Pick<BatchExportJobItem, 'id' | 'status' | 'appliedTemplate' | 'progressPct' | 'phaseLabel' | 'errorMessage'>
>(
  items: readonly T[],
  snapshot: BatchTemplateSnapshot,
  scope: 'pending' | 'all' = 'all',
  requeueCompleted = false
): { items: T[]; updatedCount: number } {
  let updatedCount = 0;
  const next = items.map((item) => {
    if (isActiveBatchStatus(item.status)) {
      return item;
    }
    if (scope === 'pending' && item.status !== 'queued') {
      return item;
    }
    updatedCount += 1;
    if (requeueCompleted && (item.status === 'completed' || item.status === 'failed' || item.status === 'cancelled')) {
      return {
        ...item,
        appliedTemplate: snapshot,
        status: 'queued' as BatchExportItemStatus,
        progressPct: 0,
        phaseLabel: 'Queued with updated look',
        errorMessage: null,
      };
    }
    return {
      ...item,
      appliedTemplate: snapshot,
    };
  });

  return { items: next, updatedCount };
}

/**
 * Reorders an item up or down within the queue while preserving immutable state.
 */
export function reorderBatchItem<T extends { id: string }>(
  items: readonly T[],
  id: string,
  direction: 'up' | 'down'
): T[] {
  const index = items.findIndex((item) => item.id === id);
  if (index === -1) return [...items];
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= items.length) return [...items];

  const copy = [...items];
  const [moved] = copy.splice(index, 1);
  copy.splice(targetIndex, 0, moved);
  return copy;
}

/**
 * Selects the next item eligible for background processing.
 */
export function selectNextRunnableBatchItem<
  T extends Pick<BatchExportJobItem, 'id' | 'status'>
>(items: readonly T[]): T | null {
  return items.find((item) => item.status === 'queued') ?? null;
}

/**
 * Computes aggregate counts and weighted 0..100 overall progress for the batch queue.
 */
export function computeBatchQueueSummary(
  items: readonly Pick<
    BatchExportJobItem,
    'id' | 'trackTitle' | 'status' | 'progressPct' | 'outputBytes'
  >[],
  isRunning: boolean,
  isPaused: boolean
): BatchQueueSummary {
  let queued = 0;
  let active = 0;
  let completed = 0;
  let failed = 0;
  let cancelled = 0;
  let totalOutputBytes = 0;
  let progressAccumulator = 0;
  let activeJobId: string | null = null;
  let activeJobTitle: string | null = null;

  for (const item of items) {
    totalOutputBytes += item.outputBytes || 0;
    if (item.status === 'queued') {
      queued += 1;
    } else if (isActiveBatchStatus(item.status)) {
      active += 1;
      activeJobId = item.id;
      activeJobTitle = item.trackTitle;
      progressAccumulator += Math.max(0, Math.min(100, item.progressPct));
    } else if (item.status === 'completed') {
      completed += 1;
      progressAccumulator += 100;
    } else if (item.status === 'failed') {
      failed += 1;
      progressAccumulator += 100;
    } else if (item.status === 'cancelled') {
      cancelled += 1;
      progressAccumulator += 100;
    }
  }

  const total = items.length;
  const overallProgressPct =
    total === 0 ? 0 : Math.max(0, Math.min(100, Math.round(progressAccumulator / total)));

  return {
    total,
    queued,
    active,
    completed,
    failed,
    cancelled,
    overallProgressPct,
    activeJobId,
    activeJobTitle,
    totalOutputBytes,
    isRunning,
    isPaused,
  };
}

/**
 * Resolves the render clip duration for a track based on the user's Batch Duration Mode.
 */
export function clampBatchClipDuration(
  trackDurationSec: number,
  durationMode: BatchExportDurationMode
): number {
  const safeDuration = Number.isFinite(trackDurationSec) && trackDurationSec > 0 ? trackDurationSec : 15;
  switch (durationMode) {
    case 'preview-5s':
      return Math.min(safeDuration, 5);
    case 'preview-15s':
      return Math.min(safeDuration, 15);
    case 'preview-30s':
      return Math.min(safeDuration, 30);
    case 'full':
    default:
      return safeDuration;
  }
}

/**
 * Builds a clean, filesystem-safe video filename for a batch-exported track.
 */
export function buildBatchOutputFilename(
  trackTitle: string,
  templateId: string,
  extension: string
): string {
  const safeTitle =
    trackTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'track';
  const safeTemplate =
    templateId
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'visualizer';
  const cleanExt = extension.replace(/^\./, '').toLowerCase() || 'mp4';
  return `${safeTitle}_${safeTemplate}.${cleanExt}`;
}

/**
 * Estimates total audio duration and render frame count across all non-completed tracks.
 */
export function estimateBatchWorkload(
  items: readonly Pick<BatchExportJobItem, 'durationSec' | 'status'>[],
  aspectRatio: AspectRatioId,
  resolution: ExportResolutionId,
  fps: ExportFps,
  durationMode: BatchExportDurationMode
): {
  pendingCount: number;
  totalClipSec: number;
  totalFrames: number;
  width: number;
  height: number;
} {
  const dims = getResolutionDimensions(aspectRatio, resolution);
  let pendingCount = 0;
  let totalClipSec = 0;

  for (const item of items) {
    if (item.status === 'completed' || item.status === 'cancelled') continue;
    pendingCount += 1;
    const rawDuration = item.durationSec && item.durationSec > 0 ? item.durationSec : 15;
    totalClipSec += clampBatchClipDuration(rawDuration, durationMode);
  }

  return {
    pendingCount,
    totalClipSec: Math.round(totalClipSec * 10) / 10,
    totalFrames: Math.round(totalClipSec * fps),
    width: dims.width,
    height: dims.height,
  };
}

export function formatBatchBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}
