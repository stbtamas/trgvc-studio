import type {
  PalettePreset,
  ProgressBarPositionId,
  ProgressBarStyleId,
  VisualizerConfig,
  VisualizerProgressBarConfig,
  VisualizerTemplateCategoryId,
} from '../types';

export interface TemplateCategoryMeta {
  id: VisualizerTemplateCategoryId;
  label: string;
}

export const VISUALIZER_TEMPLATE_CATEGORIES: readonly TemplateCategoryMeta[] = [
  { id: 'all', label: 'All' },
  { id: 'circular', label: 'Circular' },
  { id: 'spectrum', label: 'Spectrum' },
  { id: 'waves', label: 'Waves' },
  { id: 'abstract', label: '3D' },
] as const;

export const OPENING_FLASH_GUARD_DURATION_SEC = 0.75;

export const INTRO_FADE_LIMITS = {
  min: 0,
  max: 4,
  step: 0.1,
  default: 0,
} as const;

export const OUTRO_FADE_LIMITS = {
  min: 0,
  max: 5,
  step: 0.1,
  default: 0,
} as const;

export const DEFAULT_PROGRESS_BAR_CONFIG: VisualizerProgressBarConfig = {
  style: 'off',
  position: 'bottom',
  showTimecodes: true,
};

const VALID_PROGRESS_BAR_STYLES = new Set<ProgressBarStyleId>([
  'off',
  'minimal-line',
  'pill-glow',
  'timecode-bar',
]);

const VALID_PROGRESS_BAR_POSITIONS = new Set<ProgressBarPositionId>(['bottom', 'top']);

export function clampIntroFadeSec(value: unknown, fallback: number = INTRO_FADE_LIMITS.default): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Number(Math.min(INTRO_FADE_LIMITS.max, Math.max(INTRO_FADE_LIMITS.min, value)).toFixed(2));
}

export function clampOutroFadeSec(value: unknown, fallback: number = OUTRO_FADE_LIMITS.default): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Number(Math.min(OUTRO_FADE_LIMITS.max, Math.max(OUTRO_FADE_LIMITS.min, value)).toFixed(2));
}

export function normalizeProgressBarConfig(
  raw: unknown,
  fallback: VisualizerProgressBarConfig = DEFAULT_PROGRESS_BAR_CONFIG
): VisualizerProgressBarConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const candidate = raw as Partial<VisualizerProgressBarConfig>;
  return {
    style:
      typeof candidate.style === 'string' && VALID_PROGRESS_BAR_STYLES.has(candidate.style as ProgressBarStyleId)
        ? (candidate.style as ProgressBarStyleId)
        : fallback.style,
    position:
      typeof candidate.position === 'string' &&
      VALID_PROGRESS_BAR_POSITIONS.has(candidate.position as ProgressBarPositionId)
        ? (candidate.position as ProgressBarPositionId)
        : fallback.position,
    showTimecodes:
      typeof candidate.showTimecodes === 'boolean' ? candidate.showTimecodes : fallback.showTimecodes,
  };
}

export function isDefaultProgressBarConfig(
  config: VisualizerProgressBarConfig | undefined | null
): boolean {
  if (!config) return true;
  return (
    config.style === DEFAULT_PROGRESS_BAR_CONFIG.style &&
    config.position === DEFAULT_PROGRESS_BAR_CONFIG.position &&
    config.showTimecodes === DEFAULT_PROGRESS_BAR_CONFIG.showTimecodes
  );
}

/**
 * Returns a smooth [0..1] attenuation multiplier for beat flashes, bloom spikes,
 * and strobes during the opening frames of playback or video export.
 * Prevents the unwanted bright flash/glow burst at t = 0.00s.
 */
