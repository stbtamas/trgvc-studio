import { clampBpm } from './bpmAnalyzer';

export const TAP_TEMPO_DEFAULTS = {
  resetGapMs: 2200,
  maxSamples: 8,
} as const;

export interface TapTempoState {
  timestampsMs: number[];
  bpm: number | null;
}

export function createTapTempoState(): TapTempoState {
  return { timestampsMs: [], bpm: null };
}

/**
 * Records a user tap timestamp and computes median-smoothed BPM from recent intervals.
 * Resets history automatically if more than `resetGapMs` elapsed since the previous tap.
 */
export function recordTapTempo(
  state: TapTempoState,
  nowMs: number,
  resetGapMs: number = TAP_TEMPO_DEFAULTS.resetGapMs
): TapTempoState {
  if (!Number.isFinite(nowMs)) return state;
  const prev = state.timestampsMs;
  const lastTap = prev.length > 0 ? prev[prev.length - 1] : null;
  const baseTaps =
    lastTap !== null && nowMs - lastTap > resetGapMs ? [] : prev;

  const nextTaps = [...baseTaps, nowMs].slice(-TAP_TEMPO_DEFAULTS.maxSamples);
  if (nextTaps.length < 2) {
    return { timestampsMs: nextTaps, bpm: null };
  }

  const intervals: number[] = [];
  for (let i = 1; i < nextTaps.length; i++) {
    const dt = nextTaps[i] - nextTaps[i - 1];
    if (dt > 120 && dt <= resetGapMs) {
      intervals.push(dt);
    }
  }

  if (intervals.length === 0) {
    return { timestampsMs: nextTaps, bpm: null };
  }

  const sorted = [...intervals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const medianMs =
    sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];

  const bpm = clampBpm(Math.round(60000 / medianMs));
  return { timestampsMs: nextTaps, bpm };
}
