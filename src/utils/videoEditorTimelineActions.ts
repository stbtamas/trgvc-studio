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

export interface MarqueeRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SelectableItemBox {
  id: string;
  kind: 'v1' | 'overlay' | 'audio';
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface MultiTrackSelectionIds {
  v1Ids: string[];
  overlayIds: string[];
  audioIds: string[];
}

export function computeMarqueeRect(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number
): MarqueeRect {
  const left = Math.min(startX, currentX);
  const top = Math.min(startY, currentY);
  const right = Math.max(startX, currentX);
  const bottom = Math.max(startY, currentY);
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
}

export function findItemsIntersectingMarquee(
  marquee: MarqueeRect,
  items: readonly SelectableItemBox[]
): MultiTrackSelectionIds {
  const v1Ids: string[] = [];
  const overlayIds: string[] = [];
  const audioIds: string[] = [];

  for (const item of items) {
    const intersects =
      item.left <= marquee.right &&
      item.right >= marquee.left &&
      item.top <= marquee.bottom &&
      item.bottom >= marquee.top;
    if (!intersects) continue;
    if (item.kind === 'v1') v1Ids.push(item.id);
    else if (item.kind === 'overlay') overlayIds.push(item.id);
    else if (item.kind === 'audio') audioIds.push(item.id);
  }

  return { v1Ids, overlayIds, audioIds };
}

export function toggleMultiSelectionId(currentIds: readonly string[], targetId: string): string[] {
  if (!targetId) return [...currentIds];
  if (currentIds.includes(targetId)) {
    return currentIds.filter((id) => id !== targetId);
  }
  return [...currentIds, targetId];
}

export interface RemoveMultiTrackInput<TOverlay extends { id: string }, TAudio extends { id: string }> {
  clips: VideoClipItem[];
  brollClips: TOverlay[];
  audioClips: TAudio[];
  v1Ids: readonly string[];
  overlayIds: readonly string[];
  audioIds: readonly string[];
  currentSelectedV1Id: string;
}

export interface RemoveMultiTrackResult<TOverlay extends { id: string }, TAudio extends { id: string }> {
  clips: VideoClipItem[];
  brollClips: TOverlay[];
  audioClips: TAudio[];
  nextSelectedV1Id: string;
  removedCount: number;
  removedV1Count: number;
  removedOverlayCount: number;
  removedAudioCount: number;
}

/**
 * Atomically removes all selected items across V1 clips, V2/Picture overlays,
 * and Audio track clips in one operation.
 */
export function removeMultiTrackSelection<
  TOverlay extends { id: string },
  TAudio extends { id: string },
>(input: RemoveMultiTrackInput<TOverlay, TAudio>): RemoveMultiTrackResult<TOverlay, TAudio> {
  const v1Res = removeClipsFromTimeline(
    input.clips,
    [...input.v1Ids],
    input.currentSelectedV1Id
  );

  const overlaySet = new Set(input.overlayIds);
  const nextBroll =
    overlaySet.size > 0
      ? input.brollClips.filter((item) => !overlaySet.has(item.id))
      : input.brollClips;
  const removedOverlayCount = input.brollClips.length - nextBroll.length;

  const audioSet = new Set(input.audioIds);
  const nextAudio =
    audioSet.size > 0
      ? input.audioClips.filter((item) => !audioSet.has(item.id))
      : input.audioClips;
  const removedAudioCount = input.audioClips.length - nextAudio.length;

  const removedV1Count = v1Res.removedClips.length;
  const removedCount = removedV1Count + removedOverlayCount + removedAudioCount;

  return {
    clips: v1Res.clips,
    brollClips: nextBroll,
    audioClips: nextAudio,
    nextSelectedV1Id: v1Res.nextSelectedClipId,
    removedCount,
    removedV1Count,
    removedOverlayCount,
    removedAudioCount,
  };
}

export const MEDIA_BIN_DRAG_MIME = 'application/x-vexora-media-bin-item';

export interface MediaBinDragPayload {
  id: string;
  name: string;
  mediaKind: 'video' | 'picture' | 'audio';
  sourceKind: 'demo' | 'upload';
  fileIndex: number;
  durationSec: number;
  previewUrl?: string;
  demoPictureStyle?:
    | 'sunset-card'
    | 'studio-badge'
    | 'neon-frame'
    | 'poster'
    | 'logo'
    | 'frame'
    | 'lower-third';
  demoAudioStyle?: 'synth-bed' | 'drums' | 'ambient' | 'sfx-riser';
}

export function serializeMediaBinDragPayload(payload: MediaBinDragPayload): string {
  return JSON.stringify({
    v: 1,
    kind: 'media-bin-item',
    ...payload,
  });
}

export function parseMediaBinDragPayload(raw: string | null | undefined): MediaBinDragPayload | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<MediaBinDragPayload> & { kind?: string };
    if (parsed.kind !== 'media-bin-item') return null;
    if (!parsed.id || !parsed.name || !parsed.mediaKind) return null;
    if (parsed.mediaKind !== 'video' && parsed.mediaKind !== 'picture' && parsed.mediaKind !== 'audio') {
      return null;
    }
    return {
      id: parsed.id,
      name: parsed.name,
      mediaKind: parsed.mediaKind,
      sourceKind: parsed.sourceKind === 'upload' ? 'upload' : 'demo',
      fileIndex: typeof parsed.fileIndex === 'number' ? parsed.fileIndex : 0,
      durationSec: typeof parsed.durationSec === 'number' && parsed.durationSec > 0 ? parsed.durationSec : 5,
      previewUrl: typeof parsed.previewUrl === 'string' ? parsed.previewUrl : undefined,
      demoPictureStyle: parsed.demoPictureStyle,
      demoAudioStyle: parsed.demoAudioStyle,
    };
  } catch {
    return null;
  }
}

/**
 * Reorders timeline tracks within their Premiere lane group (visual tracks stay above
 * title/audio tracks; audio tracks stay within the audio group).
 */
export function reorderTimelineTracks<TTrack extends { id: string; kind?: string }>(
  tracks: readonly TTrack[],
  sourceTrackId: string,
  targetTrackId: string
): TTrack[] {
  if (sourceTrackId === targetTrackId) return [...tracks];
  const srcIdx = tracks.findIndex((t) => t.id === sourceTrackId);
  const dstIdx = tracks.findIndex((t) => t.id === targetTrackId);
  if (srcIdx < 0 || dstIdx < 0) return [...tracks];

  const isAudioGroup = (t: TTrack) => t.kind === 'audio' || t.id.startsWith('a');
  const isTitle = (t: TTrack) => t.kind === 'title' || t.id === 't1';
  if (isTitle(tracks[srcIdx]) || isTitle(tracks[dstIdx])) return [...tracks];
  if (isAudioGroup(tracks[srcIdx]) !== isAudioGroup(tracks[dstIdx])) return [...tracks];

  const next = [...tracks];
  const [moved] = next.splice(srcIdx, 1);
  next.splice(dstIdx, 0, moved);
  return next;
}


