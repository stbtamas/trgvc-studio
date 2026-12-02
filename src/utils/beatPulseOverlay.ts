import type { AudioMetrics } from '../types';
import { computeAlignedProxyDimensions } from './visualizerEffects';

export const BEAT_PULSE_OVERLAY_LIMITS = {
  defaultEnabled: false,
  minKickActivation: 0.03,
  peakOffsetPx720: 6.2,
  verticalRatio: 0.28,
  peakFringeAlpha: 0.36,
  peakEdgeRimAlpha: 0.16,
  maxScratchEdge: 768,
  redTint: '#ff2454',
  cyanTint: '#00e5ff',
} as const;

export interface BeatPulseOverlayPlan {
  enabled: boolean;
  active: boolean;
  isKick: boolean;
  kickStrength: number; // 0..1 shaped kick drum intensity
  offsetXPx: number; // Screen-wide horizontal RGB channel shift
  offsetYPx: number; // Subtle vertical RGB dispersion shift
  fringeAlpha: number; // Screen-blended RGB aberration layer alpha
  edgeRimAlpha: number; // Subtle chromatic peripheral edge glow
  redTint: string;
  cyanTint: string;
}

/**
 * Computes a subtle, screen-wide chromatic aberration plan triggered strictly
 * on every detected kick drum beat (`isKick` / `kickPulse`).
 * Stays completely dormant between kicks so steady frames remain razor-sharp.
 */
export function computeBeatPulseOverlayPlan(
  enabled: boolean,
  metrics: Pick<AudioMetrics, 'isBeat' | 'beatPulse' | 'isKick' | 'kickPulse' | 'bass'>,
  minDim: number
): BeatPulseOverlayPlan {
  if (!enabled) {
    return {
      enabled: false,
      active: false,
      isKick: false,
      kickStrength: 0,
      offsetXPx: 0,
      offsetYPx: 0,
      fringeAlpha: 0,
      edgeRimAlpha: 0,
      redTint: BEAT_PULSE_OVERLAY_LIMITS.redTint,
      cyanTint: BEAT_PULSE_OVERLAY_LIMITS.cyanTint,
    };
  }

  const rawKickPulse =
    typeof metrics.kickPulse === 'number' && Number.isFinite(metrics.kickPulse)
      ? Math.min(1, Math.max(0, metrics.kickPulse))
      : Math.min(1, Math.max(0, Number.isFinite(metrics.beatPulse) ? metrics.beatPulse : 0));

  const isKick = Boolean(
    typeof metrics.isKick === 'boolean' ? metrics.isKick : metrics.isBeat
  );

  // Snappy kick-shaped curve: crisp peak on kick onset, rapid clean settle before next beat
  const kickStrength = isKick
    ? 1
    : rawKickPulse > BEAT_PULSE_OVERLAY_LIMITS.minKickActivation
      ? Math.pow(rawKickPulse, 1.35)
      : 0;

  if (kickStrength <= BEAT_PULSE_OVERLAY_LIMITS.minKickActivation) {
    return {
      enabled: true,
      active: false,
      isKick,
      kickStrength: 0,
      offsetXPx: 0,
      offsetYPx: 0,
      fringeAlpha: 0,
      edgeRimAlpha: 0,
      redTint: BEAT_PULSE_OVERLAY_LIMITS.redTint,
      cyanTint: BEAT_PULSE_OVERLAY_LIMITS.cyanTint,
    };
  }

  const safeDim = Math.max(64, Number.isFinite(minDim) ? minDim : 720);
  const scale = safeDim / 720;
  const bassBoost = 0.85 + Math.min(1, Math.max(0, Number.isFinite(metrics.bass) ? metrics.bass : 0.4)) * 0.25;
  const effective = Math.min(1, kickStrength * bassBoost);

  const offsetXPx = Number(
    (BEAT_PULSE_OVERLAY_LIMITS.peakOffsetPx720 * effective * scale).toFixed(2)
  );
  const offsetYPx = Number(
    (offsetXPx * BEAT_PULSE_OVERLAY_LIMITS.verticalRatio).toFixed(2)
  );
  const fringeAlpha = Number(
    (BEAT_PULSE_OVERLAY_LIMITS.peakFringeAlpha * effective).toFixed(4)
  );
  const edgeRimAlpha = Number(
    (BEAT_PULSE_OVERLAY_LIMITS.peakEdgeRimAlpha * effective).toFixed(4)
  );

  return {
    enabled: true,
    active: true,
    isKick,
    kickStrength: Number(kickStrength.toFixed(4)),
    offsetXPx,
    offsetYPx,
    fringeAlpha,
    edgeRimAlpha,
    redTint: BEAT_PULSE_OVERLAY_LIMITS.redTint,
    cyanTint: BEAT_PULSE_OVERLAY_LIMITS.cyanTint,
  };
}

