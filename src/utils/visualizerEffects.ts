import type { AudioMetrics } from '../types';

export const OUTER_GLOW_LIMITS = {
  min: 0,
  max: 2.0,
  step: 0.05,
  default: 1.0,
} as const;

export const MOTION_BLUR_LIMITS = {
  min: 0,
  max: 0.85,
  step: 0.05,
  default: 0.25,
  defaultEnabled: true,
  maxTrailFrames: 6,
} as const;

export const CHROMATIC_ABERRATION_LIMITS = {
  defaultEnabled: false,
  baseOffsetPx720: 2.6,
  beatBoostPx720: 1.9,
  verticalRatio: 0.22,
  baseAlpha: 0.36,
  beatAlphaBoost: 0.16,
  redTint: '#ff2e55',
  cyanTint: '#00e5ff',
} as const;

export const GLOW_BLOOM_LIMITS = {
  min: 0,
  max: 1.5,
  step: 0.05,
  default: 0.6,
  defaultEnabled: true,
  downsampleFactor: 4,
} as const;

export interface DynamicOuterGlowParams {
  enabled: boolean;
  /** Combined beat-reactive + breathing normalized intensity (0..3.0) */
  effectiveIntensity: number;
  /** Beat contribution factor in 0..1 */
  beatStrength: number;
  /** Organic breathing wave multiplier (~0.88..1.12) */
  breathFactor: number;
  /** Canvas shadowBlur radius in px for luminous stroke glow */
  shadowBlurPx: number;
  /** Soft outer bloom filter blur in px */
  bloomBlurPx: number;
  /** Additive bloom pass alpha (0..0.75) */
  bloomAlpha: number;
  /** Ambient breathing corona radius in px */
  haloRadiusPx: number;
  /** Ambient breathing corona alpha (0..0.48) */
  haloAlpha: number;
}

export interface MotionBlurPlan {
  enabled: boolean;
  /** Normalized persistence amount (0..0.85) */
  amount: number;
  /** Number of previous frames drawn as semi-transparent trails (0..6) */
  frameCount: number;
  /** Semi-transparent globalAlpha values from oldest -> newest previous frame */
  frameAlphas: number[];
  /** How much of previous visualizer trail remains per frame (0..0.88) */
  retention: number;
  /** Alpha used with destination-out to decay previous trail cleanly (0.12..1) */
  decayAlpha: number;
  /** Opacity when compositing the accumulated trail behind the crisp live layer */
  trailCompositeAlpha: number;
  /** Subtle directional/scale micro-echo alpha for optical motion softness */
  echoAlpha: number;
}

export interface ChromaticAberrationPlan {
  enabled: boolean;
  /** Horizontal RGB channel split offset in canvas pixels */
  offsetXPx: number;
  /** Subtle vertical anamorphic offset in canvas pixels */
  offsetYPx: number;
  /** Screen-blended fringe opacity (0..0.55) */
  fringeAlpha: number;
  /** Crimson-red optical channel tint */
  redTint: string;
  /** Electric cyan-blue optical channel tint */
  cyanTint: string;
}

export interface GlowBloomPlan {
  enabled: boolean;
  /** Clamped intensity (0..1.5) */
  intensity: number;
  /** Downsampled bright-pass buffer dimensions */
  bufferWidth: number;
  bufferHeight: number;
  /** Hardware bright-pass highlight extraction filter string */
  brightPassFilter: string;
  /** Tight high-intensity specular core blur radius in px */
  coreBlurPx: number;
  /** Wide ethereal atmospheric bloom blur radius in px */
  wideBlurPx: number;
  /** Additive ('lighter') alpha for the tight highlight core pass */
  coreAlpha: number;
  /** Additive ('lighter') alpha for the wide atmospheric bloom pass */
  wideAlpha: number;
}

export function clampOuterGlowIntensity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return OUTER_GLOW_LIMITS.default;
  }
  const clamped = Math.min(OUTER_GLOW_LIMITS.max, Math.max(OUTER_GLOW_LIMITS.min, value));
  return Number(clamped.toFixed(2));
}

