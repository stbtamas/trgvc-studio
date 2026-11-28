import type { CanvasAnchor9, PhotoTextLayer } from './photoEditorEngine';

export interface TextColorSwatch {
  id: string;
  label: string;
  hex: string;
}

export const TEXT_OVERLAY_COLOR_SWATCHES: readonly TextColorSwatch[] = [
  { id: 'white', label: 'Pure White', hex: '#ffffff' },
  { id: 'obsidian', label: 'Obsidian Black', hex: '#0b0d12' },
  { id: 'cinema-gold', label: 'Cinema Gold', hex: '#f59e0b' },
  { id: 'electric-cyan', label: 'Electric Cyan', hex: '#38bdf8' },
  { id: 'neon-rose', label: 'Neon Rose', hex: '#f43f5e' },
  { id: 'emerald', label: 'Studio Emerald', hex: '#10b981' },
  { id: 'violet', label: 'Synth Violet', hex: '#a855f7' },
  { id: 'warm-cream', label: 'Warm Cream', hex: '#fef3c7' },
] as const;

export type TextStylePresetId =
  | 'cinema-title'
  | 'bold-poster'
  | 'editorial-serif'
  | 'neon-glow'
  | 'lower-third-badge'
  | 'minimal-caption';

export interface TextStylePresetSpec {
  id: TextStylePresetId;
  label: string;
  patch: Partial<PhotoTextLayer>;
}

export const TEXT_OVERLAY_STYLE_PRESETS: readonly TextStylePresetSpec[] = [
  {
    id: 'cinema-title',
    label: 'Cinema Title',
    patch: {
      fontFamily: 'Georgia, "Times New Roman", serif',
      fontWeight: 700,
      italic: false,
      fontSizePx: 76,
      letterSpacing: 8,
      color: '#fef3c7',
      strokeWidth: 0,
      shadowBlur: 22,
      shadowColor: 'rgba(0,0,0,0.85)',
      bgEnabled: false,
      align: 'center',
    },
  },
  {
    id: 'bold-poster',
    label: 'Bold Poster',
    patch: {
      fontFamily: 'Impact, "Arial Black", sans-serif',
      fontWeight: 900,
      italic: false,
      fontSizePx: 96,
      letterSpacing: 3,
      color: '#ffffff',
      strokeWidth: 4,
      strokeColor: '#0b0d12',
      shadowBlur: 18,
      shadowColor: 'rgba(0,0,0,0.8)',
      bgEnabled: false,
      align: 'center',
    },
  },
  {
    id: 'editorial-serif',
    label: 'Editorial',
    patch: {
      fontFamily: '"Playfair Display", Georgia, serif',
      fontWeight: 600,
      italic: true,
      fontSizePx: 68,
      letterSpacing: 1,
      color: '#ffffff',
      strokeWidth: 0,
      shadowBlur: 10,
      shadowColor: 'rgba(0,0,0,0.55)',
      bgEnabled: false,
      align: 'center',
    },
  },
  {
    id: 'neon-glow',
    label: 'Neon Glow',
    patch: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontWeight: 800,
      italic: false,
      fontSizePx: 74,
      letterSpacing: 4,
      color: '#38bdf8',
      strokeWidth: 2,
      strokeColor: '#ffffff',
      shadowBlur: 28,
      shadowColor: 'rgba(56,189,248,0.95)',
      bgEnabled: false,
      align: 'center',
    },
  },
  {
    id: 'lower-third-badge',
    label: 'Lower Third',
    patch: {
      fontFamily: '"Inter", system-ui, sans-serif',
      fontWeight: 700,
      italic: false,
      fontSizePx: 46,
      letterSpacing: 1.5,
      color: '#ffffff',
      strokeWidth: 0,
      shadowBlur: 0,
      bgEnabled: true,
      bgColor: '#0b0d12',
      bgOpacity: 0.78,
      align: 'left',
      xNorm: 0.08,
      yNorm: 0.86,
    },
  },
  {
    id: 'minimal-caption',
    label: 'Minimal',
    patch: {
      fontFamily: '"JetBrains Mono", Consolas, monospace',
      fontWeight: 600,
      italic: false,
      fontSizePx: 36,
      letterSpacing: 3,
      color: '#ffffff',
      strokeWidth: 0,
      shadowBlur: 8,
      shadowColor: 'rgba(0,0,0,0.65)',
      bgEnabled: false,
      align: 'center',
    },
  },
] as const;

export const TEXT_ANCHOR_POSITIONS: ReadonlyArray<{
  id: CanvasAnchor9;
  label: string;
  xNorm: number;
  yNorm: number;
  align: PhotoTextLayer['align'];
}> = [
  { id: 'tl', label: 'Top Left', xNorm: 0.08, yNorm: 0.12, align: 'left' },
  { id: 'tc', label: 'Top Center', xNorm: 0.5, yNorm: 0.12, align: 'center' },
  { id: 'tr', label: 'Top Right', xNorm: 0.92, yNorm: 0.12, align: 'right' },
  { id: 'ml', label: 'Middle Left', xNorm: 0.08, yNorm: 0.5, align: 'left' },
  { id: 'mc', label: 'Center', xNorm: 0.5, yNorm: 0.5, align: 'center' },
  { id: 'mr', label: 'Middle Right', xNorm: 0.92, yNorm: 0.5, align: 'right' },
  { id: 'bl', label: 'Bottom Left', xNorm: 0.08, yNorm: 0.88, align: 'left' },
  { id: 'bc', label: 'Bottom Center', xNorm: 0.5, yNorm: 0.88, align: 'center' },
  { id: 'br', label: 'Bottom Right', xNorm: 0.92, yNorm: 0.88, align: 'right' },
] as const;

