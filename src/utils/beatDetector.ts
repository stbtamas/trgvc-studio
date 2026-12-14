import type { AudioMetrics } from '../types';
import { clampBeatPhaseOffsetMs, computeShiftedBeatPhase } from './beatAlignment';
import { clampBpm } from './bpmAnalyzer';

export interface BeatDetectorState {
  energyHistory: number[];
  kickHistory: number[];
  lastBeatTimeMs: number;
  lastKickTimeMs: number;
  beatIntervalsMs: number[];
  beatPulse: number;
  kickPulse: number;
  smoothedBass: number;
  smoothedMid: number;
  smoothedTreble: number;
  estimatedBpm: number;
  lastAudioClockMs: number;
  lastGridBeatIndex: number;
  anchorAudioClockMs: number;
  pendingBeatClockMs: number[];
}

export function createBeatDetectorState(): BeatDetectorState {
  return {
    energyHistory: [],
    kickHistory: [],
    lastBeatTimeMs: -10000,
    lastKickTimeMs: -10000,
    beatIntervalsMs: [],
    beatPulse: 0,
    kickPulse: 0,
    smoothedBass: 0,
    smoothedMid: 0,
    smoothedTreble: 0,
    estimatedBpm: 120,
    lastAudioClockMs: -1,
    lastGridBeatIndex: -1,
    anchorAudioClockMs: -10000,
    pendingBeatClockMs: [],
  };
}

/**
 * Computes normalized frequency band energies (0..1) from an AnalyserNode byte frequency array.
 * Assumes standard 44.1kHz-48kHz sample rate with ~1024-2048 FFT size (512-1024 bins).
 */
export function extractFrequencyBands(frequencyData: Uint8Array): {
  kick: number;
  bass: number;
  mid: number;
  treble: number;
  overall: number;
} {
  const len = frequencyData.length;
  if (len === 0) {
    return { kick: 0, bass: 0, mid: 0, treble: 0, overall: 0 };
  }

  // Approximate perceptual splits across FFT bins:
  // Kick fundamental & punch: bottom ~3.5% of bins (~35Hz-140Hz at 2048 FFT)
  // Bass: bottom ~8% of bins (20Hz-250Hz roughly for 2048 FFT)
  // Mid: 8%..40% of bins
  // Treble: 40%..85% of bins (top 15% often near Nyquist noise)
  const kickStart = len >= 32 ? 1 : 0;
  const kickEnd = Math.max(kickStart + 2, Math.floor(len * 0.035));
  const bassEnd = Math.max(2, Math.floor(len * 0.08));
  const midEnd = Math.max(bassEnd + 2, Math.floor(len * 0.4));
  const trebleEnd = Math.max(midEnd + 2, Math.floor(len * 0.85));

  let kickSum = 0;
  for (let i = kickStart; i < Math.min(len, kickEnd); i++) kickSum += frequencyData[i];

  let bassSum = 0;
  for (let i = 0; i < bassEnd; i++) bassSum += frequencyData[i];

  let midSum = 0;
  for (let i = bassEnd; i < midEnd; i++) midSum += frequencyData[i];

  let trebleSum = 0;
  for (let i = midEnd; i < trebleEnd; i++) trebleSum += frequencyData[i];

  const kickBins = Math.max(1, Math.min(len, kickEnd) - kickStart);
  const kick = kickSum / (kickBins * 255);
  const bass = bassSum / (bassEnd * 255);
  const mid = midSum / ((midEnd - bassEnd) * 255);
  const treble = trebleSum / ((trebleEnd - midEnd) * 255);
  const overall = bass * 0.5 + mid * 0.35 + treble * 0.15;

  return {
    kick: Math.min(1, Math.max(0, kick)),
    bass: Math.min(1, Math.max(0, bass)),
    mid: Math.min(1, Math.max(0, mid)),
    treble: Math.min(1, Math.max(0, treble)),
    overall: Math.min(1, Math.max(0, overall)),
  };
}

/**
 * Updates rolling energy history and detects percussive beat onsets.
 * Supports `bpmOverride` tempo locking and `beatPhaseOffsetMs` phase alignment relative to `audioClockMs`.
 * Pure & deterministic given inputs and timestamp.
 */