export function clampMotionBlur(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return MOTION_BLUR_LIMITS.default;
  }
  const clamped = Math.min(MOTION_BLUR_LIMITS.max, Math.max(MOTION_BLUR_LIMITS.min, value));
  return Number(clamped.toFixed(2));
}

export function clampGlowBloomIntensity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return GLOW_BLOOM_LIMITS.default;
  }
  const clamped = Math.min(GLOW_BLOOM_LIMITS.max, Math.max(GLOW_BLOOM_LIMITS.min, value));
  return Number(clamped.toFixed(2));
}

export function formatOuterGlowPct(value: number): string {
  const clamped = clampOuterGlowIntensity(value);
  if (clamped <= 0.001) return 'Off';
  return `${Math.round(clamped * 100)}%`;
}

export function formatMotionBlurPct(value: number, enabled = true): string {
  if (!enabled) return 'Off';
  const clamped = clampMotionBlur(value);
  if (clamped <= 0.001) return 'Off';
  return `${Math.round(clamped * 100)}%`;
}

export function formatGlowBloomPct(value: number, enabled = true): string {
  if (!enabled) return 'Off';
  const clamped = clampGlowBloomIntensity(value);
  if (clamped <= 0.001) return 'Off';
  return `${Math.round(clamped * 100)}%`;
}

export function formatChromaticAberrationStatus(enabled: boolean): string {
  return enabled ? 'Film On' : 'Off';
}

/**
 * Computes beat-reactive outer glow parameters so visualizers radiate a smooth
 * 'breathing' light aura that expands and brightens with beat detection strength.
 */
export function computeDynamicOuterGlow(
  outerGlowIntensity: number,
  metrics: AudioMetrics,
  minDim: number,
  currentTimeSec = 0
): DynamicOuterGlowParams {
  const baseIntensity = clampOuterGlowIntensity(outerGlowIntensity);
  const safeDim = Math.max(64, Number.isFinite(minDim) ? minDim : 720);
  const scale = safeDim / 720;

  if (baseIntensity <= 0.001) {
    return {
      enabled: false,
      effectiveIntensity: 0,
      beatStrength: 0,
      breathFactor: 1,
      shadowBlurPx: 0,
      bloomBlurPx: 0,
      bloomAlpha: 0,
      haloRadiusPx: 0,
      haloAlpha: 0,
    };
  }

  const safePulse = Math.min(1, Math.max(0, Number.isFinite(metrics.beatPulse) ? metrics.beatPulse : 0));
  const safeBass = Math.min(1, Math.max(0, Number.isFinite(metrics.bass) ? metrics.bass : 0));
  const safeOverall = Math.min(1, Math.max(0, Number.isFinite(metrics.overall) ? metrics.overall : 0));
  const onsetBoost = metrics.isBeat ? 0.24 : 0;

  // Weighted beat detection strength in [0..1]
  const beatStrength = Math.min(
    1,
    safePulse * 0.62 + safeBass * 0.24 + safeOverall * 0.14 + onsetBoost
  );

  // Subtle organic breathing oscillation so the glow feels alive even between beats
  const safeTime = Number.isFinite(currentTimeSec) ? currentTimeSec : 0;
  const breathFactor = 0.9 + 0.1 * Math.sin(safeTime * 2.1);

  // Dynamic intensity scales smoothly from gentle idle glow up to strong beat bloom
  const effectiveIntensity = Number(
    (baseIntensity * (0.46 + beatStrength * 0.92) * breathFactor).toFixed(4)
  );

  const shadowBlurPx = Number(
    Math.min(54 * scale, (7 + effectiveIntensity * 17.5) * scale).toFixed(2)
  );
  const bloomBlurPx = Number(
    Math.min(36 * scale, (4.5 + effectiveIntensity * 11.5) * scale).toFixed(2)
  );
  const bloomAlpha = Number(
    Math.min(0.72, 0.12 + effectiveIntensity * 0.25).toFixed(4)
  );
  const haloRadiusPx = Number(
    (safeDim * (0.38 + beatStrength * 0.14 + Math.min(1.5, baseIntensity) * 0.05) * (0.96 + 0.04 * breathFactor)).toFixed(2)
  );
  const haloAlpha = Number(
    Math.min(0.46, (0.07 + beatStrength * 0.19) * Math.min(1.65, baseIntensity) * breathFactor).toFixed(4)
  );

  return {
    enabled: true,
    effectiveIntensity,
    beatStrength: Number(beatStrength.toFixed(4)),
    breathFactor: Number(breathFactor.toFixed(4)),
    shadowBlurPx,
    bloomBlurPx,
    bloomAlpha,
    haloRadiusPx,
    haloAlpha,
  };
}