export function computeOpeningFlashAttenuation(
  currentTimeSec: number,
  isPlaying: boolean,
  cleanOpeningGuard = true,
  guardDurationSec = OPENING_FLASH_GUARD_DURATION_SEC
): number {
  if (!cleanOpeningGuard || !isPlaying) return 1;
  const t = Number.isFinite(currentTimeSec) ? Math.max(0, currentTimeSec) : 0;
  const dur = Math.max(0.05, guardDurationSec);
  if (t >= dur) return 1;
  const u = Math.min(1, Math.max(0, t / dur));
  // Smooth ease-in curve (stays near 0 at frame 0, ramps smoothly without hard pop)
  return Number((u * u * (3 - 2 * u)).toFixed(4));
}

/**
 * Computes black video curtain alpha [0..1] for smooth Intro Fade-In and Outro Fade-Out.
 * Returns 0 when paused at t=0 so the user can still inspect their frame while editing.
 */
export function computeVideoFadeOverlayAlpha(
  currentTimeSec: number,
  durationSec: number,
  introFadeSec: number,
  outroFadeSec: number,
  isPlaying: boolean
): number {
  if (!isPlaying) return 0;
  const t = Number.isFinite(currentTimeSec) ? Math.max(0, currentTimeSec) : 0;
  const dur = Number.isFinite(durationSec) ? Math.max(0, durationSec) : 0;
  const intro = clampIntroFadeSec(introFadeSec, 0);
  const outro = clampOutroFadeSec(outroFadeSec, 0);

  let alpha = 0;

  if (intro > 0.01 && t < intro) {
    const u = Math.min(1, Math.max(0, t / intro));
    // Smooth cosine/cubic ease-out of the black curtain (1 -> 0)
    const smooth = u * u * (3 - 2 * u);
    alpha = Math.max(alpha, 1 - smooth);
  }

  if (outro > 0.01 && dur > 0.05) {
    const fadeStart = Math.max(0, dur - outro);
    if (t > fadeStart) {
      const u = Math.min(1, Math.max(0, (t - fadeStart) / Math.max(0.05, dur - fadeStart)));
      const smooth = u * u * (3 - 2 * u);
      alpha = Math.max(alpha, smooth);
    }
  }

  return Number(Math.min(1, Math.max(0, alpha)).toFixed(4));
}

