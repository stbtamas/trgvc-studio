import type {
  AudioMetrics,
  CinemaFxConfig,
  CinemaLetterboxMode,
  CinemaMirrorMode,
  PalettePreset,
  WatermarkPositionId,
} from '../types';

export type MinimalCanvas2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const DEFAULT_CINEMA_FX: CinemaFxConfig = {
  vignette: 0.25,
  filmGrain: 0,
  scanlines: 0,
  ambientParticles: 0.35,
  beatCameraShake: 0,
  beatCameraZoom: 0.2,
  mirrorMode: 'off',
  hueShiftDeg: 0,
  saturationPct: 100,
  letterbox: 'off',
  watermarkText: '',
  watermarkOpacity: 0.45,
  watermarkPosition: 'bottom-right',
};

const VALID_MIRROR_MODES = new Set<CinemaMirrorMode>(['off', 'mirror-x', 'mirror-y', 'quad']);
const VALID_LETTERBOX_MODES = new Set<CinemaLetterboxMode>(['off', '2.35:1', '1.85:1']);
const VALID_WATERMARK_POSITIONS = new Set<WatermarkPositionId>([
  'bottom-right',
  'bottom-left',
  'top-right',
  'top-left',
]);

function clamp(val: unknown, min: number, max: number, fallback: number, decimals = 2): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  const clamped = Math.min(max, Math.max(min, val));
  return Number(clamped.toFixed(decimals));
}

export function sanitizeWatermarkText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 42);
}

export function normalizeCinemaFx(
  raw?: Partial<CinemaFxConfig> | null,
  fallback: CinemaFxConfig = DEFAULT_CINEMA_FX
): CinemaFxConfig {
  const base = fallback ?? DEFAULT_CINEMA_FX;
  if (!raw || typeof raw !== 'object') {
    return { ...base };
  }
  return {
    vignette: clamp(raw.vignette, 0, 1, base.vignette),
    filmGrain: clamp(raw.filmGrain, 0, 0.6, base.filmGrain),
    scanlines: clamp(raw.scanlines, 0, 0.65, base.scanlines),
    ambientParticles: clamp(raw.ambientParticles, 0, 1, base.ambientParticles),
    beatCameraShake: clamp(raw.beatCameraShake, 0, 1, base.beatCameraShake),
    beatCameraZoom: clamp(raw.beatCameraZoom, 0, 1, base.beatCameraZoom),
    mirrorMode:
      typeof raw.mirrorMode === 'string' && VALID_MIRROR_MODES.has(raw.mirrorMode as CinemaMirrorMode)
        ? (raw.mirrorMode as CinemaMirrorMode)
        : base.mirrorMode,
    hueShiftDeg: Math.round(clamp(raw.hueShiftDeg, -180, 180, base.hueShiftDeg, 0)),
    saturationPct: Math.round(clamp(raw.saturationPct, 40, 180, base.saturationPct, 0)),
    letterbox:
      typeof raw.letterbox === 'string' && VALID_LETTERBOX_MODES.has(raw.letterbox as CinemaLetterboxMode)
        ? (raw.letterbox as CinemaLetterboxMode)
        : base.letterbox,
    watermarkText:
      raw.watermarkText !== undefined ? sanitizeWatermarkText(raw.watermarkText) : base.watermarkText,
    watermarkOpacity: clamp(raw.watermarkOpacity, 0.1, 0.85, base.watermarkOpacity),
    watermarkPosition:
      typeof raw.watermarkPosition === 'string' &&
      VALID_WATERMARK_POSITIONS.has(raw.watermarkPosition as WatermarkPositionId)
        ? (raw.watermarkPosition as WatermarkPositionId)
        : base.watermarkPosition,
  };
}

export function isDefaultCinemaFx(raw?: Partial<CinemaFxConfig> | null): boolean {
  const fx = normalizeCinemaFx(raw);
  return (
    Math.abs(fx.vignette - DEFAULT_CINEMA_FX.vignette) < 0.005 &&
    Math.abs(fx.filmGrain - DEFAULT_CINEMA_FX.filmGrain) < 0.005 &&
    Math.abs(fx.scanlines - DEFAULT_CINEMA_FX.scanlines) < 0.005 &&
    Math.abs(fx.ambientParticles - DEFAULT_CINEMA_FX.ambientParticles) < 0.005 &&
    Math.abs(fx.beatCameraShake - DEFAULT_CINEMA_FX.beatCameraShake) < 0.005 &&
    Math.abs(fx.beatCameraZoom - DEFAULT_CINEMA_FX.beatCameraZoom) < 0.005 &&
    fx.mirrorMode === DEFAULT_CINEMA_FX.mirrorMode &&
    fx.hueShiftDeg === DEFAULT_CINEMA_FX.hueShiftDeg &&
    fx.saturationPct === DEFAULT_CINEMA_FX.saturationPct &&
    fx.letterbox === DEFAULT_CINEMA_FX.letterbox &&
    fx.watermarkText === DEFAULT_CINEMA_FX.watermarkText &&
    fx.watermarkPosition === DEFAULT_CINEMA_FX.watermarkPosition
  );
}

