import type { VideoClipItem, VideoTransformSettings } from './videoEditorPro200';

export const TRANSITION_DURATION_MIN_SEC = 0.15;
export const TRANSITION_DURATION_MAX_SEC = 4.0;
export const TRANSITION_DURATION_STEP_SEC = 0.05;
export const TRANSITION_DURATION_PRESETS_SEC = [0.35, 0.6, 0.85, 1.25, 2.0, 3.0] as const;

export function clampTransitionDurationSec(durationSec: number): number {
  if (!Number.isFinite(durationSec)) return 0.85;
  const clamped = Math.max(
    TRANSITION_DURATION_MIN_SEC,
    Math.min(TRANSITION_DURATION_MAX_SEC, durationSec)
  );
  return Math.round(clamped * 20) / 20;
}

export function formatTransitionDurationWithFrames(durationSec: number, fps = 30): string {
  const safeSec = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  const safeFps = Math.max(1, Math.round(fps || 30));
  const frames = Math.round(safeSec * safeFps);
  return `${safeSec.toFixed(2)}s · ${frames}f`;
}

export interface MonitorCanvasDimensions {
  logicalW: number;
  logicalH: number;
  backingW: number;
  backingH: number;
}

/**
 * Resolves crisp Full-HD / Native-quality Program Monitor canvas dimensions.
 * Replaces legacy 800x450 downscaling with native Full-HD (1920x1080) or source-matched
 * resolution (up to 2560px long edge) scaled cleanly by previewScale (1, 0.5, 0.25).
 */
export function resolveMonitorCanvasDimensions(
  aspect: VideoTransformSettings['targetAspect'],
  nativeWidth = 0,
  nativeHeight = 0,
  previewScale: 1 | 0.5 | 0.25 = 1
): MonitorCanvasDimensions {
  const even = (n: number) => Math.max(96, Math.round(n / 2) * 2);

  let logicalW = 1920;
  let logicalH = 1080;

  switch (aspect) {
    case '9:16':
      logicalW = 1080;
      logicalH = 1920;
      break;
    case '1:1':
      logicalW = 1080;
      logicalH = 1080;
      break;
    case '4:5':
      logicalW = 1080;
      logicalH = 1350;
      break;
    case '4:3':
      logicalW = 1440;
      logicalH = 1080;
      break;
    case '21:9':
      logicalW = 1920;
      logicalH = 822;
      break;
    case 'source':
      if (nativeWidth > 0 && nativeHeight > 0) {
        const maxLongEdge = 2560;
        const longEdge = Math.max(nativeWidth, nativeHeight);
        if (longEdge > maxLongEdge) {
          const ratio = maxLongEdge / longEdge;
          logicalW = even(nativeWidth * ratio);
          logicalH = even(nativeHeight * ratio);
        } else {
          logicalW = even(nativeWidth);
          logicalH = even(nativeHeight);
        }
      } else {
        logicalW = 1920;
        logicalH = 1080;
      }
      break;
    case '16:9':
    default:
      if (nativeWidth >= 2560 && nativeHeight >= 1440 && Math.abs(nativeWidth / nativeHeight - 16 / 9) < 0.06) {
        logicalW = 2560;
        logicalH = 1440;
      } else {
        logicalW = 1920;
        logicalH = 1080;
      }
      break;
  }

  const safeScale = previewScale === 0.25 ? 0.25 : previewScale === 0.5 ? 0.5 : 1;
  return {
    logicalW,
    logicalH,
    backingW: even(logicalW * safeScale),
    backingH: even(logicalH * safeScale),
  };
}

export interface RemoveClipsResult {
  clips: VideoClipItem[];
  removedClips: VideoClipItem[];
  nextSelectedClipId: string;
}

/**
 * Effortlessly removes one or more clips (including the final remaining clip)
 * from the V1 timeline, cleans up orphaned incoming transitions on the new first clip,
 * and selects the nearest remaining neighbor clip.
 */
export function removeClipsFromTimeline(
  clips: VideoClipItem[],
  clipIdsToRemove: string[],
  currentSelectedId: string
): RemoveClipsResult {
  if (clips.length === 0 || clipIdsToRemove.length === 0) {
    return {
      clips,
      removedClips: [],
      nextSelectedClipId: currentSelectedId,
    };
  }

  const removeSet = new Set(clipIdsToRemove);
  const removedClips = clips.filter((c) => removeSet.has(c.id));
  if (removedClips.length === 0) {
    return {
      clips,
      removedClips: [],
      nextSelectedClipId: currentSelectedId,
    };
  }

  const firstRemovedIndex = clips.findIndex((c) => removeSet.has(c.id));
  const remaining = clips.filter((c) => !removeSet.has(c.id)).map((c, idx) => {
    if (idx === 0 && c.transitionInId !== 'tr-cut') {
      return { ...c, transitionInId: 'tr-cut', transitionDurationSec: 0 };
    }
    return c;
  });

  if (remaining.length === 0) {
    return {
      clips: [],
      removedClips,
      nextSelectedClipId: '',
    };
  }

  const stillSelected = remaining.some((c) => c.id === currentSelectedId);
  const fallbackIndex = Math.min(Math.max(0, firstRemovedIndex), remaining.length - 1);
  const nextSelectedClipId = stillSelected ? currentSelectedId : remaining[fallbackIndex].id;

  return {
    clips: remaining,
    removedClips,
    nextSelectedClipId,
  };
}