function formatSimpleTimecode(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function hexToRgbaSafe(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const safeAlpha = Math.min(1, Math.max(0, alpha));
  if (clean.length !== 6) return `rgba(255, 255, 255, ${safeAlpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(255, 255, 255, ${safeAlpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
}

/**
 * Draws a crisp, broadcast-grade music progress bar overlay onto the stage canvas.
 * Automatically scales across 16:9, 9:16, 1:1 and up to 4K resolution.
 */
export function drawMusicProgressBarOverlay(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
  currentTimeSec: number,
  durationSec: number,
  rawConfig: VisualizerProgressBarConfig | undefined,
  palette: PalettePreset
): void {
  const cfg = normalizeProgressBarConfig(rawConfig);
  if (cfg.style === 'off') return;

  const minDim = Math.min(width, height);
  const scale = minDim / 720;
  const progress =
    Number.isFinite(durationSec) && durationSec > 0.01
      ? Math.min(1, Math.max(0, currentTimeSec / durationSec))
      : 0;

  const padX = Math.round(width * 0.06);
  const trackW = Math.max(80, width - padX * 2);
  const marginY = Math.round(minDim * 0.042);
  const y = cfg.position === 'top' ? marginY : height - marginY;

  ctx.save();

  if (cfg.style === 'minimal-line') {
    const barH = Math.max(2, Math.round(3 * scale));
    const fillW = trackW * progress;

    ctx.fillStyle = hexToRgbaSafe(palette.text, 0.16);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(padX, y - barH / 2, trackW, barH, barH / 2);
    } else {
      ctx.rect(padX, y - barH / 2, trackW, barH);
    }
    ctx.fill();

    if (fillW > 0.5) {
      const grad = ctx.createLinearGradient(padX, y, padX + trackW, y);
      grad.addColorStop(0, palette.primary);
      grad.addColorStop(1, palette.secondary);
      ctx.fillStyle = grad;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(padX, y - barH / 2, fillW, barH, barH / 2);
      } else {
        ctx.rect(padX, y - barH / 2, fillW, barH);
      }
      ctx.fill();
    }
  } else if (cfg.style === 'pill-glow') {
    const barH = Math.max(4, Math.round(6 * scale));
    const fillW = Math.max(barH, trackW * progress);

    ctx.fillStyle = hexToRgbaSafe(palette.text, 0.14);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(padX, y - barH / 2, trackW, barH, barH / 2);
    } else {
      ctx.rect(padX, y - barH / 2, trackW, barH);
    }
    ctx.fill();

    const grad = ctx.createLinearGradient(padX, y, padX + trackW, y);
    grad.addColorStop(0, palette.primary);
    grad.addColorStop(1, palette.secondary);
    ctx.shadowColor = hexToRgbaSafe(palette.primary, 0.55);
    ctx.shadowBlur = Math.round(10 * scale);
    ctx.fillStyle = grad;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(padX, y - barH / 2, fillW, barH, barH / 2);
    } else {
      ctx.rect(padX, y - barH / 2, fillW, barH);
    }
    ctx.fill();

    // Subtle playhead dot
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(padX + trackW * progress, y, Math.max(3, barH * 0.78), 0, Math.PI * 2);
    ctx.fillStyle = palette.text;
    ctx.fill();
  } else if (cfg.style === 'timecode-bar') {
    const fontSize = Math.max(10, Math.round(13 * scale));
    const labelW = cfg.showTimecodes ? Math.round(fontSize * 3.8) : 0;
    const innerX = padX + labelW;
    const innerW = Math.max(60, trackW - labelW * 2);
    const barH = Math.max(3, Math.round(4 * scale));

    ctx.fillStyle = hexToRgbaSafe(palette.text, 0.16);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(innerX, y - barH / 2, innerW, barH, barH / 2);
    } else {
      ctx.rect(innerX, y - barH / 2, innerW, barH);
    }
    ctx.fill();

    const grad = ctx.createLinearGradient(innerX, y, innerX + innerW, y);
    grad.addColorStop(0, palette.primary);
    grad.addColorStop(1, palette.secondary);
    ctx.fillStyle = grad;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(innerX, y - barH / 2, innerW * progress, barH, barH / 2);
    } else {
      ctx.rect(innerX, y - barH / 2, innerW * progress, barH);
    }
    ctx.fill();

    if (cfg.showTimecodes) {
      ctx.font = `600 ${fontSize}px "DM Mono", "JetBrains Mono", monospace`;
      ctx.fillStyle = hexToRgbaSafe(palette.text, 0.78);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(formatSimpleTimecode(currentTimeSec), padX, y);
      ctx.textAlign = 'right';
      ctx.fillText(formatSimpleTimecode(durationSec), padX + trackW, y);
    }
  }

  ctx.restore();
}

export function drawVideoFadeOverlay(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
  alpha: number
): void {
  if (!Number.isFinite(alpha) || alpha <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, Math.max(0, alpha)).toFixed(4)})`;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/**
 * 1-Click Clean Studio Look patch: eliminates beat flashes, glow bloom,
 * strobe bursts, and chromatic overlay while enabling the opening flash guard
 * and a subtle 0.6s smooth cinema intro fade-in.
 */
export const CLEAN_STUDIO_LOOK_PATCH: Partial<VisualizerConfig> = {
  cleanOpeningGuard: true,
  introFadeSec: 0.6,
  pulseIntensity: 0,
  glowBloomEnabled: false,
  glowBloomIntensity: 0,
  outerGlowIntensity: 0.35,
  strobeEnabled: false,
  beatPulseOverlayEnabled: false,
  chromaticAberrationEnabled: false,
};
