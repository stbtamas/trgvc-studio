import { BPM_LIMITS } from './bpmAnalyzer';

export const BEAT_ALIGNMENT_LIMITS = {
  minMs: -250,
  maxMs: 250,
  stepMs: 5,
  nudgeMs: 10,
} as const;

export function clampBeatPhaseOffsetMs(ms: number): number {
  if (!Number.isFinite(ms)) return 0;
  return Math.round(
    Math.min(BEAT_ALIGNMENT_LIMITS.maxMs, Math.max(BEAT_ALIGNMENT_LIMITS.minMs, ms))
  );
}

export function formatPhaseOffsetMs(ms: number): string {
  const rounded = Math.round(clampBeatPhaseOffsetMs(ms));
  if (rounded > 0) return `+${rounded} ms`;
  if (rounded < 0) return `${rounded} ms`;
  return '0 ms';
}

/**
 * Computes the normalized beat phase [0..1), integer beat index, and phase shift in degrees
 * relative to the audio clock given a tempo (BPM) and manual phase offset (ms).
 */
export function computeShiftedBeatPhase(
  audioClockMs: number,
  bpm: number,
  phaseOffsetMs: number
): {
  phase: number;
  beatIndex: number;
  offsetDegrees: number;
  beatPeriodMs: number;
} {
  const safeBpm =
    Number.isFinite(bpm) && bpm > 0
      ? Math.min(BPM_LIMITS.max, Math.max(BPM_LIMITS.min, bpm))
      : BPM_LIMITS.defaultBpm;
  const beatPeriodMs = 60000 / safeBpm;
  const safeClock = Number.isFinite(audioClockMs) ? Math.max(0, audioClockMs) : 0;
  const safeOffset = clampBeatPhaseOffsetMs(phaseOffsetMs);

  const shiftedClockMs = safeClock + safeOffset;
  const beatIndex = Math.floor(shiftedClockMs / beatPeriodMs);
  const mod = ((shiftedClockMs % beatPeriodMs) + beatPeriodMs) % beatPeriodMs;
  const phase = mod / beatPeriodMs;
  const offsetDegrees = Math.round((safeOffset / beatPeriodMs) * 360);

  return {
    phase,
    beatIndex,
    offsetDegrees,
    beatPeriodMs,
  };
}
