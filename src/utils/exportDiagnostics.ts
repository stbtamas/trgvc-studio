export type ExportDiagnosticLevel = 'info' | 'warn' | 'stall' | 'error' | 'success';

export type ExportDiagnosticPhase =
  | 'prep'
  | 'upscale'
  | 'render'
  | 'encode'
  | 'fallback'
  | 'done'
  | 'error';

export interface ExportDiagnosticEntry {
  id: number;
  wallElapsedSec: number;
  level: ExportDiagnosticLevel;
  phase: ExportDiagnosticPhase;
  frameIndex: number | null;
  totalFrames: number | null;
  frameTimestampSec: number | null;
  audioPlayheadSec: number | null;
  driftMs: number | null;
  renderFps: number | null;
  workerLabel?: string;
  message: string;
}

export type PipelineStallSeverity = 'none' | 'warning' | 'critical';

export interface PipelineStallState {
  isStalled: boolean;
  severity: PipelineStallSeverity;
  stalledForSec: number;
  thresholdSec: number;
  lastFrameIndex: number;
  lastFrameTimestampSec: number | null;
  lastAudioPlayheadSec: number | null;
  message: string;
}

export const INITIAL_PIPELINE_STALL_STATE: PipelineStallState = {
  isStalled: false,
  severity: 'none',
  stalledForSec: 0,
  thresholdSec: 5,
  lastFrameIndex: 0,
  lastFrameTimestampSec: null,
  lastAudioPlayheadSec: null,
  message: '',
};

/**
 * Computes signed sync delta in milliseconds between the rendered video frame timestamp
 * and the sampled audio playhead position. Values near 0 ms indicate frame-accurate lock.
 */
export function computeFrameAudioSyncDeltaMs(
  frameTimestampSec: number | null,
  audioPlayheadSec: number | null
): number | null {
  if (
    typeof frameTimestampSec !== 'number' ||
    typeof audioPlayheadSec !== 'number' ||
    !Number.isFinite(frameTimestampSec) ||
    !Number.isFinite(audioPlayheadSec)
  ) {
    return null;
  }
  return Math.round((frameTimestampSec - audioPlayheadSec) * 1000);
}

/**
 * Resolves a resolution- and hardware-aware stall detection threshold (in seconds)
 * so high-resolution exports don't false-alarm while genuine render hangs are caught fast.
 */
export function resolveRenderStallThresholdSec(options: {
  width: number;
  height: number;
  gpuAccelerated: boolean;
  workerCount?: number;
}): number {
  const pixels = Math.max(1, options.width * options.height);
  const is4k = pixels >= 3840 * 2160 * 0.85;
  const is2k = !is4k && pixels >= 2560 * 1440 * 0.85;

  if (options.gpuAccelerated) {
    if (is4k) return 7.5;
    if (is2k) return 5.5;
    return 4.5;
  }

  // Software CPU path naturally takes longer per frame at 2K/4K
  if (is4k) return 12.0;
  if (is2k) return 9.0;
  return 6.5;
}

/**
 * Evaluates whether the active render pipeline has stalled without emitting new frames.
 */
export function evaluateRenderPipelineStall(input: {
  status: 'idle' | 'upscaling' | 'rendering' | 'encoding' | 'done' | 'error';
  nowMs: number;
  renderStartMs: number;
  lastProgressMs: number;
  lastFrameIndex: number;
  totalFrames: number;
  lastFrameTimestampSec: number | null;
  lastAudioPlayheadSec: number | null;
  thresholdSec: number;
}): PipelineStallState {
  const thresholdSec = Math.max(1, input.thresholdSec);
  if (input.status !== 'rendering') {
    return {
      ...INITIAL_PIPELINE_STALL_STATE,
      thresholdSec,
      lastFrameIndex: input.lastFrameIndex,
      lastFrameTimestampSec: input.lastFrameTimestampSec,
      lastAudioPlayheadSec: input.lastAudioPlayheadSec,
    };
  }

  const anchorMs = input.lastProgressMs > 0 ? input.lastProgressMs : input.renderStartMs;
  if (anchorMs <= 0 || input.nowMs <= anchorMs) {
    return {
      ...INITIAL_PIPELINE_STALL_STATE,
      thresholdSec,
      lastFrameIndex: input.lastFrameIndex,
      lastFrameTimestampSec: input.lastFrameTimestampSec,
      lastAudioPlayheadSec: input.lastAudioPlayheadSec,
    };
  }

  const stalledForSec = Math.max(0, (input.nowMs - anchorMs) / 1000);
  if (stalledForSec < thresholdSec) {
    return {
      isStalled: false,
      severity: 'none',
      stalledForSec,
      thresholdSec,
      lastFrameIndex: input.lastFrameIndex,
      lastFrameTimestampSec: input.lastFrameTimestampSec,
      lastAudioPlayheadSec: input.lastAudioPlayheadSec,
      message: '',
    };
  }

  const criticalThresholdSec = thresholdSec * 2.4;
  const severity: PipelineStallSeverity =
    stalledForSec >= criticalThresholdSec ? 'critical' : 'warning';
  const frameStamp = formatDiagnosticTimecode(input.lastFrameTimestampSec);
  const audioStamp = formatDiagnosticTimecode(input.lastAudioPlayheadSec);
  const progressText =
    input.totalFrames > 0
      ? `frame ${input.lastFrameIndex}/${input.totalFrames}`
      : `frame ${input.lastFrameIndex}`;

  const message =
    severity === 'critical'
      ? `Render pipeline appears frozen (${stalledForSec.toFixed(1)}s without new frames at ${progressText} · video ${frameStamp} vs audio ${audioStamp}).`
      : `Render pipeline stalled for ${stalledForSec.toFixed(1)}s at ${progressText} (video ${frameStamp} vs audio ${audioStamp}).`;

  return {
    isStalled: true,
    severity,
    stalledForSec,
    thresholdSec,
    lastFrameIndex: input.lastFrameIndex,
    lastFrameTimestampSec: input.lastFrameTimestampSec,
    lastAudioPlayheadSec: input.lastAudioPlayheadSec,
    message,
  };
}