export interface CameraMotionTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
  active: boolean;
}

export function computeBeatCameraMotion(
  cinemaFx: CinemaFxConfig,
  metrics: AudioMetrics,
  minDim: number,
  currentTime: number
): CameraMotionTransform {
  const kick = Math.max(0, Math.min(1, metrics.kickPulse ?? metrics.beatPulse ?? 0));
  const shakePower = cinemaFx.beatCameraShake * kick * kick;
  const maxShiftPx = minDim * 0.018 * shakePower;
  const offsetX =
    shakePower > 0.005 ? Number((Math.sin(currentTime * 47.3) * maxShiftPx).toFixed(2)) : 0;
  const offsetY =
    shakePower > 0.005 ? Number((Math.cos(currentTime * 59.1) * maxShiftPx * 0.8).toFixed(2)) : 0;
  const zoomBoost = cinemaFx.beatCameraZoom * 0.085 * kick;
  const scale = Number((1 + zoomBoost).toFixed(4));
  const active = Math.abs(offsetX) > 0.05 || Math.abs(offsetY) > 0.05 || Math.abs(scale - 1) > 0.0005;
  return { offsetX, offsetY, scale, active };
}

export function buildCinemaColorGradeFilter(cinemaFx: CinemaFxConfig): string | null {
  const parts: string[] = [];
  if (cinemaFx.hueShiftDeg !== 0) {
    parts.push(`hue-rotate(${cinemaFx.hueShiftDeg}deg)`);
  }
  if (cinemaFx.saturationPct !== 100) {
    parts.push(`saturate(${cinemaFx.saturationPct}%)`);
  }
  return parts.length > 0 ? parts.join(' ') : null;
}

export function computeLetterboxBarHeight(
  width: number,
  height: number,
  mode: CinemaLetterboxMode
): number {
  if (mode === 'off' || width <= 0 || height <= 0) return 0;
  const targetRatio = mode === '2.35:1' ? 2.35 : 1.85;
  const currentRatio = width / height;
  if (currentRatio >= targetRatio - 0.02) {
    // Frame is already wider than or equal to target ratio; apply subtle framing bar on 16:9 for 1.85:1
    return mode === '1.85:1' ? Math.round(height * 0.04) : Math.round(height * 0.115);
  }
  const visibleHeight = width / targetRatio;
  const bar = Math.round(Math.max(0, (height - visibleHeight) * 0.5));
  return Math.min(Math.round(height * 0.24), Math.max(Math.round(height * 0.04), bar));
}

