import type { VisualizerTemplateId } from '../types';

export interface SmoothSpectrumOptions {
  /** Fraction of FFT bins to cover (0.1..1.0), default 0.62 */
  usableFraction?: number;
  /** Number of spatial Gaussian smoothing passes (0..4), default 2 */
  smoothingPasses?: number;
  /** Mirror spectrum symmetrically around the center (bass in center, treble at edges) */
  symmetric?: boolean;
  /** Wrap smoothing seamlessly around endpoints (for closed circular rings) */
  circular?: boolean;
  /** Blend floor for gentle idle wave animation when paused */
  idleWave?: number;
  /** Phase offset in radians for smooth idle wave motion */
  phase?: number;
  /** Perceptual compression exponent (< 1 boosts quiet details cleanly), default 0.85 */
  curveGamma?: number;
  /** Beat pulse multiplier boost (0..1) */
  beatBoost?: number;
}

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Samples a raw FFT byte array (`0..255`) into `count` perceptually mapped,
 * spatially Gaussian-smoothed normalized `[0..1]` values so canvas curves and
 * bars animate like liquid light instead of jagged raw FFT spikes.
 */
export function sampleSmoothSpectrum(
  frequencyData: Uint8Array,
  count: number,
  options: SmoothSpectrumOptions = {}
): Float32Array {
  const safeCount = Math.max(2, Math.floor(count));
  const usableFraction = Math.min(1, Math.max(0.1, options.usableFraction ?? 0.62));
  const smoothingPasses = Math.min(4, Math.max(0, Math.round(options.smoothingPasses ?? 2)));
  const symmetric = Boolean(options.symmetric);
  const circular = Boolean(options.circular);
  const idleWave = Math.max(0, options.idleWave ?? 0);
  const phase = Number.isFinite(options.phase) ? (options.phase as number) : 0;
  const curveGamma = Math.min(1.5, Math.max(0.5, options.curveGamma ?? 0.85));
  const beatBoost = Math.max(0, options.beatBoost ?? 0);

  const usableBins = Math.max(2, Math.floor(frequencyData.length * usableFraction));
  const out = new Float32Array(safeCount);

  for (let i = 0; i < safeCount; i++) {
    const t = safeCount > 1 ? i / (safeCount - 1) : 0;
    let normPos: number;
    if (symmetric) {
      normPos = Math.abs(t * 2 - 1);
    } else if (circular) {
      // Smooth symmetric fold around the circle so seam at 0 / 2pi matches seamlessly
      const angleNorm = i / safeCount;
      normPos = 1 - Math.abs(angleNorm * 2 - 1);
    } else {
      normPos = t;
    }

    // Musical log-like curve so bass/mids get lush visual resolution
    const curvedPos = Math.pow(Math.min(1, Math.max(0, normPos)), 1.55);
    const exactBin = curvedPos * (usableBins - 1);
    const binLo = Math.floor(exactBin);
    const binHi = Math.min(usableBins - 1, binLo + 1);
    const frac = exactBin - binLo;

    // Interpolate neighboring FFT bins cleanly
    const vLo = frequencyData[binLo] ? frequencyData[binLo] / 255 : 0;
    const vHi = frequencyData[binHi] ? frequencyData[binHi] / 255 : 0;
    const raw = vLo + (vHi - vLo) * frac;

    const sculpted = raw > 0 ? Math.min(1, Math.pow(raw, curveGamma) * (1 + beatBoost)) : 0;
    const idleFloor =
      idleWave > 0
        ? idleWave *
          (0.45 +
            0.35 * Math.sin(t * Math.PI * 4 + phase) +
            0.2 * Math.cos(t * Math.PI * 2 - phase * 0.7))
        : 0;

    out[i] = Math.min(1, Math.max(sculpted, Math.max(0, idleFloor)));
  }

  if (smoothingPasses === 0 || safeCount < 3) {
    return out;
  }

  let src = out;
  let dst = new Float32Array(safeCount);

  // 5-tap Gaussian-like kernel [1, 4, 6, 4, 1] / 16
  for (let pass = 0; pass < smoothingPasses; pass++) {
    for (let i = 0; i < safeCount; i++) {
      const idx = (offset: number): number => {
        const j = i + offset;
        if (circular) {
          return ((j % safeCount) + safeCount) % safeCount;
        }
        return Math.min(safeCount - 1, Math.max(0, j));
      };

      dst[i] =
        (src[idx(-2)] +
          4 * src[idx(-1)] +
          6 * src[i] +
          4 * src[idx(1)] +
          src[idx(2)]) /
        16;
    }
    const tmp = src;
    src = dst;
    dst = tmp;
  }

  return src;
}