export function resolveTextPositionAnchor(anchor: CanvasAnchor9): {
  xNorm: number;
  yNorm: number;
  align: PhotoTextLayer['align'];
} {
  const found =
    TEXT_ANCHOR_POSITIONS.find((a) => a.id === anchor) ?? TEXT_ANCHOR_POSITIONS[4];
  return {
    xNorm: found.xNorm,
    yNorm: found.yNorm,
    align: found.align,
  };
}

export function applyTextStylePreset(
  layer: PhotoTextLayer,
  presetId: TextStylePresetId
): PhotoTextLayer {
  const preset = TEXT_OVERLAY_STYLE_PRESETS.find((p) => p.id === presetId);
  if (!preset) return layer;
  return {
    ...layer,
    ...preset.patch,
  };
}

export function clampNormCoord(v: number, min = 0.02, max = 0.98): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(min, Math.min(max, v));
}

export function nudgeTextLayerPosition(
  xNorm: number,
  yNorm: number,
  deltaX: number,
  deltaY: number
): { xNorm: number; yNorm: number } {
  return {
    xNorm: Number(clampNormCoord(xNorm + deltaX).toFixed(4)),
    yNorm: Number(clampNormCoord(yNorm + deltaY).toFixed(4)),
  };
}

const SNAP_TARGETS = [0.1, 1 / 3, 0.5, 2 / 3, 0.9] as const;

export interface MagneticSnapResult {
  xNorm: number;
  yNorm: number;
  guideX: number | null;
  guideY: number | null;
}

/**
 * Snaps normalized text coordinates magnetically to center (50%), rule-of-thirds
 * (33.3% / 66.7%), and safe margins (10% / 90%) when within threshold.
 */
export function computeMagneticSnapPosition(
  rawX: number,
  rawY: number,
  options?: { enabled?: boolean; threshold?: number }
): MagneticSnapResult {
  const x = clampNormCoord(rawX);
  const y = clampNormCoord(rawY);
  const enabled = options?.enabled ?? true;
  const threshold = options?.threshold ?? 0.016;

  if (!enabled) {
    return { xNorm: x, yNorm: y, guideX: null, guideY: null };
  }

  let snappedX = x;
  let guideX: number | null = null;
  let bestDx = threshold + 1;
  for (const target of SNAP_TARGETS) {
    const dx = Math.abs(x - target);
    if (dx <= threshold && dx < bestDx) {
      bestDx = dx;
      snappedX = target;
      guideX = target;
    }
  }

  let snappedY = y;
  let guideY: number | null = null;
  let bestDy = threshold + 1;
  for (const target of SNAP_TARGETS) {
    const dy = Math.abs(y - target);
    if (dy <= threshold && dy < bestDy) {
      bestDy = dy;
      snappedY = target;
      guideY = target;
    }
  }

  return {
    xNorm: Number(snappedX.toFixed(4)),
    yNorm: Number(snappedY.toFixed(4)),
    guideX,
    guideY,
  };
}

/**
 * Accurate normalized hit-testing for text layers, accounting for alignment
 * (left/center/right), multi-line height, letter spacing, aspect ratio, and rotation.
 */
export function hitTestTextLayerAccurate(
  layer: PhotoTextLayer,
  xNorm: number,
  yNorm: number,
  aspectRatio = 16 / 9
): boolean {
  if (!layer.visible || layer.locked) return false;
  const safeAspect = Number.isFinite(aspectRatio) && aspectRatio > 0.1 ? aspectRatio : 16 / 9;

  // Transform pointer delta into layer's local aspect-corrected coordinate space (height = 1.0)
  const dx = (xNorm - layer.xNorm) * safeAspect;
  const dy = yNorm - layer.yNorm;
  const rad = (-layer.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;

  const lines = (layer.text || 'TEXT').split('\n');
  const longestChars = Math.max(2, ...lines.map((ln) => ln.length));
  const fontNormH = Math.max(0.025, layer.fontSizePx / 1080);
  const lineH = fontNormH * 1.2;
  const totalH = Math.max(0.06, lines.length * lineH + 0.025);
  const charW = fontNormH * 0.62 + Math.max(0, layer.letterSpacing / 1080);
  const totalW = Math.max(0.14, Math.min(safeAspect * 0.92, longestChars * charW + 0.06));

  const minX =
    layer.align === 'left'
      ? -0.03
      : layer.align === 'right'
        ? -totalW - 0.03
        : -totalW * 0.5 - 0.03;
  const maxX =
    layer.align === 'left'
      ? totalW + 0.03
      : layer.align === 'right'
        ? 0.03
        : totalW * 0.5 + 0.03;
  const halfH = totalH * 0.5 + 0.02;

  return localX >= minX && localX <= maxX && Math.abs(localY) <= halfH;
}
