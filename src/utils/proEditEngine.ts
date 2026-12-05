import type { ChangelogEntry } from './appVersion';

// ============================================================================
// 1. BROADCAST J / K / L SHUTTLE TRANSPORT STATE MACHINE (Premiere Pro NLE)
// ============================================================================

export type ShuttleRate = -8 | -4 | -2 | -1 | 0 | 1 | 2 | 4 | 8;

const FORWARD_STEPS: readonly ShuttleRate[] = [1, 2, 4, 8];
const REVERSE_STEPS: readonly ShuttleRate[] = [-1, -2, -4, -8];

/**
 * Computes the next broadcast J-K-L shuttle playback rate:
 * - 'l': starts forward playback at 1x, or ramps up 1x -> 2x -> 4x -> 8x;
 *        if currently reversing, decelerates smoothly or flips to +1x.
 * - 'j': starts reverse playback at -1x, or ramps up -1x -> -2x -> -4x -> -8x;
 *        if currently going forward, decelerates smoothly or flips to -1x.
 * - 'k': immediate transport stop (0x).
 */
export function stepShuttleRate(current: ShuttleRate, key: 'j' | 'k' | 'l'): ShuttleRate {
  if (key === 'k') return 0;

  if (key === 'l') {
    if (current <= 0) return 1;
    const idx = FORWARD_STEPS.indexOf(current);
    return idx >= 0 && idx < FORWARD_STEPS.length - 1 ? FORWARD_STEPS[idx + 1] : 8;
  }

  // key === 'j'
  if (current >= 0) return -1;
  const idx = REVERSE_STEPS.indexOf(current);
  return idx >= 0 && idx < REVERSE_STEPS.length - 1 ? REVERSE_STEPS[idx + 1] : -8;
}

export function formatShuttleBadge(rate: ShuttleRate): string {
  if (rate === 0) return 'STOP';
  return rate > 0 ? `+${rate}×` : `${rate}×`;
}

/**
 * Steps playhead by an exact frame count (e.g., -1, +1, -10, +10), clamped to [0, durationSec].
 */
export function stepFrameTime(
  currentSec: number,
  deltaFrames: number,
  fps: number,
  durationSec: number
): number {
  const safeFps = Math.max(1, Number.isFinite(fps) ? fps : 30);
  const safeDur = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  const next = currentSec + deltaFrames / safeFps;
  const clamped = Math.max(0, Math.min(safeDur, next));
  return Number(clamped.toFixed(4));
}

// ============================================================================
// 2. PROGRAM MONITOR RESOLUTION SCALING & ZOOM OPTIMIZATION
// ============================================================================

export type MonitorZoomPreset = 'fit' | 50 | 100 | 150 | 200;

export const MONITOR_ZOOM_PRESETS: ReadonlyArray<{ id: MonitorZoomPreset; label: string }> = [
  { id: 'fit', label: 'Fit' },
  { id: 50, label: '50%' },
  { id: 100, label: '100%' },
  { id: 150, label: '150%' },
  { id: 200, label: '200%' },
];

export interface PlaybackBufferSpec {
  width: number;
  height: number;
  pixelSavingsPct: number;
  label: string;
}

/**
 * Computes even-aligned compositor backing buffer dimensions for Full / 1/2 / 1/4
 * playback proxy modes and reports exact pixel-fill savings.
 */
export function resolvePlaybackBufferDimensions(
  nativeWidth: number,
  nativeHeight: number,
  previewScale: 1 | 0.5 | 0.25
): PlaybackBufferSpec {
  const safeW = Math.max(16, Math.round(nativeWidth || 1920));
  const safeH = Math.max(16, Math.round(nativeHeight || 1080));
  const rawW = Math.max(16, Math.round(safeW * previewScale));
  const rawH = Math.max(16, Math.round(safeH * previewScale));
  const width = rawW % 2 === 0 ? rawW : rawW + 1;
  const height = rawH % 2 === 0 ? rawH : rawH + 1;
  const pixelSavingsPct =
    previewScale === 1 ? 0 : previewScale === 0.5 ? 75 : 94;
  const label =
    previewScale === 1 ? 'Full' : previewScale === 0.5 ? '1/2' : '1/4';
  return { width, height, pixelSavingsPct, label };
}

// ============================================================================
// 3. PHOTO DARKROOM HISTORY SNAPSHOTS & INTERACTIVE SCRUB OPTIMIZER
// ============================================================================

export interface PhotoEditSnapshot<TSettings> {
  id: string;
  name: string;
  createdAt: number;
  settings: TSettings;
}

const MAX_PHOTO_SNAPSHOTS = 16;

export function createPhotoSnapshot<TSettings>(
  snapshots: readonly PhotoEditSnapshot<TSettings>[],
  settings: TSettings,
  customName?: string,
  nowMs = Date.now()
): PhotoEditSnapshot<TSettings>[] {
  const index = snapshots.length + 1;
  const name = customName?.trim() || `Snapshot ${index}`;
  const cloned = JSON.parse(JSON.stringify(settings)) as TSettings;
  const entry: PhotoEditSnapshot<TSettings> = {
    id: `snap-${nowMs}-${index}`,
    name,
    createdAt: nowMs,
    settings: cloned,
  };
  return [entry, ...snapshots].slice(0, MAX_PHOTO_SNAPSHOTS);
}