/**
 * Computes clean temporal persistence & semi-transparent previous-frame alpha curve
 * for the isolated visualizer trailing-frame motion blur layer.
 */
export function computeMotionBlurPlan(
  motionBlur: number,
  metrics: AudioMetrics,
  motionBlurEnabled = true
): MotionBlurPlan {
  const amount = clampMotionBlur(motionBlur);
  if (!motionBlurEnabled || amount <= 0.001) {
    return {
      enabled: false,
      amount: 0,
      frameCount: 0,
      frameAlphas: [],
      retention: 0,
      decayAlpha: 1,
      trailCompositeAlpha: 0,
      echoAlpha: 0,
    };
  }

  const safePulse = Math.min(1, Math.max(0, Number.isFinite(metrics.beatPulse) ? metrics.beatPulse : 0));
  const normalized = amount / MOTION_BLUR_LIMITS.max; // 0..1
  // 2 trailing frames at subtle levels up to 6 semi-transparent previous frames at dreamy levels
  const frameCount = Math.max(
    2,
    Math.min(MOTION_BLUR_LIMITS.maxTrailFrames, Math.round(2 + normalized * 4))
  );

  // Peak opacity of the most recent previous frame (semi-transparent, never overpowering live layer)
  const peakPrevAlpha = Math.min(0.68, 0.14 + normalized * 0.48 + safePulse * 0.06);
  const decayFactor = 0.42 + normalized * 0.36; // 0.42..0.78 per older frame

  // Build alphas ordered oldest -> newest so older ghost frames sit cleanly behind newer ones
  const frameAlphas: number[] = [];
  for (let age = frameCount; age >= 1; age--) {
    const alpha = peakPrevAlpha * Math.pow(decayFactor, age - 1);
    frameAlphas.push(Number(Math.max(0.03, Math.min(0.7, alpha)).toFixed(4)));
  }

  // Smooth perceptual curve for retention/echo compatibility
  const retention = Math.min(0.88, amount * (0.86 + safePulse * 0.12));
  const decayAlpha = Number(Math.max(0.12, 1 - retention).toFixed(4));
  const trailCompositeAlpha = Number(Math.min(0.92, 0.36 + amount * 0.65).toFixed(4));
  const echoAlpha = Number(Math.min(0.32, amount * (0.22 + safePulse * 0.14)).toFixed(4));

  return {
    enabled: true,
    amount,
    frameCount,
    frameAlphas,
    retention: Number(retention.toFixed(4)),
    decayAlpha,
    trailCompositeAlpha,
    echoAlpha,
  };
}

/**
 * Computes subtle cinema-lens RGB color-fringe offsets and opacity for visualizer frames.
 * Scales proportionally with canvas resolution and responds gently to beat energy.
 */
export function computeChromaticAberrationPlan(
  enabled: boolean,
  metrics: AudioMetrics,
  minDim: number
): ChromaticAberrationPlan {
  if (!enabled) {
    return {
      enabled: false,
      offsetXPx: 0,
      offsetYPx: 0,
      fringeAlpha: 0,
      redTint: CHROMATIC_ABERRATION_LIMITS.redTint,
      cyanTint: CHROMATIC_ABERRATION_LIMITS.cyanTint,
    };
  }

  const safeDim = Math.max(64, Number.isFinite(minDim) ? minDim : 720);
  const scale = safeDim / 720;
  const safePulse = Math.min(1, Math.max(0, Number.isFinite(metrics.beatPulse) ? metrics.beatPulse : 0));
  const safeBass = Math.min(1, Math.max(0, Number.isFinite(metrics.bass) ? metrics.bass : 0));
  const beatFactor = Math.min(1, safePulse * 0.65 + safeBass * 0.25 + (metrics.isBeat ? 0.15 : 0));

  const offsetXPx = Number(
    (
      (CHROMATIC_ABERRATION_LIMITS.baseOffsetPx720 +
        beatFactor * CHROMATIC_ABERRATION_LIMITS.beatBoostPx720) *
      scale
    ).toFixed(2)
  );
  const offsetYPx = Number((offsetXPx * CHROMATIC_ABERRATION_LIMITS.verticalRatio).toFixed(2));
  const fringeAlpha = Number(
    Math.min(
      0.56,
      CHROMATIC_ABERRATION_LIMITS.baseAlpha +
        beatFactor * CHROMATIC_ABERRATION_LIMITS.beatAlphaBoost
    ).toFixed(4)
  );

  return {
    enabled: true,
    offsetXPx,
    offsetYPx,
    fringeAlpha,
    redTint: CHROMATIC_ABERRATION_LIMITS.redTint,
    cyanTint: CHROMATIC_ABERRATION_LIMITS.cyanTint,
  };
}