/**
 * Templates designed with a deliberately clear, unobstructed empty middle aperture
 * so logos, cover art, or centered lyrics remain completely visible inside.
 */
export const EMPTY_CENTER_TEMPLATES: ReadonlySet<VisualizerTemplateId> = new Set([
  'radial-pulse',
  'liquid-halo',
  'tunnel-rings',
  'orbit-particles',
  'halo-eclipse',
  'starfield-ring',
  'poly-mandala',
]);

/**
 * Returns the guaranteed clear empty inner radius (in pixels) around (cx, cy)
 * for empty-center templates. Returns 0 for templates that intentionally fill the center.
 */
export function computeEmptyCenterApertureRadius(
  minDim: number,
  template: VisualizerTemplateId,
  beatPulse = 0
): number {
  const safeMinDim = Math.max(0, Number.isFinite(minDim) ? minDim : 0);
  const safePulse = Math.min(1, Math.max(0, Number.isFinite(beatPulse) ? beatPulse : 0));

  switch (template) {
    case 'radial-pulse':
      return safeMinDim * (0.175 + safePulse * 0.018);
    case 'liquid-halo':
      return safeMinDim * (0.185 + safePulse * 0.015);
    case 'tunnel-rings':
      return safeMinDim * (0.175 + safePulse * 0.015);
    case 'orbit-particles':
      return safeMinDim * (0.18 + safePulse * 0.016);
    case 'halo-eclipse':
      return safeMinDim * (0.185 + safePulse * 0.018);
    case 'starfield-ring':
      return safeMinDim * (0.19 + safePulse * 0.015);
    case 'poly-mandala':
      return safeMinDim * (0.185 + safePulse * 0.016);
    default:
      return 0;
  }
}

/**
 * Generates radial loop vertices outside `baseRadius` from normalized spectrum values.
 */
export function buildClosedRadialSplinePoints(
  cx: number,
  cy: number,
  baseRadius: number,
  values: Float32Array | number[],
  amplitudePx: number,
  rotationRad = 0
): Point2D[] {
  const count = values.length;
  const pts: Point2D[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2 + rotationRad;
    const r = baseRadius + Math.max(0, values[i]) * amplitudePx;
    pts[i] = {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  }
  return pts;
}

/**
 * Traces a seamless C1-continuous closed quadratic Bezier loop through `points`
 * with zero corner or start/end seam.
 */
export function traceClosedSmoothLoop(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  points: readonly Point2D[]
): void {
  const n = points.length;
  if (n < 3) return;

  const firstMidX = (points[n - 1].x + points[0].x) / 2;
  const firstMidY = (points[n - 1].y + points[0].y) / 2;
  ctx.moveTo(firstMidX, firstMidY);

  const hasQuadratic = typeof ctx.quadraticCurveTo === 'function';
  for (let i = 0; i < n; i++) {
    const curr = points[i];
    const next = points[(i + 1) % n];
    const midX = (curr.x + next.x) / 2;
    const midY = (curr.y + next.y) / 2;
    if (hasQuadratic) {
      ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
    } else {
      ctx.lineTo(curr.x, curr.y);
      ctx.lineTo(midX, midY);
    }
  }
  if (typeof ctx.closePath === 'function') {
    ctx.closePath();
  }
}