function isPinnedDiagnosticMilestone(entry: ExportDiagnosticEntry): boolean {
  return (
    entry.phase === 'fallback' ||
    entry.phase === 'error' ||
    entry.level === 'warn' ||
    entry.level === 'error' ||
    entry.level === 'stall'
  );
}

/**
 * Appends a diagnostic entry while capping buffer size cleanly for long-duration exports
 * (preserves the initial export-start entry, key fallback/warn/stall/error milestones,
 * and the newest rolling render tail entries).
 */
export function appendDiagnosticEntry(
  entries: ExportDiagnosticEntry[],
  next: Omit<ExportDiagnosticEntry, 'id'>,
  maxEntries = 140
): ExportDiagnosticEntry[] {
  const cap = Math.max(10, maxEntries);
  const nextId = entries.length > 0 ? entries[entries.length - 1].id + 1 : 1;
  const created: ExportDiagnosticEntry = { id: nextId, ...next };
  const combined = [...entries, created];
  if (combined.length <= cap) {
    return combined;
  }

  const first = combined[0];
  const rest = combined.slice(1);
  const maxPinned = Math.min(16, Math.max(2, Math.floor(cap / 4)));

  // Collect up to maxPinned milestone entries from the earlier window that would otherwise be evicted
  const provisionalTailCount = Math.max(1, cap - 1);
  const splitIdx = Math.max(0, rest.length - provisionalTailCount);
  const evictableHead = rest.slice(0, splitIdx);
  const pinnedFromHead = evictableHead.filter(isPinnedDiagnosticMilestone).slice(-maxPinned);

  const remainingForTail = Math.max(1, cap - 1 - pinnedFromHead.length);
  const tail = rest.slice(-remainingForTail);
  return [first, ...pinnedFromHead, ...tail];
}

/**
 * Formats a timestamp in seconds as `MM:SS.cc` (centisecond precision) for frame/audio comparison.
 */
export function formatDiagnosticTimecode(sec: number | null): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec < 0) {
    return '--:--.--';
  }
  const totalCentis = Math.round(sec * 100);
  const centis = totalCentis % 100;
  const totalSec = Math.floor(totalCentis / 100);
  const seconds = totalSec % 60;
  const minutes = Math.floor(totalSec / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function formatSyncDeltaLabel(driftMs: number | null): string {
  if (driftMs === null || !Number.isFinite(driftMs)) return '--';
  if (driftMs === 0) return '0ms';
  return `${driftMs > 0 ? '+' : ''}${Math.round(driftMs)}ms`;
}

/**
 * Formats the diagnostic log as a clean plain-text report for clipboard export / debugging.
 */
export function formatDiagnosticsAsText(
  entries: ExportDiagnosticEntry[],
  summary?: {
    resolution?: string;
    fps?: number;
    clipDurationSec?: number;
    pipeline?: string;
  }
): string {
  const headerLines = [
    'TRGVC Studio Export Diagnostic Log',
    summary
      ? `Target: ${summary.resolution ?? 'unknown'} @ ${summary.fps ?? 30}fps · Clip: ${
          typeof summary.clipDurationSec === 'number'
            ? `${summary.clipDurationSec.toFixed(2)}s`
            : 'unknown'
        }${summary.pipeline ? ` · Pipeline: ${summary.pipeline}` : ''}`
      : null,
    'Wall(s) | Phase    | Frame TS  | Audio Pos | Sync   | Event',
    '--------+----------+-----------+-----------+--------+--------------------------------',
  ].filter((line): line is string => Boolean(line));

  const bodyLines = entries.map((e) => {
    const wall = e.wallElapsedSec.toFixed(2).padStart(7, ' ');
    const phase = e.phase.toUpperCase().padEnd(8, ' ');
    const fts = formatDiagnosticTimecode(e.frameTimestampSec).padEnd(9, ' ');
    const ats = formatDiagnosticTimecode(e.audioPlayheadSec).padEnd(9, ' ');
    const sync = formatSyncDeltaLabel(e.driftMs).padStart(6, ' ');
    const workerPrefix = e.workerLabel ? `[${e.workerLabel}] ` : '';
    return `${wall} | ${phase} | ${fts} | ${ats} | ${sync} | ${workerPrefix}${e.message}`;
  });

  return [...headerLines, ...bodyLines].join('\n');
}
