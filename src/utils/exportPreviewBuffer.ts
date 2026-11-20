import type { LyricCue } from '../types';
import type { ExportDiagnosticEntry } from './exportDiagnostics';

export const PREVIEW_EXPORT_BUFFER_SEC = 5;

export type ExportRangeMode = 'full' | 'custom' | 'preview';

export interface PreviewExportWindow {
  startSec: number;
  endSec: number;
  durationSec: number;
  isCappedToBuffer: boolean;
  anchoredLyricText: string | null;
}

export interface PreviewSyncAudit {
  maxAbsDriftMs: number;
  sampleCount: number;
  hadStall: boolean;
  status: 'synced' | 'drift' | 'stalled';
}

/**
 * Finds the first lyric cue that falls within [minBound, maxBound] so users can
 * jump their 5-second preview export buffer straight to a vocal section.
 */
export function resolveFirstLyricAnchorInRange(
  cues: LyricCue[],
  minBound: number,
  maxBound: number
): { startSec: number; text: string } | null {
  if (!Array.isArray(cues) || cues.length === 0) return null;
  const safeMin = Math.max(0, Number.isFinite(minBound) ? minBound : 0);
  const safeMax = Math.max(safeMin, Number.isFinite(maxBound) ? maxBound : safeMin);

  const sorted = [...cues]
    .filter((c) => typeof c.text === 'string' && c.text.trim().length > 0)
    .sort((a, b) => a.startTime - b.startTime);

  for (const cue of sorted) {
    if (cue.endTime <= safeMin + 0.1) continue;
    if (cue.startTime >= safeMax - 0.1) break;
    // Start ~0.25s ahead of the lyric entrance so beat lead-in and entrance animation are visible
    const anchor = Math.max(safeMin, Number((cue.startTime - 0.25).toFixed(2)));
    return { startSec: anchor, text: cue.text.trim() };
  }

  return null;
}

/**
 * Computes a clamped 5-second (or shorter if track < 5s) Preview Export buffer window
 * within [minBound, maxBound], reporting whether a lyric cue appears inside the buffer.
 */
export function resolvePreviewExportWindow(options: {
  minBound: number;
  maxBound: number;
  requestedStartSec?: number;
  bufferDurationSec?: number;
  cues?: LyricCue[];
}): PreviewExportWindow {
  const safeMin = Math.max(0, Number.isFinite(options.minBound) ? options.minBound : 0);
  const safeMax = Math.max(safeMin + 1, Number.isFinite(options.maxBound) ? options.maxBound : safeMin + 1);
  const availableSpan = Math.max(1, safeMax - safeMin);
  const targetBuffer = Math.max(
    1,
    Number.isFinite(options.bufferDurationSec)
      ? Number(options.bufferDurationSec)
      : PREVIEW_EXPORT_BUFFER_SEC
  );
  const durationSec = Math.min(targetBuffer, availableSpan);
  const maxStart = Math.max(safeMin, safeMax - durationSec);
  const requested =
    typeof options.requestedStartSec === 'number' && Number.isFinite(options.requestedStartSec)
      ? options.requestedStartSec
      : safeMin;
  const startSec = Number(Math.max(safeMin, Math.min(requested, maxStart)).toFixed(2));
  const endSec = Number(Math.min(safeMax, startSec + durationSec).toFixed(2));
  const actualDuration = Number(Math.max(1, endSec - startSec).toFixed(2));

  let anchoredLyricText: string | null = null;
  if (Array.isArray(options.cues)) {
    const match = options.cues.find(
      (c) =>
        typeof c.text === 'string' &&
        c.text.trim().length > 0 &&
        c.endTime > startSec + 0.1 &&
        c.startTime < endSec - 0.1
    );
    if (match) {
      anchoredLyricText = match.text.trim();
    }
  }

  return {
    startSec,
    endSec,
    durationSec: actualDuration,
    isCappedToBuffer: availableSpan > targetBuffer + 0.01,
    anchoredLyricText,
  };
}

/**
 * Audits frame-vs-audio diagnostic entries from a completed Preview Export buffer
 * to summarize sync lock before committing to a full-length render.
 */
export function computePreviewSyncAudit(entries: ExportDiagnosticEntry[]): PreviewSyncAudit {
  let maxAbsDriftMs = 0;
  let sampleCount = 0;
  let hadStall = false;

  for (const entry of entries) {
    if (entry.level === 'stall') {
      hadStall = true;
    }
    if (entry.phase === 'render' && typeof entry.driftMs === 'number' && Number.isFinite(entry.driftMs)) {
      sampleCount += 1;
      const absDrift = Math.abs(entry.driftMs);
      if (absDrift > maxAbsDriftMs) {
        maxAbsDriftMs = absDrift;
      }
    }
  }

  const status: PreviewSyncAudit['status'] = hadStall
    ? 'stalled'
    : maxAbsDriftMs >= 80
      ? 'drift'
      : 'synced';

  return {
    maxAbsDriftMs,
    sampleCount,
    hadStall,
    status,
  };
}
