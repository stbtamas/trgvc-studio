import type { VisualizerConfig, VisualizerOffset } from '../types';
import { computeShiftedBeatPhase } from './beatAlignment';
import { clampVisualizerOffsetAxis, normalizeVisualizerOffset } from './visualizerPosition';

export interface BeatGridGuideLine {
  offset: number;
  label: string;
  kind: 'center' | 'quarter' | 'third';
}

export const BEAT_GRID_GUIDE_LINES: readonly BeatGridGuideLine[] = [
  { offset: -0.33, label: '-33%', kind: 'third' },
  { offset: -0.25, label: '-25%', kind: 'quarter' },
  { offset: 0, label: 'Center', kind: 'center' },
  { offset: 0.25, label: '+25%', kind: 'quarter' },
  { offset: 0.33, label: '+33%', kind: 'third' },
];

export const DEFAULT_SNAP_THRESHOLD = 0.024;

export interface SnapResult {
  offset: VisualizerOffset;
  snappedX: number | null;
  snappedY: number | null;
  labelX: string | null;
  labelY: string | null;
}

export function snapAxisToBeatGrid(
  value: number,
  enabled: boolean,
  threshold = DEFAULT_SNAP_THRESHOLD,
  clampAxis: (v: number) => number = clampVisualizerOffsetAxis
): { value: number; snappedTo: number | null; label: string | null } {
  const clamped = clampAxis(value);
  if (!enabled) {
    return { value: clamped, snappedTo: null, label: null };
  }

  let bestLine: BeatGridGuideLine | null = null;
  let bestDist = Infinity;

  for (const line of BEAT_GRID_GUIDE_LINES) {
    const dist = Math.abs(clamped - line.offset);
    if (dist <= threshold && dist < bestDist) {
      bestDist = dist;
      bestLine = line;
    }
  }

  if (!bestLine) {
    return { value: clamped, snappedTo: null, label: null };
  }

  return {
    value: clampAxis(bestLine.offset),
    snappedTo: bestLine.offset,
    label: bestLine.label,
  };
}

export function snapOffsetToBeatGrid(
  offset: VisualizerOffset,
  enabled: boolean,
  threshold = DEFAULT_SNAP_THRESHOLD,
  clampAxis: (v: number) => number = clampVisualizerOffsetAxis
): SnapResult {
  const xSnap = snapAxisToBeatGrid(offset.x, enabled, threshold, clampAxis);
  const ySnap = snapAxisToBeatGrid(offset.y, enabled, threshold, clampAxis);
  return {
    offset: {
      x: xSnap.value,
      y: ySnap.value,
    },
    snappedX: xSnap.snappedTo,
    snappedY: ySnap.snappedTo,
    labelX: xSnap.label,
    labelY: ySnap.label,
  };
}

export function getVisualizerCenterNorm(
  config: Pick<VisualizerConfig, 'lyricPosition' | 'visualizerOffset'>
): { xNorm: number; yNorm: number; baseYNorm: number } {
  const offset = normalizeVisualizerOffset(config.visualizerOffset);
  const baseYNorm = config.lyricPosition === 'top' ? 0.54 : 0.47;
  return {
    xNorm: Math.min(0.98, Math.max(0.02, 0.5 + offset.x)),
    yNorm: Math.min(0.98, Math.max(0.02, baseYNorm + offset.y)),
    baseYNorm,
  };
}

export interface BeatGuideMetrics {
  phase: number;
  beatIndex: number;
  beatInMeasure: number; // 1..4
  isDownbeat: boolean;
  isOnBeat: boolean;
  beatPeriodMs: number;
  phaseDistanceMs: number;
  offsetDegrees: number;
}

export function computeBeatGuideMetrics(
  audioClockMs: number,
  bpm: number,
  phaseOffsetMs: number
): BeatGuideMetrics {
  const shifted = computeShiftedBeatPhase(audioClockMs, bpm, phaseOffsetMs);
  const zeroBasedBeat = ((shifted.beatIndex % 4) + 4) % 4;
  const isOnBeat = shifted.phase < 0.16 || shifted.phase > 0.92;
  const distNorm = shifted.phase <= 0.5 ? shifted.phase : shifted.phase - 1;
  const phaseDistanceMs = Math.round(distNorm * shifted.beatPeriodMs);

  return {
    phase: shifted.phase,
    beatIndex: shifted.beatIndex,
    beatInMeasure: zeroBasedBeat + 1,
    isDownbeat: zeroBasedBeat === 0 && isOnBeat,
    isOnBeat,
    beatPeriodMs: shifted.beatPeriodMs,
    phaseDistanceMs,
    offsetDegrees: shifted.offsetDegrees,
  };
}
