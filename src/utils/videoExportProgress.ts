import type { VideoEditorGpuBackend } from './videoEditorPro200';

export type VideoExportPhase =
  | 'preparing'
  | 'encoding'
  | 'transitions'
  | 'muxing'
  | 'done'
  | 'error'
  | 'cancelled';

export interface VideoExportSliceStatus {
  index: number;
  label: string;
  progressPct: number;
  fps: number;
  speedX: number;
  done: boolean;
}

export interface VideoExportEventEntry {
  elapsedSec: number;
  phase: VideoExportPhase;
  message: string;
}

export interface VideoExportJobStatus {
  jobId: string;
  phase: VideoExportPhase;
  statusMessage: string;
  progressPct: number;
  elapsedSec: number;
  etaSec: number | null;
  totalDurationSec: number;
  encodedDurationSec: number;
  framesRendered: number;
  totalFrames: number;
  currentFps: number;
  speedX: number;
  bitrateKbps: number | null;
  outputBytes: number;
  estimatedTotalBytes: number;
  encoderName: string;
  backend: VideoEditorGpuBackend;
  gpuUtilizationMode: 'balanced' | 'max-gpu';
  parallelWorkers: number;
  activeSegmentLabel: string;
  completedClips: number;
  totalClips: number;
  slices: VideoExportSliceStatus[];
  resolutionLabel: string;
  targetFps: number;
  formatLabel: string;
  filename: string;
  downloadUrl: string | null;
  error: string | null;
  events: VideoExportEventEntry[];
}

export interface FfmpegProgressSample {
  frame: number | null;
  fps: number | null;
  bitrateKbps: number | null;
  totalSizeBytes: number | null;
  outTimeSec: number | null;
  speedX: number | null;
  isEnd: boolean;
}

export interface ParsedFfmpegProgressChunk {
  samples: FfmpegProgressSample[];
  carry: string;
}

function parseClockTimeToSec(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'N/A') return null;
  const parts = trimmed.split(':');
  if (parts.length !== 3) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  const s = Number(parts[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || !Number.isFinite(s)) return null;
  return Math.max(0, h * 3600 + m * 60 + s);
}

function parseBitrateKbps(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'n/a') return null;
  const match = trimmed.match(/([\d.]+)\s*(k|m)?bits\/s/);
  if (!match) return null;
  const val = Number(match[1]);
  if (!Number.isFinite(val) || val < 0) return null;
  if (match[2] === 'm') return val * 1000;
  if (match[2] === 'k') return val;
  return val / 1000;
}

function parseSpeedX(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'n/a') return null;
  const cleaned = trimmed.endsWith('x') ? trimmed.slice(0, -1) : trimmed;
  const val = Number(cleaned);
  return Number.isFinite(val) && val > 0 ? val : null;
}

/**
 * Parses streaming chunks emitted by FFmpeg `-progress pipe:1`.
 * Keeps incomplete trailing lines in `carry` across stream data events.
 */
export function parseFfmpegProgressChunk(
  chunk: string,
  carry = ''
): ParsedFfmpegProgressChunk {
  const combined = carry + chunk;
  const lines = combined.split(/\r?\n/);
  const nextCarry = lines.pop() ?? '';

  const samples: FfmpegProgressSample[] = [];
  let block: Record<string, string> = {};

  const flushBlock = (isEnd: boolean) => {
    const frameRaw = block.frame !== undefined ? Number(block.frame) : NaN;
    const fpsRaw = block.fps !== undefined ? Number(block.fps) : NaN;
    const sizeRaw = block.total_size !== undefined ? Number(block.total_size) : NaN;

    let outTimeSec: number | null = null;
    if (block.out_time_us !== undefined && block.out_time_us !== 'N/A') {
      const us = Number(block.out_time_us);
      if (Number.isFinite(us) && us >= 0) {
        outTimeSec = us / 1_000_000;
      }
    } else if (block.out_time_ms !== undefined && block.out_time_ms !== 'N/A') {
      // FFmpeg's out_time_ms field is actually reported in microseconds in FFmpeg 4-8
      const us = Number(block.out_time_ms);
      if (Number.isFinite(us) && us >= 0) {
        outTimeSec = us / 1_000_000;
      }
    } else if (block.out_time !== undefined) {
      outTimeSec = parseClockTimeToSec(block.out_time);
    }

    samples.push({
      frame: Number.isFinite(frameRaw) && frameRaw >= 0 ? Math.round(frameRaw) : null,
      fps: Number.isFinite(fpsRaw) && fpsRaw >= 0 ? fpsRaw : null,
      bitrateKbps: block.bitrate ? parseBitrateKbps(block.bitrate) : null,
      totalSizeBytes: Number.isFinite(sizeRaw) && sizeRaw >= 0 ? Math.round(sizeRaw) : null,
      outTimeSec,
      speedX: block.speed ? parseSpeedX(block.speed) : null,
      isEnd,
    });
    block = {};
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();
    if (key === 'progress') {
      flushBlock(val === 'end');
    } else {
      block[key] = val;
    }
  }

  return { samples, carry: nextCarry };
}

export interface ComputeVideoExportEtaInput {
  progressRatio: number; // 0..1
  elapsedSec: number;
  totalDurationSec: number;
  encodedDurationSec: number;
  speedX: number;
  previousEtaSec?: number | null;
}

/**
 * Computes a smooth, realistic estimated time remaining (seconds) by blending
 * FFmpeg's instantaneous realtime speed factor with wall-clock progress ratio.
 */
