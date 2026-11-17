import type { AudioEffectsConfig } from '../types';

export const SPECTRUM_MIN_HZ = 20;
export const SPECTRUM_MAX_HZ = 20000;

export interface SpectrumFloorBar {
  index: number;
  hz: number;
  normalizedPos: number; // 0..1 along log frequency axis
  filterGain: number; // 0..1 combined HPF * LPF Butterworth magnitude
  inPassband: boolean;
  amplitude: number; // 0..1 final reactive bar height
}

export interface SpectrumFloorLayout {
  bars: SpectrumFloorBar[];
  highPassNorm: number; // 0..1 horizontal marker position
  lowPassNorm: number; // 0..1 horizontal marker position
}

/**
 * Maps a frequency in Hz [20..20000] to a normalized logarithmic horizontal coordinate [0..1].
 */
export function hzToLogPosition(
  hz: number,
  minHz = SPECTRUM_MIN_HZ,
  maxHz = SPECTRUM_MAX_HZ
): number {
  const safeMin = Math.max(1, minHz);
  const safeMax = Math.max(safeMin + 1, maxHz);
  const clamped = Math.max(safeMin, Math.min(safeMax, hz));
  return Math.log(clamped / safeMin) / Math.log(safeMax / safeMin);
}

/**
 * Maps a normalized [0..1] coordinate back to Hz along the logarithmic spectrum axis.
 */
export function logPositionToHz(
  norm: number,
  minHz = SPECTRUM_MIN_HZ,
  maxHz = SPECTRUM_MAX_HZ
): number {
  const clamped = Math.max(0, Math.min(1, norm));
  return minHz * Math.pow(maxHz / minHz, clamped);
}

/**
 * Computes a 2nd-order (12 dB/oct) bandpass magnitude response for a given frequency
 * using the High-Pass and Low-Pass cutoff nodes from AudioEffectsConfig.
 */
export function getFilterBandResponse(
  freqHz: number,
  effects: AudioEffectsConfig
): { gain: number; inPassband: boolean } {
  const safeFreq = Math.max(1, freqHz);
  const hp = Math.max(SPECTRUM_MIN_HZ, effects.highPassHz);
  const lp = Math.min(SPECTRUM_MAX_HZ, Math.max(hp + 1, effects.lowPassHz));

  // 2nd-order Butterworth magnitude responses
  const hpRatio = hp / safeFreq;
  const hpGain = hp <= SPECTRUM_MIN_HZ + 1 ? 1 : 1 / Math.sqrt(1 + Math.pow(hpRatio, 4));

  const lpRatio = safeFreq / lp;
  const lpGain = lp >= SPECTRUM_MAX_HZ - 1 ? 1 : 1 / Math.sqrt(1 + Math.pow(lpRatio, 4));

  const gain = Math.max(0, Math.min(1, hpGain * lpGain));
  const inPassband = safeFreq >= hp && safeFreq <= lp;
  return { gain, inPassband };
}

export interface ComputeSpectrumFloorParams {
  barCount: number;
  frequencyData: Uint8Array;
  sampleRate: number;
  audioEffects: AudioEffectsConfig;
  beatPulse: number;
  idleWave: number;
  phase: number;
}

/**
 * Computes bar heights and HPF/LPF marker coordinates for the bottom frequency spectrum template.
 */
export function computeSpectrumFloor(params: ComputeSpectrumFloorParams): SpectrumFloorLayout {
  const { barCount, frequencyData, sampleRate, audioEffects, beatPulse, idleWave, phase } =
    params;

  const safeCount = Math.max(8, barCount);
  const nyquist = Math.max(SPECTRUM_MAX_HZ, sampleRate / 2);
  const binCount = frequencyData.length;

  const highPassNorm = hzToLogPosition(audioEffects.highPassHz);
  const lowPassNorm = hzToLogPosition(audioEffects.lowPassHz);

  // Subtle gain visual multiplier normalized around 1.0x (0.2..3.0x -> 0.55..1.35x)
  const gainScale = 0.45 + Math.min(3, Math.max(0.2, audioEffects.gain)) * 0.55;

  const bars: SpectrumFloorBar[] = [];

  for (let i = 0; i < safeCount; i++) {
    const normalizedPos = i / Math.max(1, safeCount - 1);
    const hz = logPositionToHz(normalizedPos);
    const { gain: filterGain, inPassband } = getFilterBandResponse(hz, audioEffects);

    // Sample FFT energy (interpolating fractional bin indices for smooth low-end bars)
    let rawEnergy = 0;
    if (binCount > 0 && idleWave === 0) {
      const exactBin = Math.min(binCount - 1, Math.max(0, (hz / nyquist) * binCount));
      const lowBin = Math.floor(exactBin);
      const highBin = Math.min(binCount - 1, lowBin + 1);
      const frac = exactBin - lowBin;
      const val = frequencyData[lowBin] * (1 - frac) + frequencyData[highBin] * frac;
      rawEnergy = val / 255;
    }

    // Gentle idle contour when paused so HPF/LPF filter sculpting stays immediately readable
    const idleContour =
      idleWave > 0
        ? idleWave *
          (0.65 +
            0.35 * Math.sin(normalizedPos * Math.PI * 3.5 + phase) +
            0.2 * Math.cos(normalizedPos * Math.PI * 7 - phase * 0.7))
        : 0;

    const baseSignal = Math.max(rawEnergy * (1 + beatPulse * 0.16), idleContour);
    const amplitude = Math.max(0.025, Math.min(1, baseSignal * filterGain * gainScale));

    bars.push({
      index: i,
      hz,
      normalizedPos,
      filterGain,
      inPassband,
      amplitude,
    });
  }

  return {
    bars,
    highPassNorm,
    lowPassNorm,
  };
}
