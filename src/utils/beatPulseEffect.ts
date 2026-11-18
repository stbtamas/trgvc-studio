import type { AudioMetrics } from '../types';

export const PULSE_INTENSITY_LIMITS = {
  min: 0,
  max: 2.0,
  step: 0.05,
  default: 1.0,
} as const;

export function clampPulseIntensity(value: number): number {
  if (!Number.isFinite(value)) return PULSE_INTENSITY_LIMITS.default;
  return Math.min(
    PULSE_INTENSITY_LIMITS.max,
    Math.max(PULSE_INTENSITY_LIMITS.min, Number(value.toFixed(2)))
  );
}

export interface BeatPulseVisuals {
  active: boolean;
  intensity: number; // 0..1 overall pulse strength
  isOnset: boolean; // true on exact detected beat frame
  ringProgress: number; // 0..1 expansion progress from beat onset
  ringRadiusFactor: number; // fraction of minDim for expanding shockwave ring
  ringAlpha: number; // 0..1 stroke alpha for shockwave ring
  flashAlpha: number; // 0..1 crisp radial flash alpha at onset
  borderAlpha: number; // 0..1 perimeter frame pulse alpha
  borderWidthScale: number; // multiplier for perimeter stroke width
}

/**
 * Computes deterministic, frame-accurate canvas pulse geometry and opacity
 * directly from the AudioMetrics object emitted by stepBeatDetector,
 * scaled by the user-configured pulseIntensity multiplier (0..2).
 */
export function computeBeatPulseVisuals(
  metrics: AudioMetrics,
  pulseIntensity: number = PULSE_INTENSITY_LIMITS.default
): BeatPulseVisuals {
  const scaleFactor = clampPulseIntensity(pulseIntensity);
  const rawPulse = Number.isFinite(metrics.beatPulse) ? metrics.beatPulse : 0;
  const pulse = Math.min(1, Math.max(0, rawPulse));
  const isOnset = Boolean(metrics.isBeat);

  // Trigger full onset intensity even if beatPulse hasn't been pre-latched
  const effectivePulse = isOnset ? Math.max(pulse, 1) : pulse;

  if (effectivePulse <= 0.015 || scaleFactor <= 0.001) {
    return {
      active: false,
      intensity: 0,
      isOnset: false,
      ringProgress: 1,
      ringRadiusFactor: 0.72,
      ringAlpha: 0,
      flashAlpha: 0,
      borderAlpha: 0,
      borderWidthScale: 1,
    };
  }

  const ringProgress = Math.min(1, Math.max(0, 1 - effectivePulse));
  // Ease-out radial expansion from inner focal zone toward canvas perimeter
  const easedExpansion = 1 - Math.pow(1 - ringProgress, 2.1);
  const ringRadiusFactor = 0.16 + easedExpansion * 0.56;

  // Sharp percussive flash on exact beat onset that settles rapidly, scaled by pulseIntensity
  const flashAlpha = (isOnset ? 0.24 : 0.18) * Math.pow(effectivePulse, 2.2) * scaleFactor;
  const ringAlpha = (isOnset ? 0.72 : 0.54) * Math.pow(effectivePulse, 1.35) * scaleFactor;
  const borderAlpha = (isOnset ? 0.52 : 0.38) * Math.pow(effectivePulse, 1.5) * scaleFactor;
  const borderWidthScale = 1 + effectivePulse * 1.8 * scaleFactor;

  return {
    active: true,
    intensity: effectivePulse,
    isOnset,
    ringProgress,
    ringRadiusFactor,
    ringAlpha: Math.min(1, ringAlpha),
    flashAlpha: Math.min(0.85, flashAlpha),
    borderAlpha: Math.min(0.95, borderAlpha),
    borderWidthScale,
  };
}

