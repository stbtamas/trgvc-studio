import type { AspectRatioId } from '../types';

export const FAST_PREVIEW_SPEC = {
  maxLongEdge: 320,
  shortEdge: 180,
  squareEdge: 240,
  fps: 15,
} as const;

export interface FastPreviewDimensions {
  width: number;
  height: number;
}

export function getFastPreviewDimensions(aspectRatio: AspectRatioId): FastPreviewDimensions {
  if (aspectRatio === '9:16') {
    return {
      width: FAST_PREVIEW_SPEC.shortEdge,
      height: FAST_PREVIEW_SPEC.maxLongEdge,
    };
  }
  if (aspectRatio === '1:1') {
    return {
      width: FAST_PREVIEW_SPEC.squareEdge,
      height: FAST_PREVIEW_SPEC.squareEdge,
    };
  }
  return {
    width: FAST_PREVIEW_SPEC.maxLongEdge,
    height: FAST_PREVIEW_SPEC.shortEdge,
  };
}

export function advanceFastPreviewTime(params: {
  elapsedSec: number;
  clipStart: number;
  clipEnd: number;
}): { currentTimeSec: number; progressRatio: number } {
  const safeStart = Number.isFinite(params.clipStart) ? Math.max(0, params.clipStart) : 0;
  const safeEnd = Number.isFinite(params.clipEnd)
    ? Math.max(safeStart + 0.1, params.clipEnd)
    : safeStart + 1;
  const span = safeEnd - safeStart;
  const safeElapsed = Number.isFinite(params.elapsedSec) ? Math.max(0, params.elapsedSec) : 0;
  const localPos = span > 0 ? safeElapsed % span : 0;
  return {
    currentTimeSec: Number((safeStart + localPos).toFixed(3)),
    progressRatio: span > 0 ? Math.max(0, Math.min(1, localPos / span)) : 0,
  };
}