export function computeVideoExportEtaSec(input: ComputeVideoExportEtaInput): number | null {
  const ratio = Math.max(0, Math.min(1, input.progressRatio));
  const elapsed = Math.max(0, input.elapsedSec);
  if (ratio >= 0.998) return 0;

  let speedEstimate: number | null = null;
  if (
    Number.isFinite(input.speedX) &&
    input.speedX > 0.02 &&
    Number.isFinite(input.totalDurationSec) &&
    input.totalDurationSec > 0
  ) {
    const remainingMediaSec = Math.max(0, input.totalDurationSec - Math.max(0, input.encodedDurationSec));
    speedEstimate = remainingMediaSec / input.speedX;
  }

  let ratioEstimate: number | null = null;
  if (ratio >= 0.02 && elapsed >= 0.4) {
    ratioEstimate = (elapsed * (1 - ratio)) / ratio;
  }

  let rawEta: number | null = null;
  if (speedEstimate !== null && ratioEstimate !== null) {
    // Weight ratio estimate higher as progress advances past startup transients
    const ratioWeight = Math.min(0.75, Math.max(0.25, ratio));
    rawEta = ratioEstimate * ratioWeight + speedEstimate * (1 - ratioWeight);
  } else {
    rawEta = speedEstimate ?? ratioEstimate;
  }

  if (rawEta === null || !Number.isFinite(rawEta)) return null;
  const clamped = Math.max(0, Math.min(24 * 3600, rawEta));

  if (
    typeof input.previousEtaSec === 'number' &&
    Number.isFinite(input.previousEtaSec) &&
    input.previousEtaSec > 0
  ) {
    // Exponential smoothing prevents noisy frame-burst jitter in the countdown
    const alpha = 0.32;
    return Math.max(0, input.previousEtaSec * (1 - alpha) + clamped * alpha);
  }

  return clamped;
}

/**
 * Formats estimated time remaining into concise, scannable studio copy.
 */
export function formatEtaRemaining(etaSec: number | null | undefined): string {
  if (etaSec === null || etaSec === undefined || !Number.isFinite(etaSec) || etaSec < 0) {
    return 'Calculating…';
  }
  if (etaSec < 1) return '< 1s left';
  const totalSeconds = Math.ceil(etaSec);
  if (totalSeconds < 60) {
    return `${totalSeconds}s left`;
  }
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m left`;
  }
  return `${mins}m ${String(secs).padStart(2, '0')}s left`;
}

export interface PreExportVideoEstimateInput {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  bitrateMbps: number;
  backend: VideoEditorGpuBackend;
  gpuUtilizationMode: 'balanced' | 'max-gpu';
  clipCount: number;
  hasTransitions: boolean;
  isCpuOnlyFormat?: boolean;
}

export interface PreExportVideoEstimate {
  estimatedRenderSec: number;
  estimatedOutputBytes: number;
  estimatedTotalFrames: number;
  expectedSpeedX: number;
}

/**
 * Estimates pre-export render duration, file size, and frame count so users see
 * realistic expectations before starting a normal video export.
 */
export function estimatePreExportVideoRender(
  input: PreExportVideoEstimateInput
): PreExportVideoEstimate {
  const durationSec = Math.max(0.5, Number.isFinite(input.durationSec) ? input.durationSec : 1);
  const width = Math.max(16, Math.round(input.width || 1920));
  const height = Math.max(16, Math.round(input.height || 1080));
  const fps = Math.max(1, Math.round(input.fps || 30));
  const bitrateMbps = Math.max(1, Number.isFinite(input.bitrateMbps) ? input.bitrateMbps : 20);
  const pixels = width * height;
  const is4k = pixels >= 3840 * 2160 * 0.85;
  const is2k = !is4k && pixels >= 2560 * 1440 * 0.85;
  const isHardware = input.backend !== 'cpu' && !input.isCpuOnlyFormat;

  let baseSpeedX: number;
  if (isHardware) {
    baseSpeedX = is4k ? 2.4 : is2k ? 4.2 : 7.0;
    if (input.gpuUtilizationMode === 'max-gpu') {
      baseSpeedX *= 1.45;
    }
    if (fps >= 50) {
      baseSpeedX *= 0.68;
    }
  } else {
    baseSpeedX = is4k ? 0.35 : is2k ? 0.65 : 1.25;
    if (fps >= 50) {
      baseSpeedX *= 0.65;
    }
  }

  if (input.hasTransitions) {
    baseSpeedX *= 0.72;
  } else if (input.clipCount > 1) {
    baseSpeedX *= 0.86;
  }

  const expectedSpeedX = Math.max(0.15, Number(baseSpeedX.toFixed(2)));
  const estimatedRenderSec = Math.max(2, Math.round(durationSec / expectedSpeedX + 1.5));
  // Video bitrate + ~320 kbps audio + 3% container overhead
  const estimatedOutputBytes = Math.round(
    ((bitrateMbps * 1_000_000 + 320_000) / 8) * durationSec * 1.03
  );
  const estimatedTotalFrames = Math.max(1, Math.round(durationSec * fps));

  return {
    estimatedRenderSec,
    estimatedOutputBytes,
    estimatedTotalFrames,
    expectedSpeedX,
  };
}

export function formatBitrateKbps(kbps: number | null | undefined): string {
  if (kbps === null || kbps === undefined || !Number.isFinite(kbps) || kbps <= 0) {
    return '—';
  }
  if (kbps >= 1000) {
    return `${(kbps / 1000).toFixed(1)} Mbps`;
  }
  return `${Math.round(kbps)} kbps`;
}