export function stepBeatDetector(
  state: BeatDetectorState,
  frequencyData: Uint8Array,
  nowMs: number,
  sensitivity = 1.0,
  smoothing = 0.65,
  bpmOverride: number | null = null,
  beatPhaseOffsetMs = 0,
  audioClockMs = nowMs
): AudioMetrics {
  const safeClockMs = Number.isFinite(audioClockMs) ? Math.max(0, audioClockMs) : nowMs;
  const safePhaseOffsetMs = clampBeatPhaseOffsetMs(beatPhaseOffsetMs);

  // Reset phase queues if the user scrubbed backward or jumped forward cleanly
  if (
    state.lastAudioClockMs >= 0 &&
    (safeClockMs < state.lastAudioClockMs - 120 || safeClockMs - state.lastAudioClockMs > 2000)
  ) {
    state.pendingBeatClockMs = [];
    state.lastGridBeatIndex = -1;
    state.anchorAudioClockMs = -10000;
    state.lastBeatTimeMs = -10000;
    state.lastKickTimeMs = -10000;
  }
  state.lastAudioClockMs = safeClockMs;

  const raw = extractFrequencyBands(frequencyData);
  const clampedSmooth = Math.min(0.92, Math.max(0.05, smoothing));
  const alpha = 1 - clampedSmooth;

  state.smoothedBass = state.smoothedBass * clampedSmooth + raw.bass * alpha;
  state.smoothedMid = state.smoothedMid * clampedSmooth + raw.mid * alpha;
  state.smoothedTreble = state.smoothedTreble * clampedSmooth + raw.treble * alpha;

  // Weight bass strongly for rhythmic kick/snare beat detection
  const instantEnergy = raw.bass * 0.78 + raw.mid * 0.22;

  const historySize = 42;
  const avgEnergy =
    state.energyHistory.length > 0
      ? state.energyHistory.reduce((acc, v) => acc + v, 0) / state.energyHistory.length
      : instantEnergy;

  state.energyHistory.push(instantEnergy);
  if (state.energyHistory.length > historySize) {
    state.energyHistory.shift();
  }

  // Higher sensitivity lowers the threshold multiplier required to trigger a beat
  const thresholdMultiplier = Math.max(1.08, 1.48 - (sensitivity - 1.0) * 0.28);
  const minEnergyFloor = Math.max(0.08, 0.2 - (sensitivity - 1.0) * 0.08);
  const hasSignal = raw.overall > 0.015 || instantEnergy > 0.015;

  let isBeat = false;
  let activeBeatPhase = 0;

  if (bpmOverride !== null && Number.isFinite(bpmOverride)) {
    const lockedBpm = clampBpm(bpmOverride);
    const shifted = computeShiftedBeatPhase(safeClockMs, lockedBpm, safePhaseOffsetMs);
    activeBeatPhase = shifted.phase;
    state.estimatedBpm = lockedBpm;

    if (hasSignal) {
      if (state.lastGridBeatIndex === -1) {
        state.lastGridBeatIndex = shifted.beatIndex;
        // Avoid triggering an abrupt opening flash right at t = 0.00s when the BPM grid latches
        if (
          safeClockMs >= 280 &&
          (shifted.phase < 0.15 ||
            (instantEnergy > avgEnergy * thresholdMultiplier && instantEnergy > minEnergyFloor))
        ) {
          isBeat = true;
          state.lastBeatTimeMs = safeClockMs;
        }
      } else if (shifted.beatIndex > state.lastGridBeatIndex) {
        state.lastGridBeatIndex = shifted.beatIndex;
        isBeat = true;
        state.lastBeatTimeMs = safeClockMs;
      }
    } else {
      state.lastGridBeatIndex = shifted.beatIndex;
    }
  } else {
    const minCooldownMs = 230; // Max ~260 BPM
    const anchorElapsed = safeClockMs - state.anchorAudioClockMs;
    const hasWarmHistory = state.energyHistory.length >= 6 || safeClockMs >= 350;
    const rawTransient =
      hasWarmHistory &&
      instantEnergy > avgEnergy * thresholdMultiplier &&
      instantEnergy > minEnergyFloor &&
      anchorElapsed >= minCooldownMs;

    if (rawTransient) {
      if (anchorElapsed >= 250 && anchorElapsed <= 1600) {
        state.beatIntervalsMs.push(anchorElapsed);
        if (state.beatIntervalsMs.length > 10) {
          state.beatIntervalsMs.shift();
        }
        const avgInterval =
          state.beatIntervalsMs.reduce((a, b) => a + b, 0) / state.beatIntervalsMs.length;
        const rawBpm = Math.round(60000 / avgInterval);
        if (rawBpm >= 55 && rawBpm <= 210) {
          state.estimatedBpm = rawBpm;
        }
      }
      state.anchorAudioClockMs = safeClockMs;

      if (safePhaseOffsetMs < 0) {
        // Negative alignment delays beat trigger relative to audio clock
        state.pendingBeatClockMs.push(safeClockMs + Math.abs(safePhaseOffsetMs));
      } else if (safePhaseOffsetMs === 0) {
        isBeat = true;
        state.lastBeatTimeMs = safeClockMs;
      } else {
        // Positive phase offset: only fire immediately if no predictive beat already fired for this anchor window
        if (safeClockMs - state.lastBeatTimeMs >= minCooldownMs) {
          isBeat = true;
          state.lastBeatTimeMs = safeClockMs;
        }
      }
    }

    if (safePhaseOffsetMs < 0 && state.pendingBeatClockMs.length > 0) {
      // Drain due delayed beat triggers relative to the audio clock
      while (state.pendingBeatClockMs.length > 0 && state.pendingBeatClockMs[0] <= safeClockMs) {
        const dueMs = state.pendingBeatClockMs.shift()!;
        if (safeClockMs - dueMs <= 250 && hasSignal) {
          isBeat = true;
          state.lastBeatTimeMs = safeClockMs;
        }
      }
    } else if (safePhaseOffsetMs > 0 && hasSignal && state.anchorAudioClockMs >= 0) {
      // Positive alignment anticipates beat triggers ahead of the audio clock
      const periodMs = 60000 / state.estimatedBpm;
      const nextPredictiveBeatMs = state.anchorAudioClockMs + periodMs - safePhaseOffsetMs;
      if (
        safeClockMs >= nextPredictiveBeatMs &&
        safeClockMs - state.lastBeatTimeMs >= periodMs * 0.72
      ) {
        isBeat = true;
        state.lastBeatTimeMs = safeClockMs;
        state.anchorAudioClockMs += periodMs;
      }
    }

    activeBeatPhase = computeShiftedBeatPhase(
      safeClockMs,
      state.estimatedBpm,
      safePhaseOffsetMs
    ).phase;
  }

  // Dedicated kick-drum transient detection (~35-140Hz fundamental + bass dominance)
  const kickEnergy = raw.kick * 0.72 + raw.bass * 0.28;
  const kickAvg =
    state.kickHistory.length > 0
      ? state.kickHistory.reduce((acc, v) => acc + v, 0) / state.kickHistory.length
      : kickEnergy;
  state.kickHistory.push(kickEnergy);
  if (state.kickHistory.length > historySize) {
    state.kickHistory.shift();
  }

  const kickCooldownMs = 200;
  const kickDominant = raw.kick >= raw.mid * 0.75 && raw.bass >= raw.treble * 0.85;
  const hasWarmKickHistory = state.kickHistory.length >= 6 || safeClockMs >= 350;
  const kickTransient =
    hasSignal &&
    hasWarmKickHistory &&
    kickDominant &&
    kickEnergy > Math.max(minEnergyFloor * 0.9, kickAvg * Math.max(1.06, thresholdMultiplier - 0.04)) &&
    safeClockMs - state.lastKickTimeMs >= kickCooldownMs;

  const isKick = Boolean(
    kickTransient ||
      (isBeat &&
        hasSignal &&
        (kickEnergy >= minEnergyFloor * 0.75 || bpmOverride !== null))
  );

  if (isKick) {
    state.lastKickTimeMs = safeClockMs;
    state.kickPulse = 1.0;
  } else {
    state.kickPulse = Math.max(0, state.kickPulse * 0.86);
  }

  if (isBeat) {
    state.beatPulse = 1.0;
  } else {
    state.beatPulse = Math.max(0, state.beatPulse * 0.87);
  }

  return {
    bass: Math.min(1, state.smoothedBass * (0.85 + sensitivity * 0.25)),
    mid: Math.min(1, state.smoothedMid * (0.85 + sensitivity * 0.25)),
    treble: Math.min(1, state.smoothedTreble * (0.85 + sensitivity * 0.25)),
    overall: Math.min(1, raw.overall * (0.85 + sensitivity * 0.25)),
    isBeat,
    beatPulse: state.beatPulse,
    isKick,
    kickPulse: state.kickPulse,
    estimatedBpm: state.estimatedBpm,
    beatPhase: activeBeatPhase,
  };
}