export function removePhotoSnapshot<TSettings>(
  snapshots: readonly PhotoEditSnapshot<TSettings>[],
  snapshotId: string
): PhotoEditSnapshot<TSettings>[] {
  return snapshots.filter((s) => s.id !== snapshotId);
}

export type PhotoCompositionGuide = 'none' | 'thirds' | 'golden' | 'crosshair';

export const PHOTO_COMPOSITION_GUIDES: ReadonlyArray<{
  id: PhotoCompositionGuide;
  label: string;
}> = [
  { id: 'none', label: 'No Guide' },
  { id: 'thirds', label: 'Rule of Thirds' },
  { id: 'golden', label: 'Golden Ratio' },
  { id: 'crosshair', label: 'Center Crosshair' },
];

export function nextCompositionGuide(current: PhotoCompositionGuide): PhotoCompositionGuide {
  const idx = PHOTO_COMPOSITION_GUIDES.findIndex((g) => g.id === current);
  return PHOTO_COMPOSITION_GUIDES[(idx + 1) % PHOTO_COMPOSITION_GUIDES.length].id;
}

/**
 * Determines optimal working preview dimension for Photo Studio pixel pipeline.
 * During active slider dragging with heavy spatial filters (Radial Blur, Motion Blur,
 * Emboss, Sharpen, Denoise), uses a fast draft resolution (720px) for 60fps interaction,
 * then resolves to full crisp preview (1600px) immediately on release.
 */
export function resolvePhotoPreviewMaxDim(input: {
  isInteractiveScrubbing: boolean;
  hasHeavySpatialFilter: boolean;
  performanceMode: 'quality' | 'fast';
}): number {
  if (input.performanceMode === 'fast') {
    return input.isInteractiveScrubbing ? 640 : 1120;
  }
  if (input.isInteractiveScrubbing && input.hasHeavySpatialFilter) {
    return 720;
  }
  if (input.isInteractiveScrubbing) {
    return 1080;
  }
  return 1600;
}

// ============================================================================
// 4. CHANGELOG SEARCH, CATEGORY FILTERING & MARKDOWN EXPORT
// ============================================================================

export type ChangelogCategoryFilter = 'all' | 'added' | 'optimized' | 'changed' | 'fixed';

export const CHANGELOG_CATEGORY_FILTERS: ReadonlyArray<{
  id: ChangelogCategoryFilter;
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'added', label: 'Added' },
  { id: 'optimized', label: 'Optimized' },
  { id: 'changed', label: 'Changed' },
  { id: 'fixed', label: 'Fixed' },
];

function headingMatchesCategory(heading: string, category: ChangelogCategoryFilter): boolean {
  if (category === 'all') return true;
  const h = heading.trim().toLowerCase();
  if (category === 'optimized') {
    return h.includes('optim') || h.includes('perf') || h.includes('speed');
  }
  return h.includes(category);
}

export function filterChangelogEntries(
  entries: readonly ChangelogEntry[],
  options: { query?: string; category?: ChangelogCategoryFilter }
): ChangelogEntry[] {
  const q = (options.query || '').trim().toLowerCase();
  const category = options.category ?? 'all';

  const result: ChangelogEntry[] = [];
  for (const entry of entries) {
    const versionMatches =
      q.length > 0 &&
      (entry.version.toLowerCase().includes(q) ||
        `v${entry.version}`.toLowerCase().includes(q) ||
        (entry.title || '').toLowerCase().includes(q));

    const filteredSections = entry.sections
      .filter((sec) => headingMatchesCategory(sec.heading, category))
      .map((sec) => ({
        heading: sec.heading,
        items:
          !q || versionMatches
            ? sec.items
            : sec.items.filter(
                (item) =>
                  item.toLowerCase().includes(q) || sec.heading.toLowerCase().includes(q)
              ),
      }))
      .filter((sec) => sec.items.length > 0);

    if (filteredSections.length > 0) {
      result.push({
        ...entry,
        sections: filteredSections,
      });
    } else if (
      entry.sections.length === 0 &&
      category === 'all' &&
      (!q || versionMatches || entry.rawNotes.toLowerCase().includes(q))
    ) {
      result.push(entry);
    }
  }

  return result;
}

export function formatChangelogAsMarkdown(entries: readonly ChangelogEntry[]): string {
  const lines: string[] = ['# TRGVC Studio Changelog', ''];
  for (const entry of entries) {
    lines.push(`## [${entry.version}]${entry.date ? ` - ${entry.date}` : ''}`);
    lines.push('');
    for (const sec of entry.sections) {
      lines.push(`### ${sec.heading}`);
      for (const item of sec.items) {
        lines.push(`- ${item}`);
      }
      lines.push('');
    }
  }
  return lines.join('\n').trim() + '\n';
}
