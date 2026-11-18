import type { AudioMetrics, BackgroundFitMode, BackgroundImageSettings } from '../types';

export const BACKGROUND_IMAGE_LIMITS = {
  minOpacity: 0.1,
  maxOpacity: 1.0,
  minBlurPx: 0,
  maxBlurPx: 24,
  maxFileBytes: 25 * 1024 * 1024,
};

export const BACKGROUND_BEAT_FADE_LIMITS = {
  maxFadeFractionAtUnitPulse: 0.24,
  maxAbsoluteFadeFraction: 0.38,
  minVisibleOpacityFloor: 0.04,
} as const;

export const DEFAULT_BACKGROUND_IMAGE_SETTINGS: BackgroundImageSettings = {
  opacity: 0.55,
  blurPx: 0,
  fit: 'cover',
};

/**
 * Computes subtle beat-reactive background image opacity for a dynamic
 * depth-of-field feeling: during intense beat moments (`beatPulse` / `bass`),
 * background image alpha subtly decreases so foreground visualizer elements
 * and beat blooms pop forward, then smoothly recovers as the beat decays.
 */
export function computeBeatBackgroundAlpha(
  baseOpacity: number,
  metrics: Pick<AudioMetrics, 'beatPulse' | 'isBeat' | 'bass' | 'overall'>,
  pulseIntensity = 1.0
): number {
  const clampedBase = Number.isFinite(baseOpacity)
    ? Math.min(BACKGROUND_IMAGE_LIMITS.maxOpacity, Math.max(0, baseOpacity))
    : DEFAULT_BACKGROUND_IMAGE_SETTINGS.opacity;

  if (clampedBase <= 0) return 0;

  const safePulseIntensity = Number.isFinite(pulseIntensity)
    ? Math.min(2.0, Math.max(0, pulseIntensity))
    : 1.0;

  if (safePulseIntensity <= 0.001) {
    return clampedBase;
  }

  const rawPulse = Number.isFinite(metrics.beatPulse)
    ? Math.min(1, Math.max(0, metrics.beatPulse))
    : 0;
  const beatImpulse = metrics.isBeat ? Math.max(rawPulse, 1) : rawPulse;

  if (beatImpulse <= 0.02) {
    return clampedBase;
  }

  const bass = Number.isFinite(metrics.bass) ? Math.min(1, Math.max(0, metrics.bass)) : 0;
  const overall = Number.isFinite(metrics.overall)
    ? Math.min(1, Math.max(0, metrics.overall))
    : 0;
  const intensityDrive = Math.min(1, Math.max(0, bass * 0.7 + overall * 0.3));

  const beatCurve = Math.pow(beatImpulse, 1.35);
  const energyWeight = 0.62 + 0.38 * intensityDrive;
  const rawFadeFraction =
    BACKGROUND_BEAT_FADE_LIMITS.maxFadeFractionAtUnitPulse *
    beatCurve *
    energyWeight *
    Math.min(1.6, safePulseIntensity);

  const clampedFadeFraction = Math.min(
    BACKGROUND_BEAT_FADE_LIMITS.maxAbsoluteFadeFraction,
    Math.max(0, rawFadeFraction)
  );

  const faded = clampedBase * (1 - clampedFadeFraction);
  const floor = Math.min(clampedBase, BACKGROUND_BEAT_FADE_LIMITS.minVisibleOpacityFloor);
  return Number(Math.max(floor, faded).toFixed(4));
}

const SUPPORTED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'];

export function validateBackgroundImageFile(file: {
  type?: string;
  name?: string;
  size?: number;
}): { valid: true } | { valid: false; reason: string } {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  const hasSupportedExt = SUPPORTED_EXTENSIONS.some((ext) => name.endsWith(ext));

  if (!mime.startsWith('image/') && !hasSupportedExt) {
    return {
      valid: false,
      reason: 'Please select a valid image file (PNG, JPG, WebP, GIF, or AVIF).',
    };
  }

  if (typeof file.size === 'number' && file.size > BACKGROUND_IMAGE_LIMITS.maxFileBytes) {
    return {
      valid: false,
      reason: 'Image file exceeds the 25 MB limit.',
    };
  }

  return { valid: true };
}

export function normalizeBackgroundImageSettings(
  current: BackgroundImageSettings = DEFAULT_BACKGROUND_IMAGE_SETTINGS,
  patch?: Partial<BackgroundImageSettings>
): BackgroundImageSettings {
  const merged = { ...current, ...patch };
  const opacity = Number.isFinite(merged.opacity)
    ? Math.min(
        BACKGROUND_IMAGE_LIMITS.maxOpacity,
        Math.max(BACKGROUND_IMAGE_LIMITS.minOpacity, Math.round(merged.opacity * 100) / 100)
      )
    : DEFAULT_BACKGROUND_IMAGE_SETTINGS.opacity;
  const blurPx = Number.isFinite(merged.blurPx)
    ? Math.min(
        BACKGROUND_IMAGE_LIMITS.maxBlurPx,
        Math.max(BACKGROUND_IMAGE_LIMITS.minBlurPx, Math.round(merged.blurPx))
      )
    : DEFAULT_BACKGROUND_IMAGE_SETTINGS.blurPx;
  const fit: BackgroundFitMode =
    merged.fit === 'contain' || merged.fit === 'cover'
      ? merged.fit
      : DEFAULT_BACKGROUND_IMAGE_SETTINGS.fit;

  return { opacity, blurPx, fit };
}

export interface DrawRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

/**
 * Computes source crop and destination draw coordinates so an uploaded background
 * image renders cleanly inside any canvas aspect ratio without stretching.
 */
export function computeBackgroundDrawRect(
  imgWidth: number,
  imgHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  fit: BackgroundFitMode
): DrawRect {
  if (imgWidth <= 0 || imgHeight <= 0 || canvasWidth <= 0 || canvasHeight <= 0) {
    return { sx: 0, sy: 0, sw: 0, sh: 0, dx: 0, dy: 0, dw: 0, dh: 0 };
  }

  const imgAspect = imgWidth / imgHeight;
  const canvasAspect = canvasWidth / canvasHeight;

  if (fit === 'contain') {
    let dw = canvasWidth;
    let dh = canvasHeight;
    if (imgAspect > canvasAspect) {
      dh = canvasWidth / imgAspect;
    } else {
      dw = canvasHeight * imgAspect;
    }
    return {
      sx: 0,
      sy: 0,
      sw: imgWidth,
      sh: imgHeight,
      dx: (canvasWidth - dw) / 2,
      dy: (canvasHeight - dh) / 2,
      dw,
      dh,
    };
  }

  // Cover mode: center-crop source image to match destination canvas aspect ratio
  if (imgAspect > canvasAspect) {
    const sw = imgHeight * canvasAspect;
    return {
      sx: (imgWidth - sw) / 2,
      sy: 0,
      sw,
      sh: imgHeight,
      dx: 0,
      dy: 0,
      dw: canvasWidth,
      dh: canvasHeight,
    };
  }

  const sh = imgWidth / canvasAspect;
  return {
    sx: 0,
    sy: (imgHeight - sh) / 2,
    sw: imgWidth,
    sh,
    dx: 0,
    dy: 0,
    dw: canvasWidth,
    dh: canvasHeight,
  };
}