function hexToRgbaSafe(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(255,255,255,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return `rgba(255,255,255,${alpha})`;
  }
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

export function drawAmbientParticlesLayer(
  ctx: MinimalCanvas2D,
  width: number,
  height: number,
  currentTime: number,
  metrics: AudioMetrics,
  palette: PalettePreset,
  intensity: number,
  clearAperture?: { cx: number; cy: number; radius: number } | null
): void {
  if (intensity <= 0.01) return;
  const minDim = Math.min(width, height);
  const scale = minDim / 720;
  const count = Math.round(18 + intensity * 46);
  const speedBoost = 1 + metrics.beatPulse * 0.8 + metrics.bass * 0.6;

  ctx.save();
  for (let i = 0; i < count; i++) {
    const seedA = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const seedB = Math.sin(i * 269.5 + 183.3) * 43758.5453;
    const fx = seedA - Math.floor(seedA);
    const fy = seedB - Math.floor(seedB);
    const depth = 0.35 + (i % 7) * 0.1;

    const xNorm = (fx + Math.sin(currentTime * 0.18 * depth + i) * 0.03 + 1) % 1;
    const yNorm = (fy - (currentTime * 0.032 * depth * speedBoost) % 1 + 1) % 1;

    const x = xNorm * width;
    const y = yNorm * height;
    if (
      clearAperture &&
      clearAperture.radius > 0 &&
      Math.hypot(x - clearAperture.cx, y - clearAperture.cy) < clearAperture.radius
    ) {
      continue;
    }
    const r = Math.max(0.8, (1.1 + depth * 1.9 + metrics.treble * 0.9) * scale);
    const twinkle = 0.45 + 0.55 * Math.sin(currentTime * (1.8 + depth * 2) + i * 2.1);
    const alpha = Math.min(0.85, (0.16 + intensity * 0.44) * twinkle);

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgbaSafe(i % 3 === 0 ? palette.secondary : i % 3 === 1 ? palette.primary : palette.text, alpha);
    ctx.fill();
  }
  ctx.restore();
}

export function drawMirrorSymmetryPass(
  ctx: MinimalCanvas2D,
  source: CanvasImageSource,
  width: number,
  height: number,
  mirrorMode: CinemaMirrorMode,
  alpha = 1
): void {
  if (mirrorMode === 'off' || width <= 0 || height <= 0 || typeof ctx.drawImage !== 'function') return;
  const srcDims = source as { width?: number; height?: number };
  if (
    (typeof srcDims.width === 'number' && srcDims.width <= 0) ||
    (typeof srcDims.height === 'number' && srcDims.height <= 0)
  ) {
    return;
  }
  const halfW = width * 0.5;
  const halfH = height * 0.5;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  if (mirrorMode === 'mirror-x') {
    // Left half + mirrored right half
    ctx.drawImage(source, 0, 0, halfW, height, 0, 0, halfW, height);
    ctx.save();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(source, 0, 0, halfW, height, 0, 0, halfW, height);
    ctx.restore();
  } else if (mirrorMode === 'mirror-y') {
    // Top half + mirrored bottom half
    ctx.drawImage(source, 0, 0, width, halfH, 0, 0, width, halfH);
    ctx.save();
    ctx.translate(0, height);
    ctx.scale(1, -1);
    ctx.drawImage(source, 0, 0, width, halfH, 0, 0, width, halfH);
    ctx.restore();
  } else if (mirrorMode === 'quad') {
    // Top-left quadrant mirrored across X, Y, and XY
    ctx.drawImage(source, 0, 0, halfW, halfH, 0, 0, halfW, halfH);

    ctx.save();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(source, 0, 0, halfW, halfH, 0, 0, halfW, halfH);
    ctx.restore();

    ctx.save();
    ctx.translate(0, height);
    ctx.scale(1, -1);
    ctx.drawImage(source, 0, 0, halfW, halfH, 0, 0, halfW, halfH);
    ctx.restore();

    ctx.save();
    ctx.translate(width, height);
    ctx.scale(-1, -1);
    ctx.drawImage(source, 0, 0, halfW, halfH, 0, 0, halfW, halfH);
    ctx.restore();
  }

  ctx.restore();
}

export function drawCinemaVignettePass(
  ctx: MinimalCanvas2D,
  width: number,
  height: number,
  intensity: number
): void {
  if (intensity <= 0.01) return;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const outerR = Math.hypot(cx, cy);
  const innerR = outerR * (0.48 - intensity * 0.14);

  ctx.save();
  const grad = ctx.createRadialGradient(cx, cy, Math.max(10, innerR), cx, cy, outerR);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.65, `rgba(2,4,8,${(intensity * 0.34).toFixed(3)})`);
  grad.addColorStop(1, `rgba(2,4,8,${Math.min(0.88, intensity * 0.78).toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

export function drawStudioScanlinesPass(
  ctx: MinimalCanvas2D,
  width: number,
  height: number,
  intensity: number
): void {
  if (intensity <= 0.01) return;
  const step = Math.max(3, Math.round(Math.min(width, height) / 180));
  const lineH = Math.max(1, Math.floor(step * 0.45));
  ctx.save();
  ctx.fillStyle = `rgba(0, 0, 0, ${(intensity * 0.42).toFixed(3)})`;
  if (typeof ctx.beginPath === 'function' && typeof ctx.rect === 'function' && typeof ctx.fill === 'function') {
    ctx.beginPath();
    for (let y = 0; y < height; y += step) {
      ctx.rect(0, y, width, lineH);
    }
    ctx.fill();
  } else {
    for (let y = 0; y < height; y += step) {
      ctx.fillRect(0, y, width, lineH);
    }
  }
  ctx.restore();
}

export function drawAnalogFilmGrainPass(
  ctx: MinimalCanvas2D,
  width: number,
  height: number,
  currentTime: number,
  intensity: number
): void {
  if (intensity <= 0.01) return;
  const minDim = Math.min(width, height);
  const grainScale = Math.max(1.2, minDim / 540);
  const speckCount = Math.round(90 + intensity * 260);
  const frameSeed = Math.floor(currentTime * 24) + 1;

  ctx.save();
  const brightAlpha = (intensity * 0.24).toFixed(3);
  const darkAlpha = (intensity * 0.28).toFixed(3);
  const canBatch =
    typeof ctx.beginPath === 'function' &&
    typeof ctx.rect === 'function' &&
    typeof ctx.fill === 'function';

  if (canBatch) {
    ctx.beginPath();
    for (let i = 0; i < speckCount; i++) {
      if ((i + frameSeed) % 2 !== 0) continue;
      const h1 = Math.sin(i * 12.9898 + frameSeed * 78.233) * 43758.5453;
      const h2 = Math.sin(i * 93.9898 + frameSeed * 37.719) * 43758.5453;
      ctx.rect((h1 - Math.floor(h1)) * width, (h2 - Math.floor(h2)) * height, grainScale, grainScale);
    }
    ctx.fillStyle = `rgba(255,255,255,${brightAlpha})`;
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < speckCount; i++) {
      if ((i + frameSeed) % 2 === 0) continue;
      const h1 = Math.sin(i * 12.9898 + frameSeed * 78.233) * 43758.5453;
      const h2 = Math.sin(i * 93.9898 + frameSeed * 37.719) * 43758.5453;
      ctx.rect((h1 - Math.floor(h1)) * width, (h2 - Math.floor(h2)) * height, grainScale, grainScale);
    }
    ctx.fillStyle = `rgba(0,0,0,${darkAlpha})`;
    ctx.fill();
  } else {
    for (let i = 0; i < speckCount; i++) {
      const h1 = Math.sin(i * 12.9898 + frameSeed * 78.233) * 43758.5453;
      const h2 = Math.sin(i * 93.9898 + frameSeed * 37.719) * 43758.5453;
      const x = (h1 - Math.floor(h1)) * width;
      const y = (h2 - Math.floor(h2)) * height;
      const bright = (i + frameSeed) % 2 === 0;
      ctx.fillStyle = bright
        ? `rgba(255,255,255,${brightAlpha})`
        : `rgba(0,0,0,${darkAlpha})`;
      ctx.fillRect(x, y, grainScale, grainScale);
    }
  }
  ctx.restore();
}

export function drawCinemaLetterboxPass(
  ctx: MinimalCanvas2D,
  width: number,
  height: number,
  mode: CinemaLetterboxMode
): void {
  const barH = computeLetterboxBarHeight(width, height, mode);
  if (barH <= 0) return;

  ctx.save();
  ctx.fillStyle = '#020306';
  ctx.fillRect(0, 0, width, barH);
  ctx.fillRect(0, height - barH, width, barH);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(0, barH, width, 1);
  ctx.fillRect(0, height - barH - 1, width, 1);
  ctx.restore();
}

export function drawStageWatermarkPass(
  ctx: MinimalCanvas2D,
  width: number,
  height: number,
  minDim: number,
  cinemaFx: CinemaFxConfig,
  palette: PalettePreset
): void {
  const text = sanitizeWatermarkText(cinemaFx.watermarkText);
  if (!text) return;

  const letterboxH = computeLetterboxBarHeight(width, height, cinemaFx.letterbox);
  const padX = Math.round(minDim * 0.042);
  const padY = Math.round(minDim * 0.036) + letterboxH;
  const fontSize = Math.max(11, Math.round(minDim * 0.017));

  ctx.save();
  ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
  ctx.fillStyle = hexToRgbaSafe(palette.text, cinemaFx.watermarkOpacity);

  const isRight = cinemaFx.watermarkPosition.endsWith('right');
  const isTop = cinemaFx.watermarkPosition.startsWith('top');
  ctx.textAlign = isRight ? 'right' : 'left';
  ctx.textBaseline = isTop ? 'top' : 'bottom';

  const x = isRight ? width - padX : padX;
  const y = isTop ? padY : height - padY;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function isValidHexColor(raw: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(raw.trim());
}

export function buildCustomAccentPalette(
  base: PalettePreset,
  primaryHex: string,
  secondaryHex: string
): PalettePreset {
  return {
    ...base,
    id: 'custom-studio-accent',
    name: 'Custom Accent',
    primary: isValidHexColor(primaryHex) ? primaryHex.toUpperCase() : base.primary,
    secondary: isValidHexColor(secondaryHex) ? secondaryHex.toUpperCase() : base.secondary,
  };
}
