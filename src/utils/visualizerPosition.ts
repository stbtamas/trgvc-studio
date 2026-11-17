import type { VisualizerOffset } from '../types';

export const VISUALIZER_OFFSET_LIMITS = {
  min: -0.5,
  max: 0.5,
  step: 0.01,
} as const;

export const DEFAULT_VISUALIZER_OFFSET: VisualizerOffset = {
  x: 0,
  y: 0,
};

export function clampVisualizerOffsetAxis(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.min(
    VISUALIZER_OFFSET_LIMITS.max,
    Math.max(VISUALIZER_OFFSET_LIMITS.min, value)
  );
  const rounded = Math.round(clamped * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function normalizeVisualizerOffset(
  raw: unknown,
  fallback: VisualizerOffset = DEFAULT_VISUALIZER_OFFSET
): VisualizerOffset {
  if (!raw || typeof raw !== 'object') {
    return {
      x: clampVisualizerOffsetAxis(fallback.x),
      y: clampVisualizerOffsetAxis(fallback.y),
    };
  }
  const candidate = raw as Partial<VisualizerOffset>;
  return {
    x:
      typeof candidate.x === 'number' && Number.isFinite(candidate.x)
        ? clampVisualizerOffsetAxis(candidate.x)
        : clampVisualizerOffsetAxis(fallback.x),
    y:
      typeof candidate.y === 'number' && Number.isFinite(candidate.y)
        ? clampVisualizerOffsetAxis(candidate.y)
        : clampVisualizerOffsetAxis(fallback.y),
  };
}

export function applyCanvasDragDelta(
  startOffset: VisualizerOffset,
  deltaClientX: number,
  deltaClientY: number,
  renderedWidth: number,
  renderedHeight: number
): VisualizerOffset {
  if (renderedWidth <= 0 || renderedHeight <= 0) {
    return normalizeVisualizerOffset(startOffset);
  }
  return {
    x: clampVisualizerOffsetAxis(startOffset.x + deltaClientX / renderedWidth),
    y: clampVisualizerOffsetAxis(startOffset.y + deltaClientY / renderedHeight),
  };
}

export function isDefaultVisualizerOffset(offset: VisualizerOffset): boolean {
  return Math.abs(offset.x) < 0.005 && Math.abs(offset.y) < 0.005;
}

export function formatVisualizerOffsetPct(value: number): string {
  const pct = Math.round(clampVisualizerOffsetAxis(value) * 100);
  if (pct === 0) return '0%';
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}