export interface BeatFrameHighlight {
  active: boolean;
  isBeatAttr: 'true' | 'false';
  beatPulseAttr: string;
  beatPhaseAttr: string;
  pulseIntensityAttr: string;
  borderColor: string;
  boxShadow: string;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return [0, 216, 255];
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0, 216, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Computes DOM canvas border/glow styling and dataset telemetry directly from AudioMetrics
 * so StagePreview pulses on exact BPM beat onsets without 60Hz React state updates.
 */
export function computeBeatFrameHighlight(
  metrics: AudioMetrics,
  primaryHex: string,
  pulseIntensity: number = PULSE_INTENSITY_LIMITS.default
): BeatFrameHighlight {
  const scaleFactor = clampPulseIntensity(pulseIntensity);
  const visuals = computeBeatPulseVisuals(metrics, scaleFactor);
  const beatPhase = Number.isFinite(metrics.beatPhase)
    ? Math.min(1, Math.max(0, metrics.beatPhase ?? 0))
    : 0;

  if (!visuals.active) {
    return {
      active: false,
      isBeatAttr: 'false',
      beatPulseAttr: '0.000',
      beatPhaseAttr: beatPhase.toFixed(3),
      pulseIntensityAttr: scaleFactor.toFixed(2),
      borderColor: '',
      boxShadow: '',
    };
  }

  const [r, g, b] = parseHexRgb(primaryHex);
  const borderAlpha = Math.min(0.95, 0.14 + visuals.borderAlpha * 1.15);
  const haloAlpha = Math.min(0.75, visuals.intensity * 0.4 * scaleFactor);
  const spreadPx = Math.round(16 + visuals.intensity * 28 * scaleFactor);

  return {
    active: true,
    isBeatAttr: visuals.isOnset ? 'true' : 'false',
    beatPulseAttr: visuals.intensity.toFixed(3),
    beatPhaseAttr: beatPhase.toFixed(3),
    pulseIntensityAttr: scaleFactor.toFixed(2),
    borderColor: `rgba(${r}, ${g}, ${b}, ${borderAlpha.toFixed(3)})`,
    boxShadow: `0 0 ${spreadPx}px -4px rgba(${r}, ${g}, ${b}, ${haloAlpha.toFixed(3)}), 0 25px 50px -12px rgba(0, 0, 0, 0.65)`,
  };
}

export const STROBE_EFFECT_LIMITS = {
  min: 0.1,
  max: 1.0,
  step: 0.05,
  default: 1.0,
} as const;

export function clampStrobeIntensity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return STROBE_EFFECT_LIMITS.default;
  }
  return Math.min(
    STROBE_EFFECT_LIMITS.max,
    Math.max(STROBE_EFFECT_LIMITS.min, Number(value.toFixed(2)))
  );
}

export interface StrobeFlashVisuals {
  active: boolean;
  alpha: number; // 0..1 strobe overlay opacity (reaches 1.0 on beat onset at 100% intensity)
}

/**
 * Computes frame-accurate full-screen strobe opacity from AudioMetrics beat pulses.
 * When enabled at 100% intensity, flashes at full opacity (alpha = 1) on beat onset
 * and snaps back sharply during decay.
 */
export function computeStrobeFlashVisuals(
  metrics: AudioMetrics,
  enabled: boolean,
  strobeIntensity: number = STROBE_EFFECT_LIMITS.default
): StrobeFlashVisuals {
  if (!enabled) {
    return { active: false, alpha: 0 };
  }

  const intensity = clampStrobeIntensity(strobeIntensity);
  const rawPulse = Number.isFinite(metrics.beatPulse) ? metrics.beatPulse : 0;
  const pulse = Math.min(1, Math.max(0, rawPulse));
  const effectivePulse = metrics.isBeat ? Math.max(pulse, 1) : pulse;

  if (effectivePulse <= 0.02 || intensity <= 0.001) {
    return { active: false, alpha: 0 };
  }

  const alpha = Math.min(1, Math.pow(effectivePulse, 2.2) * intensity);
  if (alpha <= 0.005) {
    return { active: false, alpha: 0 };
  }

  return {
    active: true,
    alpha: Number(alpha.toFixed(4)),
  };
}