export interface BeatPulseScratchSlot {
  surface: unknown;
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
}

export interface BeatPulseOverlayScratch {
  redSlot: BeatPulseScratchSlot;
  cyanSlot: BeatPulseScratchSlot;
  width: number;
  height: number;
}

/**
 * Composites a subtle screen-wide RGB chromatic aberration pulse over the full
 * rendered stage canvas (background + visualizer + lyrics) on kick drum hits.
 */
export function drawBeatPulseOverlayPass(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  sourceCanvas: CanvasImageSource | null,
  width: number,
  height: number,
  plan: BeatPulseOverlayPlan,
  scratch?: BeatPulseOverlayScratch | null
): boolean {
  if (!plan.active || width <= 0 || height <= 0) return false;

  ctx.save();

  // 1. Full-frame RGB channel offset dispersion using scratch surfaces when available
  const hasUsableScratchSurfaces = ((): boolean => {
    if (!sourceCanvas || !scratch || scratch.width <= 0 || scratch.height <= 0) return false;
    const redSurf = scratch.redSlot?.surface as { width?: number; height?: number } | null;
    const cyanSurf = scratch.cyanSlot?.surface as { width?: number; height?: number } | null;
    const src = sourceCanvas as { width?: number; height?: number };
    if (typeof src.width === 'number' && src.width <= 0) return false;
    if (typeof src.height === 'number' && src.height <= 0) return false;
    if (typeof redSurf?.width === 'number' && redSurf.width <= 0) return false;
    if (typeof redSurf?.height === 'number' && redSurf.height <= 0) return false;
    if (typeof cyanSurf?.width === 'number' && cyanSurf.width <= 0) return false;
    if (typeof cyanSurf?.height === 'number' && cyanSurf.height <= 0) return false;
    return true;
  })();

  if (hasUsableScratchSurfaces && sourceCanvas && scratch && typeof ctx.drawImage === 'function') {
    const sw = scratch.width;
    const sh = scratch.height;

    const renderTintedChannel = (slot: BeatPulseScratchSlot, tint: string) => {
      const sCtx = slot.ctx;
      sCtx.save();
      sCtx.globalCompositeOperation = 'source-over';
      sCtx.globalAlpha = 1;
      sCtx.clearRect(0, 0, sw, sh);
      sCtx.drawImage(sourceCanvas, 0, 0, width, height, 0, 0, sw, sh);
      sCtx.globalCompositeOperation = 'multiply';
      sCtx.fillStyle = tint;
      sCtx.fillRect(0, 0, sw, sh);
      sCtx.restore();
    };

    renderTintedChannel(scratch.redSlot, plan.redTint);
    renderTintedChannel(scratch.cyanSlot, plan.cyanTint);

    ctx.globalCompositeOperation = 'screen';
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = plan.fringeAlpha;

    // Crimson fringe shifted right/up
    ctx.drawImage(
      scratch.redSlot.surface as CanvasImageSource,
      0,
      0,
      sw,
      sh,
      plan.offsetXPx,
      -plan.offsetYPx,
      width,
      height
    );

    // Cyan fringe shifted left/down
    ctx.drawImage(
      scratch.cyanSlot.surface as CanvasImageSource,
      0,
      0,
      sw,
      sh,
      -plan.offsetXPx,
      plan.offsetYPx,
      width,
      height
    );
  }

  // 2. Subtle screen-wide chromatic peripheral rim dispersion on kick transient
  if (plan.edgeRimAlpha > 0.005 && typeof ctx.createLinearGradient === 'function') {
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 1;

    const edgeBand = Math.max(12, Math.round(width * 0.08));
    const leftGrad = ctx.createLinearGradient(0, 0, edgeBand, 0);
    leftGrad.addColorStop(0, `rgba(0, 229, 255, ${plan.edgeRimAlpha.toFixed(4)})`);
    leftGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, edgeBand, height);

    const rightGrad = ctx.createLinearGradient(width - edgeBand, 0, width, 0);
    rightGrad.addColorStop(0, 'rgba(255, 36, 84, 0)');
    rightGrad.addColorStop(1, `rgba(255, 36, 84, ${plan.edgeRimAlpha.toFixed(4)})`);
    ctx.fillStyle = rightGrad;
    ctx.fillRect(width - edgeBand, 0, edgeBand, height);
  }

  ctx.restore();
  return true;
}

export function getBeatPulseOverlayScratchDims(width: number, height: number): {
  width: number;
  height: number;
} {
  return computeAlignedProxyDimensions(
    Math.max(64, Math.round(width * 0.5)),
    Math.max(64, Math.round(height * 0.5)),
    BEAT_PULSE_OVERLAY_LIMITS.maxScratchEdge
  );
}
