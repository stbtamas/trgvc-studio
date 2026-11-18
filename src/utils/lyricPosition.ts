import type { LyricPositionId, VisualizerConfig, VisualizerOffset, VisualizerTemplateId } from '../types';

export const LYRIC_OFFSET_LIMITS = {
  min: -0.44,
  max: 0.44,
  step: 0.01,
} as const;

export const DEFAULT_LYRIC_OFFSET: VisualizerOffset = {
  x: 0,
  y: 0.34,
};

export const TOP_LYRIC_OFFSET: VisualizerOffset = {
  x: 0,
  y: -0.36,
};

export const CENTER_LYRIC_OFFSET: VisualizerOffset = {
  x: 0,
  y: 0,
};

export function clampLyricOffsetAxis(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.min(LYRIC_OFFSET_LIMITS.max, Math.max(LYRIC_OFFSET_LIMITS.min, value));
  const rounded = Math.round(clamped * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function normalizeLyricOffset(
  raw: unknown,
  fallback: VisualizerOffset = DEFAULT_LYRIC_OFFSET
): VisualizerOffset {
  if (!raw || typeof raw !== 'object') {
    return {
      x: clampLyricOffsetAxis(fallback.x),
      y: clampLyricOffsetAxis(fallback.y),
    };
  }
  const candidate = raw as Partial<VisualizerOffset>;
  return {
    x:
      typeof candidate.x === 'number' && Number.isFinite(candidate.x)
        ? clampLyricOffsetAxis(candidate.x)
        : clampLyricOffsetAxis(fallback.x),
    y:
      typeof candidate.y === 'number' && Number.isFinite(candidate.y)
        ? clampLyricOffsetAxis(candidate.y)
        : clampLyricOffsetAxis(fallback.y),
  };
}

export function getPresetLyricOffset(position: LyricPositionId): VisualizerOffset {
  switch (position) {
    case 'top':
      return { ...TOP_LYRIC_OFFSET };
    case 'center':
      return { ...CENTER_LYRIC_OFFSET };
    case 'bottom':
    case 'custom':
    default:
      return { ...DEFAULT_LYRIC_OFFSET };
  }
}

export function isDefaultLyricPlacement(config: Pick<VisualizerConfig, 'lyricPosition' | 'lyricOffset'>): boolean {
  if (config.lyricPosition !== 'bottom') return false;
  const norm = normalizeLyricOffset(config.lyricOffset, DEFAULT_LYRIC_OFFSET);
  return (
    Math.abs(norm.x - DEFAULT_LYRIC_OFFSET.x) < 0.005 &&
    Math.abs(norm.y - DEFAULT_LYRIC_OFFSET.y) < 0.005
  );
}

export function applyLyricDragDelta(
  startOffset: VisualizerOffset,
  deltaClientX: number,
  deltaClientY: number,
  renderedWidth: number,
  renderedHeight: number
): VisualizerOffset {
  if (renderedWidth <= 0 || renderedHeight <= 0) {
    return normalizeLyricOffset(startOffset);
  }
  return {
    x: clampLyricOffsetAxis(startOffset.x + deltaClientX / renderedWidth),
    y: clampLyricOffsetAxis(startOffset.y + deltaClientY / renderedHeight),
  };
}

/**
 * Resolves normalized (0..1) lyric anchor point and safe horizontal wrap width.
 * - Preset 'bottom' and 'top' honor clean margin anchors (and avoid filter-floor bars when at bottom).
 * - 'custom' (or explicit custom coordinates) honors the user's freely chosen (x, y) placement anywhere on stage.
 */
export function resolveLyricAnchorNorm(
  config: Pick<VisualizerConfig, 'lyricPosition' | 'lyricOffset'>,
  effectiveTemplate: VisualizerTemplateId
): { xNorm: number; yNorm: number; maxWidthRatio: number } {
  const offset = normalizeLyricOffset(
    config.lyricOffset,
    getPresetLyricOffset(config.lyricPosition === 'top' ? 'top' : 'bottom')
  );

  if (config.lyricPosition === 'custom') {
    const xNorm = Math.min(0.94, Math.max(0.06, 0.5 + offset.x));
    const yNorm = Math.min(0.94, Math.max(0.06, 0.5 + offset.y));
    const edgeMargin = Math.min(xNorm - 0.04, 0.96 - xNorm);
    const maxWidthRatio = Math.min(0.82, Math.max(0.32, edgeMargin * 2));
    return { xNorm, yNorm, maxWidthRatio };
  }

  if (config.lyricPosition === 'top' || effectiveTemplate === 'filter-floor') {
    return { xNorm: 0.5, yNorm: 0.14, maxWidthRatio: 0.82 };
  }

  return { xNorm: 0.5, yNorm: 0.84, maxWidthRatio: 0.82 };
}

export function resolveLyricAnchorCoords(
  config: Pick<VisualizerConfig, 'lyricPosition' | 'lyricOffset'>,
  effectiveTemplate: VisualizerTemplateId,
  width: number,
  height: number
): { anchorX: number; anchorY: number; maxWidth: number } {
  const norm = resolveLyricAnchorNorm(config, effectiveTemplate);
  return {
    anchorX: norm.xNorm * width,
    anchorY: norm.yNorm * height,
    maxWidth: norm.maxWidthRatio * width,
  };
}

export function formatLyricOffsetPct(value: number): string {
  const pct = Math.round(clampLyricOffsetAxis(value) * 100);
  if (pct === 0) return '0%';
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}