/**
 * Computes a dual-pass bright-highlight additive Glow Bloom post-processing plan.
 * Isolates only the brightest frame highlights onto a downsampled buffer (crushing darks
 * to pure black so additive blending never washes out shadows) and layers tight + wide
 * soft Gaussian blur passes for an ethereal, polished cinema finish.
 */
export function computeGlowBloomPlan(
  glowBloomIntensity: number,
  metrics: AudioMetrics,
  width: number,
  height: number,
  glowBloomEnabled = true
): GlowBloomPlan {
  const intensity = clampGlowBloomIntensity(glowBloomIntensity);
  const safeW = Math.max(64, Math.round(Number.isFinite(width) ? width : 1280));
  const safeH = Math.max(64, Math.round(Number.isFinite(height) ? height : 720));
  const bufferWidth = Math.max(32, Math.round(safeW / GLOW_BLOOM_LIMITS.downsampleFactor));
  const bufferHeight = Math.max(32, Math.round(safeH / GLOW_BLOOM_LIMITS.downsampleFactor));

  if (!glowBloomEnabled || intensity <= 0.001) {
    return {
      enabled: false,
      intensity: 0,
      bufferWidth,
      bufferHeight,
      brightPassFilter: 'none',
      coreBlurPx: 0,
      wideBlurPx: 0,
      coreAlpha: 0,
      wideAlpha: 0,
    };
  }

  const minDim = Math.min(safeW, safeH);
  const scale = minDim / 720;
  const safePulse = Math.min(1, Math.max(0, Number.isFinite(metrics.beatPulse) ? metrics.beatPulse : 0));
  const safeOverall = Math.min(1, Math.max(0, Number.isFinite(metrics.overall) ? metrics.overall : 0));
  const energyBoost = Math.min(1, safePulse * 0.65 + safeOverall * 0.25 + (metrics.isBeat ? 0.15 : 0));

  // Brightness + high contrast crushes pixels below ~50% luminance to pure #000 while keeping bright peaks rich
  const thresholdBrightness = Number((0.6 + Math.min(0.08, energyBoost * 0.06)).toFixed(3));
  const thresholdContrast = Number((2.75 - Math.min(0.2, intensity * 0.1)).toFixed(2));
  const brightPassFilter = `brightness(${thresholdBrightness}) contrast(${thresholdContrast}) saturate(1.28)`;

  const coreBlurPx = Number(
    Math.min(28 * scale, (6.5 + intensity * 6.5 + energyBoost * 3.5) * scale).toFixed(2)
  );
  const wideBlurPx = Number(
    Math.min(68 * scale, (19 + intensity * 18 + energyBoost * 9) * scale).toFixed(2)
  );

  const coreAlpha = Number(
    Math.min(0.72, (0.22 + intensity * 0.32) * (0.9 + energyBoost * 0.22)).toFixed(4)
  );
  const wideAlpha = Number(
    Math.min(0.58, (0.15 + intensity * 0.24) * (0.88 + energyBoost * 0.26)).toFixed(4)
  );

  return {
    enabled: true,
    intensity,
    bufferWidth,
    bufferHeight,
    brightPassFilter,
    coreBlurPx,
    wideBlurPx,
    coreAlpha,
    wideAlpha,
  };
}
