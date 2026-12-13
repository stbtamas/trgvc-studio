/**
 * TRGVC Studio — Pro Multi-Track NLE Timeline Logic
 * Pure, decoupled TypeScript module (zero DOM dependencies) powering:
 * - Dynamic multi-track Video (V1, V2, V3...), Picture (P1, P2...), Titles (T1), and Audio (A1, A2, A3...) lanes
 * - Cursor-anchored scroll-wheel zooming (50%–800%) and adaptive SMPTE timecode ruler ticks
 * - Magnetic snapping & Magnetic Ripple Auto-Attach (Easy Cut, Ripple Trim Q/W, Close Gaps)
 * - Per-cut Audio Crossfade helpers & clip color labeling
 * - Non-destructive edge trimming & drag-and-drop clip reordering
 * - Multi-layer Video/Picture overlay compositing in Z-order (V1 bottom -> V2 -> V3 -> P1 top)
 * - Positioned multi-audio track clip editing (move, trim, gain, mute, solo)
 * - Deterministic audio waveform envelope generation for Audio tracks
 */

import {
  buildTimelineLayout,
  computeClipEffectiveDurationSec,
  resolveActiveClipAtTimelineTime,
  type AudioCrossfadeType,
  type VideoClipItem,
} from './videoEditorPro200';

export type TimelineToolMode = 'select' | 'razor' | 'ripple';

export type TimelineTrackDensity = 'compact' | 'normal' | 'tall';

export const TIMELINE_MIN_ZOOM_PCT = 50;
export const TIMELINE_MAX_ZOOM_PCT = 800;

export const TIMELINE_CLIP_COLOR_PALETTE: ReadonlyArray<{
  id: string;
  label: string;
  hex: string;
}> = [
  { id: 'cobalt', label: 'Cobalt', hex: '#31a8ff' },
  { id: 'emerald', label: 'Emerald', hex: '#10b981' },
  { id: 'amber', label: 'Amber', hex: '#f59e0b' },
  { id: 'violet', label: 'Violet', hex: '#8b5cf6' },
  { id: 'rose', label: 'Rose', hex: '#f43f5e' },
  { id: 'teal', label: 'Teal', hex: '#14b8a6' },
  { id: 'slate', label: 'Steel', hex: '#64748b' },
];

export type TimelineTrackKind = 'video' | 'picture' | 'title' | 'audio';

export type TimelineTrackId = string;

export interface TimelineTrackState {
  id: TimelineTrackId;
  kind?: TimelineTrackKind;
  label: string;
  shortLabel: string;
  visible: boolean;
  muted: boolean;
  locked: boolean;
  solo: boolean;
  /** Audio track gain 0..200% (defaults to 100) */
  volumePct?: number;
  /** True for user-added extra tracks (V3+, P1+, A2+) that can be removed */
  removable?: boolean;
}

export const DEFAULT_TIMELINE_TRACKS: readonly TimelineTrackState[] = [
  { id: 'v3', kind: 'video', label: 'Video Layer 3', shortLabel: 'V3', visible: true, muted: false, locked: false, solo: false, removable: true },
  { id: 'v2', kind: 'video', label: 'Overlay / B-Roll', shortLabel: 'V2', visible: true, muted: false, locked: false, solo: false },
  { id: 'v1', kind: 'video', label: 'Main Video', shortLabel: 'V1', visible: true, muted: false, locked: false, solo: false },
  { id: 't1', kind: 'title', label: 'Titles & Graphics', shortLabel: 'T1', visible: true, muted: false, locked: false, solo: false },
  { id: 'a1', kind: 'audio', label: 'Master Audio', shortLabel: 'A1', visible: true, muted: false, locked: false, solo: false, volumePct: 100 },
  { id: 'a2', kind: 'audio', label: 'Music / SFX', shortLabel: 'A2', visible: true, muted: false, locked: false, solo: false, volumePct: 100, removable: true },
  { id: 'a3', kind: 'audio', label: 'Voice / Foley', shortLabel: 'A3', visible: true, muted: false, locked: false, solo: false, volumePct: 100, removable: true },
];

export interface TimelineMarker {
  id: string;
  timeSec: number;
  label: string;
  color: string;
}

export type BrollOverlayLayout =
  | 'pip-br'
  | 'pip-tr'
  | 'pip-bl'
  | 'pip-tl'
  | 'split-left'
  | 'split-right'
  | 'full-blend'
  | 'full-fit'
  | 'free';

export interface BrollOverlayClip {
  id: string;
  /** Target overlay track ID (defaults to 'v2'; can be 'v2', 'v3', 'p1', etc.) */
  trackId?: TimelineTrackId;
  /** Distinguish video overlays vs imported/demo still pictures */
  mediaKind?: 'video' | 'picture';
  name: string;
  sourceKind: 'upload' | 'demo';
  fileIndex: number;
  /** Optional image URL (ObjectURL or data URL) when mediaKind === 'picture' */
  imageUrl?: string;
  /** Optional deterministic demo picture visual variant */
  demoPictureStyle?: 'sunset-card' | 'studio-badge' | 'neon-frame';
  startSec: number;
  durationSec: number;
  /** Offset into the source media when trimmed or split (seconds). */
  sourceOffsetSec?: number;
  /** Full uncropped duration of the source media (seconds). */
  sourceDurationSec?: number;
  layout: BrollOverlayLayout;
  opacityPct: number;
  scalePct: number;
  /** Free transform bounding box (percent of canvas) used when layout === 'free' or dragged/resized on canvas */
  xPct?: number;
  yPct?: number;
  widthPct?: number;
  heightPct?: number;
  colorTag: string;
}

export type GaussianBlurTarget = 'all' | 'v1' | 'v2' | 'v3';
export type GaussianBlurDimensions = 'both' | 'horizontal' | 'vertical';
export type GaussianBlurScope = 'full' | 'portion';
export type GaussianBlurMaskShape = 'full-frame' | 'rect' | 'ellipse';

export interface GaussianBlurClip {
  id: string;
  name: string;
  startSec: number;
  durationSec: number;
  /** 'full' spans the entire sequence length automatically; 'portion' applies strictly from startSec..startSec+durationSec */
  timeScope: GaussianBlurScope;
  /** Premiere Pro Blurriness parameter (0..100 px) */
  blurriness: number;
  /** Premiere Pro Blur Dimensions ('both' | 'horizontal' | 'vertical') */
  dimensions: GaussianBlurDimensions;
  /** Which video layer(s) to blur when multiple videos are on the timeline */
  targetLayer: GaussianBlurTarget;
  /** Spatial coverage: full frame or draggable/resizable portion mask */
  maskShape: GaussianBlurMaskShape;
  /** Mask bounding box in % of canvas (left edge X, top edge Y, width, height) */
  maskXPct: number;
  maskYPct: number;
  maskWidthPct: number;
  maskHeightPct: number;
  /** Soft edge feather in px (0..60) */
  maskFeatherPx: number;
  /** Invert mask: keep inside sharp & blur surrounding background */
  invertMask: boolean;
  enabled: boolean;
}

export interface NormalizedCanvasBoxPct {
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

export type InteractiveBoxHandle =
  | 'move'
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w';

export interface AudioTrackClip {
  id: string;
  trackId: TimelineTrackId;
  name: string;
  sourceKind: 'upload' | 'studio' | 'demo';
  audioUrl?: string;
  /** Links back to the imported Media Bin audio asset holding the File/Blob for real FFmpeg export. */
  audioAssetId?: string;
  /** Resolved index into uploaded extraAudio files during export. */
  fileIndex?: number;
  startSec: number;
  durationSec: number;
  /** Offset into the source audio file where this clip starts playing (seconds). */
  sourceOffsetSec?: number;
  /** Total duration of the original un-trimmed source audio file (seconds). */
  sourceDurationSec?: number;
  /** Smooth fade-in duration on this audio clip (seconds). */
  fadeInSec?: number;
  /** Smooth fade-out duration on this audio clip (seconds). */
  fadeOutSec?: number;
  /** Optional decoded waveform peak bars (0..1) for accurate timeline display. */
  waveformPeaks?: number[];
  volumePct: number;
  muted: boolean;
  colorTag: string;
}

export type TitleClipPosition = 'lower-left' | 'lower-center' | 'center' | 'top-center';

export interface TitleTrackClip {
  id: string;
  trackId: TimelineTrackId;
  headline: string;
  subtitle: string;
  position: TitleClipPosition;
  templateId?: string;
  accentColor: string;
  fontSize: number;
  startSec: number;
  durationSec: number;
  hidden?: boolean;
}

export interface TimelineInOutRange {
  inSec: number | null;
  outSec: number | null;
}

export interface TimelineRulerTick {
  timeSec: number;
  isMajor: boolean;
  label: string;
}

export function inferTrackKind(track: TimelineTrackState): TimelineTrackKind {
  if (track.kind) return track.kind;
  if (track.id.startsWith('a')) return 'audio';
  if (track.id.startsWith('p')) return 'picture';
  if (track.id.startsWith('t')) return 'title';
  return 'video';
}

/**
 * Adds a new Premiere Pro CC-style track in the exact right stack position:
 * - New Video tracks (V3, V4...) stack ABOVE existing video tracks.
 * - New Picture tracks (P1, P2...) stack right above V2/V3 video layers.
 * - New Audio tracks (A2, A3, A4...) stack BELOW existing audio tracks.
 */
export function createNextTimelineTrack(
  tracks: readonly TimelineTrackState[],
  kind: 'video' | 'picture' | 'audio'
): { tracks: TimelineTrackState[]; created: TimelineTrackState } | null {
  const sameKind = tracks.filter((t) => inferTrackKind(t) === kind);
  if (sameKind.length >= 8) return null;

  const prefix = kind === 'video' ? 'v' : kind === 'picture' ? 'p' : 'a';
  let maxNum = 0;
  for (const t of sameKind) {
    const m = /^([a-z]+)(\d+)$/i.exec(t.id);
    if (m) maxNum = Math.max(maxNum, Number(m[2]));
  }
  const nextNum = maxNum + 1;
  const id = `${prefix}${nextNum}`;
  const shortLabel = `${prefix.toUpperCase()}${nextNum}`;
  const label =
    kind === 'video'
      ? `Video Layer ${nextNum}`
      : kind === 'picture'
        ? `Picture Layer ${nextNum}`
        : `Audio Track ${nextNum}`;

  const created: TimelineTrackState = {
    id,
    kind,
    label,
    shortLabel,
    visible: true,
    muted: false,
    locked: false,
    solo: false,
    volumePct: kind === 'audio' ? 100 : undefined,
    removable: true,
  };

  const next = [...tracks];
  if (kind === 'audio') {
    next.push(created);
  } else if (kind === 'picture') {
    // Picture tracks sit at the top of the visual stack
    next.unshift(created);
  } else {
    // Video overlay tracks sit above existing video tracks (after any top Picture tracks)
    const firstVideoIdx = next.findIndex((t) => inferTrackKind(t) === 'video');
    if (firstVideoIdx >= 0) {
      next.splice(firstVideoIdx, 0, created);
    } else {
      next.unshift(created);
    }
  }

  return { tracks: next, created };
}

/**
 * Safely removes a user-added track (V1, T1, A1 are protected core tracks).
 */
export function removeTimelineTrack(
  tracks: readonly TimelineTrackState[],
  trackId: TimelineTrackId
): TimelineTrackState[] {
  if (trackId === 'v1' || trackId === 't1' || trackId === 'a1') return [...tracks];
  return tracks.filter((t) => t.id !== trackId);
}

export function formatRulerTime(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.round((safe - Math.floor(safe)) * 10);
  const base = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return tenths > 0 && tenths < 10 ? `${base}.${tenths}` : base;
}

/**
 * Generates clean major/minor ticks adapted to sequence duration and zoom percentage (50–800%).
 */
export function computeTimelineRulerTicks(
  totalDurationSec: number,
  zoomPct: number
): TimelineRulerTick[] {
  const dur = Math.max(1, totalDurationSec);
  const zoom = Math.max(TIMELINE_MIN_ZOOM_PCT, Math.min(TIMELINE_MAX_ZOOM_PCT, zoomPct));
  const effectiveDensity = dur / (zoom / 100);

  let majorStep = 5;
  let minorDivisor = 2;
  if (effectiveDensity <= 2.5) {
    majorStep = 0.5;
    minorDivisor = 2; // 0.25s minor ticks
  } else if (effectiveDensity <= 7) {
    majorStep = 1;
    minorDivisor = 4; // 0.25s minor ticks
  } else if (effectiveDensity <= 16) {
    majorStep = 2;
    minorDivisor = 4; // 0.5s minor ticks
  } else if (effectiveDensity <= 40) {
    majorStep = 5;
    minorDivisor = 5; // 1s minor ticks
  } else if (effectiveDensity <= 90) {
    majorStep = 10;
    minorDivisor = 5;
  } else if (effectiveDensity <= 180) {
    majorStep = 15;
    minorDivisor = 3;
  } else {
    majorStep = 30;
    minorDivisor = 6;
  }

  const minorStep = majorStep / minorDivisor;
  const ticks: TimelineRulerTick[] = [];
  const totalSteps = Math.ceil(dur / minorStep);

  for (let i = 0; i <= totalSteps; i += 1) {
    const t = Number((i * minorStep).toFixed(3));
    if (t > dur + 0.001) break;
    const isMajor = i % minorDivisor === 0;
    ticks.push({
      timeSec: t,
      isMajor,
      label: isMajor ? formatRulerTime(t) : '',
    });
  }

  return ticks;
}

/**
 * Collects all magnetic snap targets (clip boundaries, markers, In/Out points, 0).
 */
export function collectTimelineSnapTargets(
  clips: readonly VideoClipItem[],
  markers: readonly TimelineMarker[],
  inOut: TimelineInOutRange,
  overlays: readonly BrollOverlayClip[] = [],
  audioClips: readonly AudioTrackClip[] = [],
  titleClips: readonly TitleTrackClip[] = []
): number[] {
  const set = new Set<number>([0]);
  const slots = buildTimelineLayout(clips);
  for (const s of slots) {
    set.add(Number(s.timelineStartSec.toFixed(3)));
    set.add(Number(s.timelineEndSec.toFixed(3)));
  }
  for (const ov of overlays) {
    set.add(Number(Math.max(0, ov.startSec).toFixed(3)));
    set.add(Number(Math.max(0, ov.startSec + ov.durationSec).toFixed(3)));
  }
  for (const ac of audioClips) {
    set.add(Number(Math.max(0, ac.startSec).toFixed(3)));
    set.add(Number(Math.max(0, ac.startSec + ac.durationSec).toFixed(3)));
  }
  for (const tc of titleClips) {
    set.add(Number(Math.max(0, tc.startSec).toFixed(3)));
    set.add(Number(Math.max(0, tc.startSec + tc.durationSec).toFixed(3)));
  }
  for (const m of markers) {
    set.add(Number(m.timeSec.toFixed(3)));
  }
  if (inOut.inSec !== null) set.add(Number(inOut.inSec.toFixed(3)));
  if (inOut.outSec !== null) set.add(Number(inOut.outSec.toFixed(3)));
  return Array.from(set).sort((a, b) => a - b);
}

/**
 * Snaps a raw time value to the closest snap target when magnetic snapping is active.
 */
export function snapTimeToTargets(
  rawSec: number,
  targets: readonly number[],
  snapEnabled: boolean,
  thresholdSec = 0.22
): number {
  const clamped = Math.max(0, rawSec);
  if (!snapEnabled || targets.length === 0) return Number(clamped.toFixed(3));
  let best = clamped;
  let bestDist = thresholdSec;
  for (const target of targets) {
    const dist = Math.abs(clamped - target);
    if (dist <= bestDist) {
      bestDist = dist;
      best = target;
    }
  }
  return Number(best.toFixed(3));
}

/**
 * Non-destructively trims a clip's In or Out edge by deltaSec, guaranteeing a >= 0.25s clip.
 */
export function trimClipEdge(
  clips: readonly VideoClipItem[],
  clipId: string,
  edge: 'in' | 'out',
  deltaSec: number
): VideoClipItem[] {
  const MIN_SOURCE_SPAN = 0.25;
  return clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    const sourceDelta = deltaSec * Math.max(0.25, clip.speed);
    if (edge === 'in') {
      const nextIn = Math.max(
        0,
        Math.min(clip.trimEndSec - MIN_SOURCE_SPAN, clip.trimStartSec + sourceDelta)
      );
      return { ...clip, trimStartSec: Number(nextIn.toFixed(3)) };
    }
    const nextOut = Math.min(
      clip.sourceDurationSec,
      Math.max(clip.trimStartSec + MIN_SOURCE_SPAN, clip.trimEndSec + sourceDelta)
    );
    return { ...clip, trimEndSec: Number(nextOut.toFixed(3)) };
  });
}

/**
 * Reorders a clip by moving sourceId to the slot currently occupied by targetId.
 */
export function reorderClipById(
  clips: readonly VideoClipItem[],
  sourceId: string,
  targetId: string
): VideoClipItem[] {
  if (sourceId === targetId) return [...clips];
  const fromIdx = clips.findIndex((c) => c.id === sourceId);
  const toIdx = clips.findIndex((c) => c.id === targetId);
  if (fromIdx < 0 || toIdx < 0) return [...clips];
  const next = [...clips];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

/**
 * Moves a V2/V3/Picture overlay clip horizontally along the timeline.
 */
export function moveOverlayClip(
  overlays: readonly BrollOverlayClip[],
  clipId: string,
  nextStartSec: number,
  targetTrackId?: TimelineTrackId
): BrollOverlayClip[] {
  const clampedStart = Number(Math.max(0, nextStartSec).toFixed(3));
  return overlays.map((ov) =>
    ov.id === clipId
      ? {
          ...ov,
          startSec: clampedStart,
          trackId: targetTrackId ?? ov.trackId ?? 'v2',
        }
      : ov
  );
}

/**
 * Trims a V2/V3/Picture overlay clip's start or end edge non-destructively (min 0.25s duration).
 * Preserves sourceOffsetSec when trimming the head of a video overlay.
 */
export function trimOverlayClip(
  overlays: readonly BrollOverlayClip[],
  clipId: string,
  edge: 'in' | 'out',
  deltaSec: number
): BrollOverlayClip[] {
  const MIN_DUR = 0.25;
  return overlays.map((ov) => {
    if (ov.id !== clipId) return ov;
    const prevOffset = Math.max(0, ov.sourceOffsetSec ?? 0);
    if (edge === 'in') {
      const endSec = ov.startSec + ov.durationSec;
      const minDeltaFromStart = -ov.startSec;
      const minDeltaFromSource = ov.mediaKind === 'picture' ? -Infinity : -prevOffset;
      const maxDelta = ov.durationSec - MIN_DUR;
      const appliedDelta = Math.max(
        Math.max(minDeltaFromStart, minDeltaFromSource),
        Math.min(maxDelta, deltaSec)
      );
      const nextStart = Math.max(0, ov.startSec + appliedDelta);
      const nextDur = Math.max(MIN_DUR, endSec - nextStart);
      const nextOffset =
        ov.mediaKind === 'picture'
          ? prevOffset
          : Math.max(0, prevOffset + (nextStart - ov.startSec));
      return {
        ...ov,
        startSec: Number(nextStart.toFixed(3)),
        durationSec: Number(nextDur.toFixed(3)),
        ...(ov.mediaKind === 'picture' ? {} : { sourceOffsetSec: Number(nextOffset.toFixed(3)) }),
      };
    }
    const maxDurFromSource =
      ov.mediaKind !== 'picture' && typeof ov.sourceDurationSec === 'number' && ov.sourceDurationSec > 0
        ? Math.max(MIN_DUR, ov.sourceDurationSec - prevOffset)
        : Infinity;
    const nextDur = Math.max(MIN_DUR, Math.min(maxDurFromSource, ov.durationSec + deltaSec));
    return { ...ov, durationSec: Number(nextDur.toFixed(3)) };
  });
}

/**
 * Splits a V2/V3/Picture overlay clip at a timeline timestamp into two independently editable clips.
 */
export function splitOverlayClipAtTime(
  overlays: readonly BrollOverlayClip[],
  timeSec: number,
  nextId: string,
  targetClipId?: string
): { overlays: BrollOverlayClip[]; createdClipId: string | null } {
  const MIN_PART = 0.25;
  const idx = overlays.findIndex((ov) => {
    if (targetClipId && ov.id !== targetClipId) return false;
    return timeSec > ov.startSec + MIN_PART && timeSec < ov.startSec + ov.durationSec - MIN_PART;
  });
  if (idx < 0) return { overlays: [...overlays], createdClipId: null };

  const orig = overlays[idx];
  const cutOffset = Number((timeSec - orig.startSec).toFixed(3));
  const rightDur = Number((orig.durationSec - cutOffset).toFixed(3));
  if (cutOffset < MIN_PART || rightDur < MIN_PART) {
    return { overlays: [...overlays], createdClipId: null };
  }

  const baseName = orig.name.replace(/\s+\(Part \d+\)$/i, '');
  const prevSourceOffset = Math.max(0, orig.sourceOffsetSec ?? 0);
  const firstHalf: BrollOverlayClip = {
    ...orig,
    durationSec: cutOffset,
  };
  const secondHalf: BrollOverlayClip = {
    ...orig,
    id: nextId,
    name: `${baseName} (Part 2)`,
    startSec: Number(timeSec.toFixed(3)),
    durationSec: rightDur,
    sourceOffsetSec:
      orig.mediaKind === 'picture'
        ? prevSourceOffset
        : Number((prevSourceOffset + cutOffset).toFixed(3)),
  };

  const next = [...overlays];
  next.splice(idx, 1, firstHalf, secondHalf);
  return { overlays: next, createdClipId: secondHalf.id };
}

/**
 * Easy-Cut Q/W ripple trim on an overlay clip relative to the playhead.
 */
export function rippleTrimOverlayClipToPlayhead(
  overlays: readonly BrollOverlayClip[],
  clipId: string,
  playheadSec: number,
  side: 'left' | 'right'
): {
  overlays: BrollOverlayClip[];
  trimmedClipId: string | null;
  removedSec: number;
  newPlayheadSec: number;
} {
  const MIN_DUR = 0.25;
  const idx = overlays.findIndex((ov) => ov.id === clipId);
  if (idx < 0) {
    return { overlays: [...overlays], trimmedClipId: null, removedSec: 0, newPlayheadSec: playheadSec };
  }
  const orig = overlays[idx];
  const endSec = orig.startSec + orig.durationSec;
  if (playheadSec <= orig.startSec + 0.04 || playheadSec >= endSec - 0.04) {
    return { overlays: [...overlays], trimmedClipId: null, removedSec: 0, newPlayheadSec: playheadSec };
  }

  const next = [...overlays];
  if (side === 'left') {
    const cut = Number((playheadSec - orig.startSec).toFixed(3));
    const remain = Number((endSec - playheadSec).toFixed(3));
    if (remain < MIN_DUR) {
      return { overlays: [...overlays], trimmedClipId: null, removedSec: 0, newPlayheadSec: playheadSec };
    }
    const prevOffset = Math.max(0, orig.sourceOffsetSec ?? 0);
    next[idx] = {
      ...orig,
      startSec: Number(playheadSec.toFixed(3)),
      durationSec: remain,
      ...(orig.mediaKind === 'picture'
        ? {}
        : { sourceOffsetSec: Number((prevOffset + cut).toFixed(3)) }),
    };
    return { overlays: next, trimmedClipId: orig.id, removedSec: cut, newPlayheadSec: Number(playheadSec.toFixed(3)) };
  }

  const keep = Number((playheadSec - orig.startSec).toFixed(3));
  const removed = Number((endSec - playheadSec).toFixed(3));
  if (keep < MIN_DUR) {
    return { overlays: [...overlays], trimmedClipId: null, removedSec: 0, newPlayheadSec: playheadSec };
  }
  next[idx] = {
    ...orig,
    durationSec: keep,
  };
  return { overlays: next, trimmedClipId: orig.id, removedSec: removed, newPlayheadSec: Number(playheadSec.toFixed(3)) };
}

/**
 * Duplicates a V2/V3/Picture overlay clip immediately after the original on the same track.
 */
export function duplicateOverlayClip(
  overlays: readonly BrollOverlayClip[],
  clipId: string,
  nextId: string
): { overlays: BrollOverlayClip[]; createdClipId: string | null } {
  const idx = overlays.findIndex((ov) => ov.id === clipId);
  if (idx < 0) return { overlays: [...overlays], createdClipId: null };
  const orig = overlays[idx];
  const copy: BrollOverlayClip = {
    ...orig,
    id: nextId,
    name: `${orig.name} (Copy)`,
    startSec: Number((orig.startSec + orig.durationSec).toFixed(3)),
  };
  const next = [...overlays];
  next.splice(idx + 1, 0, copy);
  return { overlays: next, createdClipId: copy.id };
}

/**
 * Moves an Audio track clip (A2/A3...) horizontally along the timeline.
 */
export function moveAudioClip(
  audioClips: readonly AudioTrackClip[],
  clipId: string,
  nextStartSec: number,
  targetTrackId?: TimelineTrackId
): AudioTrackClip[] {
  const clampedStart = Number(Math.max(0, nextStartSec).toFixed(3));
  return audioClips.map((ac) =>
    ac.id === clipId
      ? {
          ...ac,
          startSec: clampedStart,
          trackId: targetTrackId ?? ac.trackId,
        }
      : ac
  );
}

/**
 * Trims an Audio track clip's in/out edges non-destructively (min 0.25s).
 * Dragging the left ('in') edge advances sourceOffsetSec so playback & export start at the exact cut point.
 */
export function trimAudioClip(
  audioClips: readonly AudioTrackClip[],
  clipId: string,
  edge: 'in' | 'out',
  deltaSec: number
): AudioTrackClip[] {
  const MIN_DUR = 0.25;
  return audioClips.map((ac) => {
    if (ac.id !== clipId) return ac;
    const prevOffset = Math.max(0, ac.sourceOffsetSec ?? 0);
    const sourceMax =
      typeof ac.sourceDurationSec === 'number' && Number.isFinite(ac.sourceDurationSec) && ac.sourceDurationSec > 0
        ? ac.sourceDurationSec
        : null;

    if (edge === 'in') {
      const endSec = ac.startSec + ac.durationSec;
      const minDelta = Math.max(-ac.startSec, -prevOffset);
      const maxDelta = ac.durationSec - MIN_DUR;
      const appliedDelta = Math.max(minDelta, Math.min(maxDelta, deltaSec));
      const nextStart = Number(Math.max(0, ac.startSec + appliedDelta).toFixed(3));
      const nextDur = Number(Math.max(MIN_DUR, endSec - nextStart).toFixed(3));
      const nextOffset = Number(Math.max(0, prevOffset + (nextStart - ac.startSec)).toFixed(3));
      return {
        ...ac,
        startSec: nextStart,
        durationSec: nextDur,
        sourceOffsetSec: nextOffset,
        fadeInSec: Math.min(ac.fadeInSec ?? 0, Number((nextDur * 0.45).toFixed(2))),
        fadeOutSec: Math.min(ac.fadeOutSec ?? 0, Number((nextDur * 0.45).toFixed(2))),
      };
    }

    const maxAllowedDur =
      sourceMax !== null ? Math.max(MIN_DUR, sourceMax - prevOffset) : Infinity;
    const nextDur = Number(
      Math.max(MIN_DUR, Math.min(maxAllowedDur, ac.durationSec + deltaSec)).toFixed(3)
    );
    return {
      ...ac,
      durationSec: nextDur,
      fadeInSec: Math.min(ac.fadeInSec ?? 0, Number((nextDur * 0.45).toFixed(2))),
      fadeOutSec: Math.min(ac.fadeOutSec ?? 0, Number((nextDur * 0.45).toFixed(2))),
    };
  });
}

/**
 * Splits an A2/A3+ audio clip at a timeline timestamp into two seamlessly continuous pieces.
 * The right piece advances its sourceOffsetSec so playback continues from the exact cut point.
 */
export function splitAudioClipAtTime(
  audioClips: readonly AudioTrackClip[],
  timeSec: number,
  nextId: string,
  targetClipId?: string
): { audioClips: AudioTrackClip[]; createdClipId: string | null } {
  const MIN_PART = 0.25;
  const idx = audioClips.findIndex((ac) => {
    if (targetClipId && ac.id !== targetClipId) return false;
    return timeSec > ac.startSec + MIN_PART && timeSec < ac.startSec + ac.durationSec - MIN_PART;
  });
  if (idx < 0) return { audioClips: [...audioClips], createdClipId: null };

  const orig = audioClips[idx];
  const cutOffset = Number((timeSec - orig.startSec).toFixed(3));
  const rightDur = Number((orig.durationSec - cutOffset).toFixed(3));
  if (cutOffset < MIN_PART || rightDur < MIN_PART) {
    return { audioClips: [...audioClips], createdClipId: null };
  }

  const prevSourceOffset = Math.max(0, orig.sourceOffsetSec ?? 0);
  const baseName = orig.name.replace(/\s+\(Part \d+\)$/i, '');
  const firstHalf: AudioTrackClip = {
    ...orig,
    durationSec: cutOffset,
    fadeInSec: Math.min(orig.fadeInSec ?? 0, Number((cutOffset * 0.45).toFixed(2))),
    fadeOutSec: 0,
  };
  const secondHalf: AudioTrackClip = {
    ...orig,
    id: nextId,
    name: `${baseName} (Part 2)`,
    startSec: Number(timeSec.toFixed(3)),
    durationSec: rightDur,
    sourceOffsetSec: Number((prevSourceOffset + cutOffset).toFixed(3)),
    fadeInSec: 0,
    fadeOutSec: Math.min(orig.fadeOutSec ?? 0, Number((rightDur * 0.45).toFixed(2))),
  };

  const next = [...audioClips];
  next.splice(idx, 1, firstHalf, secondHalf);
  return { audioClips: next, createdClipId: secondHalf.id };
}

/**
 * Easy-Cut Q/W ripple trim on an A2/A3+ audio clip relative to the playhead.
 * - 'left' (Q): trims everything before playhead (advancing sourceOffsetSec & startSec).
 * - 'right' (W): trims everything after playhead (shortening durationSec).
 */
export function rippleTrimAudioClipToPlayhead(
  audioClips: readonly AudioTrackClip[],
  clipId: string,
  playheadSec: number,
  side: 'left' | 'right'
): {
  audioClips: AudioTrackClip[];
  trimmedClipId: string | null;
  removedSec: number;
  newPlayheadSec: number;
} {
  const MIN_DUR = 0.25;
  const idx = audioClips.findIndex((ac) => ac.id === clipId);
  if (idx < 0) {
    return { audioClips: [...audioClips], trimmedClipId: null, removedSec: 0, newPlayheadSec: playheadSec };
  }
  const orig = audioClips[idx];
  const endSec = orig.startSec + orig.durationSec;
  if (playheadSec <= orig.startSec + 0.04 || playheadSec >= endSec - 0.04) {
    return { audioClips: [...audioClips], trimmedClipId: null, removedSec: 0, newPlayheadSec: playheadSec };
  }

  const next = [...audioClips];
  if (side === 'left') {
    const cut = Number((playheadSec - orig.startSec).toFixed(3));
    const remain = Number((endSec - playheadSec).toFixed(3));
    if (remain < MIN_DUR) {
      return { audioClips: [...audioClips], trimmedClipId: null, removedSec: 0, newPlayheadSec: playheadSec };
    }
    const prevOffset = Math.max(0, orig.sourceOffsetSec ?? 0);
    next[idx] = {
      ...orig,
      startSec: Number(playheadSec.toFixed(3)),
      durationSec: remain,
      sourceOffsetSec: Number((prevOffset + cut).toFixed(3)),
      fadeInSec: Math.min(orig.fadeInSec ?? 0, Number((remain * 0.45).toFixed(2))),
      fadeOutSec: Math.min(orig.fadeOutSec ?? 0, Number((remain * 0.45).toFixed(2))),
    };
    return {
      audioClips: next,
      trimmedClipId: orig.id,
      removedSec: cut,
      newPlayheadSec: Number(playheadSec.toFixed(3)),
    };
  }

  const keep = Number((playheadSec - orig.startSec).toFixed(3));
  const removed = Number((endSec - playheadSec).toFixed(3));
  if (keep < MIN_DUR) {
    return { audioClips: [...audioClips], trimmedClipId: null, removedSec: 0, newPlayheadSec: playheadSec };
  }
  next[idx] = {
    ...orig,
    durationSec: keep,
    fadeInSec: Math.min(orig.fadeInSec ?? 0, Number((keep * 0.45).toFixed(2))),
    fadeOutSec: Math.min(orig.fadeOutSec ?? 0, Number((keep * 0.45).toFixed(2))),
  };
  return {
    audioClips: next,
    trimmedClipId: orig.id,
    removedSec: removed,
    newPlayheadSec: Number(playheadSec.toFixed(3)),
  };
}

/**
 * Sets an explicit [sourceInSec .. sourceOutSec] cut range inside an audio file
 * so the user can directly extract any exact piece of an imported audio track.
 */
export function updateAudioClipSourceRange(
  audioClips: readonly AudioTrackClip[],
  clipId: string,
  sourceInSec: number,
  sourceOutSec: number
): AudioTrackClip[] {
  const MIN_DUR = 0.25;
  return audioClips.map((ac) => {
    if (ac.id !== clipId) return ac;
    const maxDur =
      typeof ac.sourceDurationSec === 'number' && Number.isFinite(ac.sourceDurationSec) && ac.sourceDurationSec > 0
        ? ac.sourceDurationSec
        : Math.max((ac.sourceOffsetSec ?? 0) + ac.durationSec, sourceOutSec);
    const clampedIn = Math.max(0, Math.min(Math.max(0, maxDur - MIN_DUR), sourceInSec));
    const clampedOut = Math.max(clampedIn + MIN_DUR, Math.min(maxDur, sourceOutSec));
    const nextDur = Number((clampedOut - clampedIn).toFixed(3));
    return {
      ...ac,
      sourceOffsetSec: Number(clampedIn.toFixed(3)),
      durationSec: nextDur,
      fadeInSec: Math.min(ac.fadeInSec ?? 0, Number((nextDur * 0.45).toFixed(2))),
      fadeOutSec: Math.min(ac.fadeOutSec ?? 0, Number((nextDur * 0.45).toFixed(2))),
    };
  });
}

/**
 * Duplicates an A2/A3+ audio clip immediately after the original on the same track.
 */
export function duplicateAudioClip(
  audioClips: readonly AudioTrackClip[],
  clipId: string,
  nextId: string
): { audioClips: AudioTrackClip[]; createdClipId: string | null } {
  const idx = audioClips.findIndex((ac) => ac.id === clipId);
  if (idx < 0) return { audioClips: [...audioClips], createdClipId: null };
  const orig = audioClips[idx];
  const copy: AudioTrackClip = {
    ...orig,
    id: nextId,
    name: `${orig.name} (Copy)`,
    startSec: Number((orig.startSec + orig.durationSec).toFixed(3)),
  };
  const next = [...audioClips];
  next.splice(idx + 1, 0, copy);
  return { audioClips: next, createdClipId: copy.id };
}

/**
 * Updates fade-in or fade-out duration on an A2/A3+ audio clip, clamped to 45% of its duration.
 */
export function updateAudioClipFade(
  audioClips: readonly AudioTrackClip[],
  clipId: string,
  edge: 'in' | 'out',
  seconds: number
): AudioTrackClip[] {
  return audioClips.map((ac) => {
    if (ac.id !== clipId) return ac;
    const maxFade = Number(Math.max(0, Math.min(8, ac.durationSec * 0.45)).toFixed(2));
    const safeSec = Number(Math.max(0, Math.min(maxFade, Number.isFinite(seconds) ? seconds : 0)).toFixed(2));
    return edge === 'in'
      ? { ...ac, fadeInSec: safeSec }
      : { ...ac, fadeOutSec: safeSec };
  });
}

/**
 * Moves a T1 Title clip horizontally along the timeline.
 */
export function moveTitleClip(
  titleClips: readonly TitleTrackClip[],
  clipId: string,
  nextStartSec: number
): TitleTrackClip[] {
  const clampedStart = Number(Math.max(0, nextStartSec).toFixed(3));
  return titleClips.map((tc) =>
    tc.id === clipId ? { ...tc, startSec: clampedStart } : tc
  );
}

/**
 * Trims a T1 Title clip's start or end edge non-destructively (min 0.25s).
 */
export function trimTitleClip(
  titleClips: readonly TitleTrackClip[],
  clipId: string,
  edge: 'in' | 'out',
  deltaSec: number
): TitleTrackClip[] {
  const MIN_DUR = 0.25;
  return titleClips.map((tc) => {
    if (tc.id !== clipId) return tc;
    if (edge === 'in') {
      const endSec = tc.startSec + tc.durationSec;
      const nextStart = Math.max(0, Math.min(endSec - MIN_DUR, tc.startSec + deltaSec));
      return {
        ...tc,
        startSec: Number(nextStart.toFixed(3)),
        durationSec: Number(Math.max(MIN_DUR, endSec - nextStart).toFixed(3)),
      };
    }
    const nextDur = Math.max(MIN_DUR, tc.durationSec + deltaSec);
    return { ...tc, durationSec: Number(nextDur.toFixed(3)) };
  });
}

/**
 * Splits a T1 Title clip at a timeline timestamp into two independently editable title blocks.
 */
export function splitTitleClipAtTime(
  titleClips: readonly TitleTrackClip[],
  timeSec: number,
  nextId: string,
  targetClipId?: string
): { titleClips: TitleTrackClip[]; createdClipId: string | null } {
  const MIN_PART = 0.25;
  const idx = titleClips.findIndex((tc) => {
    if (targetClipId && tc.id !== targetClipId) return false;
    return timeSec > tc.startSec + MIN_PART && timeSec < tc.startSec + tc.durationSec - MIN_PART;
  });
  if (idx < 0) return { titleClips: [...titleClips], createdClipId: null };

  const orig = titleClips[idx];
  const leftDur = Number((timeSec - orig.startSec).toFixed(3));
  const rightDur = Number((orig.durationSec - leftDur).toFixed(3));
  if (leftDur < MIN_PART || rightDur < MIN_PART) {
    return { titleClips: [...titleClips], createdClipId: null };
  }

  const baseHeadline = orig.headline.replace(/\s+\(Part \d+\)$/i, '');
  const firstHalf: TitleTrackClip = { ...orig, durationSec: leftDur };
  const secondHalf: TitleTrackClip = {
    ...orig,
    id: nextId,
    headline: `${baseHeadline} (Part 2)`,
    startSec: Number(timeSec.toFixed(3)),
    durationSec: rightDur,
  };
  const next = [...titleClips];
  next.splice(idx, 1, firstHalf, secondHalf);
  return { titleClips: next, createdClipId: secondHalf.id };
}

/**
 * Easy-Cut Q/W trim on a T1 Title clip relative to the playhead.
 */
export function rippleTrimTitleClipToPlayhead(
  titleClips: readonly TitleTrackClip[],
  clipId: string,
  playheadSec: number,
  side: 'left' | 'right'
): {
  titleClips: TitleTrackClip[];
  trimmedClipId: string | null;
  removedSec: number;
  newPlayheadSec: number;
} {
  const MIN_DUR = 0.25;
  const idx = titleClips.findIndex((tc) => tc.id === clipId);
  if (idx < 0) {
    return { titleClips: [...titleClips], trimmedClipId: null, removedSec: 0, newPlayheadSec: playheadSec };
  }
  const orig = titleClips[idx];
  const endSec = orig.startSec + orig.durationSec;
  if (playheadSec <= orig.startSec + 0.04 || playheadSec >= endSec - 0.04) {
    return { titleClips: [...titleClips], trimmedClipId: null, removedSec: 0, newPlayheadSec: playheadSec };
  }
  const next = [...titleClips];
  if (side === 'left') {
    const remain = Number((endSec - playheadSec).toFixed(3));
    if (remain < MIN_DUR) {
      return { titleClips: [...titleClips], trimmedClipId: null, removedSec: 0, newPlayheadSec: playheadSec };
    }
    const cut = Number((playheadSec - orig.startSec).toFixed(3));
    next[idx] = { ...orig, startSec: Number(playheadSec.toFixed(3)), durationSec: remain };
    return { titleClips: next, trimmedClipId: orig.id, removedSec: cut, newPlayheadSec: Number(playheadSec.toFixed(3)) };
  }
  const keep = Number((playheadSec - orig.startSec).toFixed(3));
  if (keep < MIN_DUR) {
    return { titleClips: [...titleClips], trimmedClipId: null, removedSec: 0, newPlayheadSec: playheadSec };
  }
  const removed = Number((endSec - playheadSec).toFixed(3));
  next[idx] = { ...orig, durationSec: keep };
  return { titleClips: next, trimmedClipId: orig.id, removedSec: removed, newPlayheadSec: Number(playheadSec.toFixed(3)) };
}

/**
 * Duplicates a T1 Title clip immediately after the original.
 */
export function duplicateTitleClip(
  titleClips: readonly TitleTrackClip[],
  clipId: string,
  nextId: string
): { titleClips: TitleTrackClip[]; createdClipId: string | null } {
  const idx = titleClips.findIndex((tc) => tc.id === clipId);
  if (idx < 0) return { titleClips: [...titleClips], createdClipId: null };
  const orig = titleClips[idx];
  const copy: TitleTrackClip = {
    ...orig,
    id: nextId,
    headline: `${orig.headline} (Copy)`,
    startSec: Number((orig.startSec + orig.durationSec).toFixed(3)),
  };
  const next = [...titleClips];
  next.splice(idx + 1, 0, copy);
  return { titleClips: next, createdClipId: copy.id };
}

/**
 * Resolves the topmost visible T1 Title clip active at timeSec.
 */
export function resolveActiveTitleClipAtTime(
  titleClips: readonly TitleTrackClip[],
  timeSec: number
): TitleTrackClip | null {
  for (let i = titleClips.length - 1; i >= 0; i -= 1) {
    const tc = titleClips[i];
    if (tc.hidden) continue;
    if (timeSec >= tc.startSec && timeSec <= tc.startSec + tc.durationSec) {
      return tc;
    }
  }
  return null;
}

/**
 * Resolves the topmost active V2 B-Roll / Picture-in-Picture overlay at timeSec.
 */
export function resolveActiveOverlayAtTime(
  overlays: readonly BrollOverlayClip[],
  timeSec: number
): { clip: BrollOverlayClip; localTimeSec: number } | null {
  for (let i = overlays.length - 1; i >= 0; i -= 1) {
    const ov = overlays[i];
    if (timeSec >= ov.startSec && timeSec <= ov.startSec + ov.durationSec) {
      return {
        clip: ov,
        localTimeSec: Math.max(0, timeSec - ov.startSec),
      };
    }
  }
  return null;
}

/**
 * Resolves ALL visible active Video/Picture overlay layers across V2, V3, P1, P2...
 * ordered bottom-to-top in Premiere Pro CC compositing order (lower track index in list = higher on screen).
 */
export function resolveActiveVisualLayersAtTime(
  tracks: readonly TimelineTrackState[],
  overlays: readonly BrollOverlayClip[],
  timeSec: number
): Array<{ track: TimelineTrackState; clip: BrollOverlayClip; localTimeSec: number }> {
  const overlayTracks = tracks.filter((t) => {
    const k = inferTrackKind(t);
    return (k === 'video' || k === 'picture') && t.id !== 'v1' && t.visible;
  });

  // In `tracks`, top-most visual track is index 0, so iterate in reverse (bottom -> top)
  const layers: Array<{ track: TimelineTrackState; clip: BrollOverlayClip; localTimeSec: number }> = [];
  for (let i = overlayTracks.length - 1; i >= 0; i -= 1) {
    const track = overlayTracks[i];
    const onTrack = overlays.filter((ov) => (ov.trackId ?? 'v2') === track.id);
    const active = resolveActiveOverlayAtTime(onTrack, timeSec);
    if (active) {
      layers.push({ track, clip: active.clip, localTimeSec: active.localTimeSec });
    }
  }
  return layers;
}

/**
 * Computes destination rectangle on the Program Monitor canvas for a V2/V3/Picture overlay layout.
 */
export function computeOverlayRect(
  layout: BrollOverlayLayout,
  canvasW: number,
  canvasH: number,
  scalePct: number,
  freeBox?: { xPct?: number; yPct?: number; widthPct?: number; heightPct?: number }
): { x: number; y: number; w: number; h: number } {
  if (
    layout === 'free' &&
    freeBox &&
    typeof freeBox.widthPct === 'number' &&
    typeof freeBox.heightPct === 'number'
  ) {
    const xPct = typeof freeBox.xPct === 'number' ? freeBox.xPct : 25;
    const yPct = typeof freeBox.yPct === 'number' ? freeBox.yPct : 25;
    const wPct = Math.max(8, Math.min(180, freeBox.widthPct));
    const hPct = Math.max(8, Math.min(180, freeBox.heightPct));
    return {
      x: Math.round((xPct / 100) * canvasW),
      y: Math.round((yPct / 100) * canvasH),
      w: Math.max(16, Math.round((wPct / 100) * canvasW)),
      h: Math.max(16, Math.round((hPct / 100) * canvasH)),
    };
  }

  const s = Math.max(0.12, Math.min(1.0, scalePct / 100));
  const pad = Math.round(Math.min(canvasW, canvasH) * 0.04);
  const pipW = Math.round(canvasW * s);
  const pipH = Math.round(canvasH * s);

  switch (layout) {
    case 'pip-tl':
      return { x: pad, y: pad, w: pipW, h: pipH };
    case 'pip-tr':
      return { x: canvasW - pipW - pad, y: pad, w: pipW, h: pipH };
    case 'pip-bl':
      return { x: pad, y: canvasH - pipH - pad, w: pipW, h: pipH };
    case 'pip-br':
      return { x: canvasW - pipW - pad, y: canvasH - pipH - pad, w: pipW, h: pipH };
    case 'split-left':
      return { x: 0, y: 0, w: Math.round(canvasW * 0.5), h: canvasH };
    case 'split-right':
      return { x: Math.round(canvasW * 0.5), y: 0, w: Math.round(canvasW * 0.5), h: canvasH };
    case 'full-fit':
    case 'full-blend':
    default:
      return { x: 0, y: 0, w: canvasW, h: canvasH };
  }
}

/**
 * Resolves a BrollOverlayClip's current canvas box in normalized percentages (0..100).
 * Used to initialize direct on-canvas drag/resize handles smoothly from any preset layout.
 */
export function resolveOverlayBoxPct(
  clip: Pick<BrollOverlayClip, 'layout' | 'scalePct' | 'xPct' | 'yPct' | 'widthPct' | 'heightPct'>
): NormalizedCanvasBoxPct {
  if (
    clip.layout === 'free' &&
    typeof clip.xPct === 'number' &&
    typeof clip.yPct === 'number' &&
    typeof clip.widthPct === 'number' &&
    typeof clip.heightPct === 'number'
  ) {
    return {
      xPct: clip.xPct,
      yPct: clip.yPct,
      wPct: clip.widthPct,
      hPct: clip.heightPct,
    };
  }
  const rect = computeOverlayRect(clip.layout, 1000, 1000, clip.scalePct);
  return {
    xPct: Number((rect.x / 10).toFixed(2)),
    yPct: Number((rect.y / 10).toFixed(2)),
    wPct: Number((rect.w / 10).toFixed(2)),
    hPct: Number((rect.h / 10).toFixed(2)),
  };
}

/**
 * Resolves a V1 VideoClipItem's independent free frame box in normalized canvas percentages.
 * Defaults to full-frame (0, 0, 100, 100).
 */
export function computeClipFrameRectPct(
  clip: Pick<VideoClipItem, 'frameXPct' | 'frameYPct' | 'frameWidthPct' | 'frameHeightPct'> | null | undefined
): NormalizedCanvasBoxPct {
  if (!clip) return { xPct: 0, yPct: 0, wPct: 100, hPct: 100 };
  const wPct = typeof clip.frameWidthPct === 'number' ? Math.max(8, Math.min(200, clip.frameWidthPct)) : 100;
  const hPct = typeof clip.frameHeightPct === 'number' ? Math.max(8, Math.min(200, clip.frameHeightPct)) : 100;
  const xPct = typeof clip.frameXPct === 'number' ? Math.max(-80, Math.min(95, clip.frameXPct)) : (100 - wPct) / 2;
  const yPct = typeof clip.frameYPct === 'number' ? Math.max(-80, Math.min(95, clip.frameYPct)) : (100 - hPct) / 2;
  return {
    xPct: Number(xPct.toFixed(2)),
    yPct: Number(yPct.toFixed(2)),
    wPct: Number(wPct.toFixed(2)),
    hPct: Number(hPct.toFixed(2)),
  };
}

export function isClipFrameCustomTransformed(
  clip: Pick<VideoClipItem, 'frameXPct' | 'frameYPct' | 'frameWidthPct' | 'frameHeightPct'> | null | undefined
): boolean {
  if (!clip) return false;
  const box = computeClipFrameRectPct(clip);
  return (
    Math.abs(box.xPct) > 0.05 ||
    Math.abs(box.yPct) > 0.05 ||
    Math.abs(box.wPct - 100) > 0.05 ||
    Math.abs(box.hPct - 100) > 0.05
  );
}

/**
 * Pure interactive box move/resize math (Premiere Pro Motion / Free Transform).
 * Supports free movement, 8-handle resizing, optional aspect lock on corners, and center snap guides.
 */
export function applyInteractiveBoxDrag(
  startBox: NormalizedCanvasBoxPct,
  handle: InteractiveBoxHandle,
  deltaXPct: number,
  deltaYPct: number,
  options?: { lockAspect?: boolean; minSizePct?: number; maxSizePct?: number; snapCenterTolerancePct?: number }
): { box: NormalizedCanvasBoxPct; snappedCenterX: boolean; snappedCenterY: boolean } {
  const minSize = options?.minSizePct ?? 8;
  const maxSize = options?.maxSizePct ?? 180;
  const snapTol = options?.snapCenterTolerancePct ?? 1.4;
  const lockAspect = options?.lockAspect ?? false;

  let x = startBox.xPct;
  let y = startBox.yPct;
  let w = startBox.wPct;
  let h = startBox.hPct;
  let snappedCenterX = false;
  let snappedCenterY = false;

  if (handle === 'move') {
    x = Math.max(-80, Math.min(95, startBox.xPct + deltaXPct));
    y = Math.max(-80, Math.min(95, startBox.yPct + deltaYPct));
    const cx = x + w / 2;
    const cy = y + h / 2;
    if (Math.abs(cx - 50) <= snapTol) {
      x = 50 - w / 2;
      snappedCenterX = true;
    }
    if (Math.abs(cy - 50) <= snapTol) {
      y = 50 - h / 2;
      snappedCenterY = true;
    }
  } else {
    const right = startBox.xPct + startBox.wPct;
    const bottom = startBox.yPct + startBox.hPct;
    const aspect = startBox.wPct / Math.max(1, startBox.hPct);
    const isCorner = handle === 'nw' || handle === 'ne' || handle === 'se' || handle === 'sw';

    if (handle.includes('e')) {
      w = Math.max(minSize, Math.min(maxSize, startBox.wPct + deltaXPct));
    }
    if (handle.includes('w')) {
      const nextW = Math.max(minSize, Math.min(maxSize, startBox.wPct - deltaXPct));
      x = right - nextW;
      w = nextW;
    }
    if (handle.includes('s')) {
      h = Math.max(minSize, Math.min(maxSize, startBox.hPct + deltaYPct));
    }
    if (handle.includes('n')) {
      const nextH = Math.max(minSize, Math.min(maxSize, startBox.hPct - deltaYPct));
      y = bottom - nextH;
      h = nextH;
    }

    if (lockAspect && isCorner) {
      const scaleFromW = w / Math.max(1, startBox.wPct);
      const scaleFromH = h / Math.max(1, startBox.hPct);
      const chosenScale = Math.abs(scaleFromW - 1) >= Math.abs(scaleFromH - 1) ? scaleFromW : scaleFromH;
      const lockedW = Math.max(minSize, Math.min(maxSize, startBox.wPct * chosenScale));
      const lockedH = Math.max(minSize, Math.min(maxSize, lockedW / Math.max(0.1, aspect)));
      if (handle.includes('w')) x = right - lockedW;
      if (handle.includes('n')) y = bottom - lockedH;
      w = lockedW;
      h = lockedH;
    }
  }

  return {
    box: {
      xPct: Number(x.toFixed(2)),
      yPct: Number(y.toFixed(2)),
      wPct: Number(w.toFixed(2)),
      hPct: Number(h.toFixed(2)),
    },
    snappedCenterX,
    snappedCenterY,
  };
}

/**
 * Generates deterministic, musical-looking waveform bar heights (0.14..1.0) for Audio tracks.
 */
export function buildDeterministicWaveformBars(seedKey: string, barCount = 96): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i += 1) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const count = Math.max(8, Math.min(240, barCount));
  const bars: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const phase = (i / count) * Math.PI * 6;
    hash = Math.imul(hash ^ (i + 31), 1664525) + 1013904223;
    const rand = ((hash >>> 0) % 1000) / 1000;
    const env = 0.45 + 0.32 * Math.abs(Math.sin(phase)) + 0.23 * rand;
    bars.push(Number(Math.max(0.14, Math.min(1, env)).toFixed(3)));
  }
  return bars;
}

/**
 * Exports timeline markers as clean YouTube / Podcast chapter timestamps.
 */
export function exportMarkersAsChaptersText(markers: readonly TimelineMarker[]): string {
  const sorted = [...markers].sort((a, b) => a.timeSec - b.timeSec);
  if (sorted.length === 0) {
    return '00:00 Intro\n';
  }
  const lines = sorted.map((m) => {
    const mins = Math.floor(m.timeSec / 60);
    const secs = Math.floor(m.timeSec % 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} ${m.label}`;
  });
  if (sorted[0].timeSec > 0.5) {
    lines.unshift('00:00 Intro');
  }
  return `${lines.join('\n')}\n`;
}

/**
 * Calculates total duration across V1 clips, V2/V3/Picture overlays, and A2/A3 audio clips.
 */
export function computeSequenceTotalDurationSec(
  clips: readonly VideoClipItem[],
  overlays: readonly BrollOverlayClip[],
  audioClips: readonly AudioTrackClip[] = []
): number {
  const v1Total = clips.reduce((acc, c) => acc + computeClipEffectiveDurationSec(c), 0);
  const v2Max = overlays.reduce((acc, o) => Math.max(acc, o.startSec + o.durationSec), 0);
  const aMax = audioClips.reduce((acc, a) => Math.max(acc, a.startSec + a.durationSec), 0);
  return Number(Math.max(0.5, v1Total, v2Max, aMax).toFixed(3));
}

// ============================================================================
// PRO TIMELINE ZOOM, DENSITY, MAGNETIC RIPPLE & AUDIO CROSSFADE HELPERS
// ============================================================================

export interface CursorAnchoredZoomInput {
  currentZoomPct: number;
  /** Positive = zoom out, Negative = zoom in (standard WheelEvent.deltaY convention) */
  wheelDeltaY: number;
  /** Cursor X offset inside the scrollable track viewport (excluding sticky left header) */
  cursorXInLanePx: number;
  /** Current horizontal scrollLeft of the timeline viewport */
  scrollLeftPx: number;
  /** Visible lane width (viewportWidth - trackHeaderPx) */
  laneViewportWidthPx: number;
  minZoomPct?: number;
  maxZoomPct?: number;
}

export interface CursorAnchoredZoomResult {
  nextZoomPct: number;
  nextScrollLeftPx: number;
  changed: boolean;
}

/**
 * Computes smooth multiplicative scroll-wheel zoom anchored directly beneath the mouse cursor,
 * keeping the exact timeline second under the pointer stationary without horizontal jumping.
 */
export function computeCursorAnchoredZoom(
  input: CursorAnchoredZoomInput
): CursorAnchoredZoomResult {
  const minZoom = input.minZoomPct ?? TIMELINE_MIN_ZOOM_PCT;
  const maxZoom = input.maxZoomPct ?? TIMELINE_MAX_ZOOM_PCT;
  const currentZoom = Math.max(minZoom, Math.min(maxZoom, input.currentZoomPct || 100));
  if (!Number.isFinite(input.wheelDeltaY) || Math.abs(input.wheelDeltaY) < 0.01) {
    return {
      nextZoomPct: currentZoom,
      nextScrollLeftPx: Math.max(0, input.scrollLeftPx),
      changed: false,
    };
  }

  const stepFactor = Math.abs(input.wheelDeltaY) > 60 ? 1.22 : 1.14;
  const rawNext = input.wheelDeltaY < 0 ? currentZoom * stepFactor : currentZoom / stepFactor;
  const rounded = Math.round(rawNext / 5) * 5;
  const nextZoomPct = Math.max(
    minZoom,
    Math.min(
      maxZoom,
      rounded === currentZoom
        ? input.wheelDeltaY < 0
          ? currentZoom + 5
          : currentZoom - 5
        : rounded
    )
  );

  if (nextZoomPct === currentZoom) {
    return {
      nextZoomPct: currentZoom,
      nextScrollLeftPx: Math.max(0, input.scrollLeftPx),
      changed: false,
    };
  }

  const laneW = Math.max(120, input.laneViewportWidthPx);
  const clampedCursorX = Math.max(0, Math.min(laneW, input.cursorXInLanePx));
  const oldContentW = laneW * Math.max(1, currentZoom / 100);
  const newContentW = laneW * Math.max(1, nextZoomPct / 100);
  const anchorRatio = Math.max(
    0,
    Math.min(1, (Math.max(0, input.scrollLeftPx) + clampedCursorX) / Math.max(1, oldContentW))
  );
  const maxScroll = Math.max(0, newContentW - laneW);
  const nextScrollLeftPx = Number(
    Math.max(0, Math.min(maxScroll, anchorRatio * newContentW - clampedCursorX)).toFixed(1)
  );

  return {
    nextZoomPct,
    nextScrollLeftPx,
    changed: true,
  };
}

/**
 * Returns default per-track row height in px for Compact, Normal, or Tall workstation density.
 */
export function getDefaultTrackRowHeightPx(
  track: TimelineTrackState,
  density: TimelineTrackDensity
): number {
  const kind = track.kind ?? inferTrackKind(track);
  const isV1 = track.id === 'v1';
  const isA1 = track.id === 'a1';
  if (density === 'compact') {
    if (isV1) return 52;
    if (isA1) return 38;
    if (kind === 'title') return 28;
    return 32;
  }
  if (density === 'tall') {
    if (isV1) return 90;
    if (isA1) return 68;
    if (kind === 'title') return 38;
    if (kind === 'audio') return 54;
    return 52;
  }
  // Normal (high-visibility default)
  if (isV1) return 70;
  if (isA1) return 52;
  if (kind === 'title') return 32;
  if (kind === 'audio') return 42;
  return 40;
}

export interface RippleTrimResult {
  clips: VideoClipItem[];
  trimmedClipId: string | null;
  newPlayheadSec: number;
  removedSec: number;
}

/**
 * One-click Magnetic Ripple Trim (`Q` = Trim Start to Playhead, `W` = Trim End to Playhead).
 * Cuts away the unwanted side of the active clip at the playhead and immediately
 * magnetically attaches the remaining clip flush to the previous clip (zero gap!).
 */
export function rippleTrimClipToPlayhead(
  clips: readonly VideoClipItem[],
  playheadSec: number,
  side: 'left' | 'right'
): RippleTrimResult {
  const active = resolveActiveClipAtTimelineTime(clips, playheadSec);
  if (!active) {
    return { clips: [...clips], trimmedClipId: null, newPlayheadSec: playheadSec, removedSec: 0 };
  }

  const { slot, sourceTimeSec } = active;
  const clip = slot.clip;
  const minRemainSec = 0.25;

  if (side === 'left') {
    // Cut everything before playhead inside this clip & magnetically attach to the previous clip
    if (clip.reversed) {
      const nextEnd = Number(Math.max(clip.trimStartSec + minRemainSec, sourceTimeSec).toFixed(3));
      const removed = Math.max(0, (clip.trimEndSec - nextEnd) / Math.max(0.25, clip.speed));
      if (removed < 0.05) {
        return { clips: [...clips], trimmedClipId: null, newPlayheadSec: playheadSec, removedSec: 0 };
      }
      const next = clips.map((c) => (c.id === clip.id ? { ...c, trimEndSec: nextEnd } : c));
      return {
        clips: next,
        trimmedClipId: clip.id,
        newPlayheadSec: slot.timelineStartSec,
        removedSec: Number(removed.toFixed(3)),
      };
    }

    const nextStart = Number(Math.min(clip.trimEndSec - minRemainSec, sourceTimeSec).toFixed(3));
    const removed = Math.max(0, (nextStart - clip.trimStartSec) / Math.max(0.25, clip.speed));
    if (removed < 0.05) {
      return { clips: [...clips], trimmedClipId: null, newPlayheadSec: playheadSec, removedSec: 0 };
    }
    const next = clips.map((c) => (c.id === clip.id ? { ...c, trimStartSec: nextStart } : c));
    return {
      clips: next,
      trimmedClipId: clip.id,
      newPlayheadSec: slot.timelineStartSec,
      removedSec: Number(removed.toFixed(3)),
    };
  }

  // side === 'right' (W): trim tail back to playhead & magnetically pull all following clips left
  if (clip.reversed) {
    const nextStart = Number(Math.min(clip.trimEndSec - minRemainSec, sourceTimeSec).toFixed(3));
    const removed = Math.max(0, (nextStart - clip.trimStartSec) / Math.max(0.25, clip.speed));
    if (removed < 0.05) {
      return { clips: [...clips], trimmedClipId: null, newPlayheadSec: playheadSec, removedSec: 0 };
    }
    const next = clips.map((c) => (c.id === clip.id ? { ...c, trimStartSec: nextStart } : c));
    const nextSlots = buildTimelineLayout(next);
    const updatedSlot = nextSlots[slot.index];
    return {
      clips: next,
      trimmedClipId: clip.id,
      newPlayheadSec: updatedSlot ? updatedSlot.timelineEndSec : playheadSec,
      removedSec: Number(removed.toFixed(3)),
    };
  }

  const nextEnd = Number(Math.max(clip.trimStartSec + minRemainSec, sourceTimeSec).toFixed(3));
  const removed = Math.max(0, (clip.trimEndSec - nextEnd) / Math.max(0.25, clip.speed));
  if (removed < 0.05) {
    return { clips: [...clips], trimmedClipId: null, newPlayheadSec: playheadSec, removedSec: 0 };
  }
  const next = clips.map((c) => (c.id === clip.id ? { ...c, trimEndSec: nextEnd } : c));
  const nextSlots = buildTimelineLayout(next);
  const updatedSlot = nextSlots[slot.index];
  return {
    clips: next,
    trimmedClipId: clip.id,
    newPlayheadSec: updatedSlot ? updatedSlot.timelineEndSec : playheadSec,
    removedSec: Number(removed.toFixed(3)),
  };
}

/**
 * Extracts (removes) a marked [inSec .. outSec] range from V1 clips and magnetically
 * attaches the remaining right-side footage flush against the left-side cut (zero gap).
 */
export function magneticExtractRange(
  clips: readonly VideoClipItem[],
  inSec: number,
  outSec: number,
  splitIdFactory: () => string
): { clips: VideoClipItem[]; extractedSec: number } {
  const start = Math.max(0, Math.min(inSec, outSec));
  const end = Math.max(start, Math.max(inSec, outSec));
  if (end - start < 0.15 || clips.length === 0) {
    return { clips: [...clips], extractedSec: 0 };
  }

  const slots = buildTimelineLayout(clips);
  const result: VideoClipItem[] = [];

  for (const slot of slots) {
    const c = slot.clip;
    const speed = Math.max(0.25, Math.min(8, c.speed || 1));

    // Completely outside range -> keep untouched
    if (slot.timelineEndSec <= start + 0.005 || slot.timelineStartSec >= end - 0.005) {
      result.push(c);
      continue;
    }

    // Completely inside range -> drop
    if (slot.timelineStartSec >= start - 0.005 && slot.timelineEndSec <= end + 0.005) {
      continue;
    }

    const leftKeepDur = Math.max(0, start - slot.timelineStartSec);
    const rightKeepDur = Math.max(0, slot.timelineEndSec - end);

    if (leftKeepDur >= 0.2) {
      const leftSpanSrc = leftKeepDur * speed;
      result.push(
        c.reversed
          ? { ...c, trimStartSec: Number(Math.max(c.trimStartSec, c.trimEndSec - leftSpanSrc).toFixed(3)) }
          : { ...c, trimEndSec: Number(Math.min(c.trimEndSec, c.trimStartSec + leftSpanSrc).toFixed(3)) }
      );
    }

    if (rightKeepDur >= 0.2) {
      const rightOffsetSrc = (end - slot.timelineStartSec) * speed;
      const rightClip: VideoClipItem = c.reversed
        ? {
            ...c,
            id: leftKeepDur >= 0.2 ? splitIdFactory() : c.id,
            trimEndSec: Number(Math.max(c.trimStartSec + 0.2, c.trimEndSec - rightOffsetSrc).toFixed(3)),
            transitionInId: 'tr-cut',
            transitionDurationSec: 0,
          }
        : {
            ...c,
            id: leftKeepDur >= 0.2 ? splitIdFactory() : c.id,
            trimStartSec: Number(Math.min(c.trimEndSec - 0.2, c.trimStartSec + rightOffsetSrc).toFixed(3)),
            transitionInId: 'tr-cut',
            transitionDurationSec: 0,
          };
      result.push(rightClip);
    }
  }

  // Ensure new first clip never holds an orphaned cut transition
  const normalized = result.map((c, idx) =>
    idx === 0 && c.transitionInId !== 'tr-cut'
      ? { ...c, transitionInId: 'tr-cut', transitionDurationSec: 0 }
      : c
  );

  return {
    clips: normalized,
    extractedSec: Number((end - start).toFixed(3)),
  };
}

/**
 * Magnetically closes empty timeline gaps on positioned overlay (V2/V3/P1) or extra audio (A2/A3) tracks
 * so every clip attaches seamlessly end-to-end against its preceding clip.
 */
export function magneticCloseTrackGaps<
  T extends { id: string; trackId?: string; startSec: number; durationSec: number },
>(items: readonly T[], trackId?: string, anchorFirstToZero = false): T[] {
  const byTrack = new Map<string, T[]>();
  for (const item of items) {
    const tid = item.trackId ?? '__default__';
    if (trackId && tid !== trackId) continue;
    const list = byTrack.get(tid) ?? [];
    list.push(item);
    byTrack.set(tid, list);
  }

  const updatedById = new Map<string, number>();
  for (const [, list] of byTrack.entries()) {
    const sorted = [...list].sort((a, b) => a.startSec - b.startSec);
    if (sorted.length === 0) continue;
    let cursor = anchorFirstToZero ? 0 : Math.max(0, sorted[0].startSec);
    for (const item of sorted) {
      updatedById.set(item.id, Number(cursor.toFixed(3)));
      cursor += Math.max(0.2, item.durationSec);
    }
  }

  return items.map((item) => {
    const nextStart = updatedById.get(item.id);
    return nextStart !== undefined ? { ...item, startSec: nextStart } : item;
  });
}

/**
 * Removes a positioned overlay or audio clip and — when Magnetic Ripple is enabled —
 * immediately pulls subsequent clips on the same track left to attach cleanly to the previous clip.
 */
export function removePositionedWithMagneticRipple<
  T extends { id: string; trackId?: string; startSec: number; durationSec: number },
>(items: readonly T[], itemId: string, magneticRippleEnabled: boolean): T[] {
  const target = items.find((i) => i.id === itemId);
  if (!target) return [...items];
  const remaining = items.filter((i) => i.id !== itemId);
  if (!magneticRippleEnabled) return remaining;

  const targetTrack = target.trackId ?? '__default__';
  const shiftSec = Math.max(0, target.durationSec);
  return remaining.map((item) => {
    if ((item.trackId ?? '__default__') !== targetTrack) return item;
    if (item.startSec >= target.startSec - 0.005) {
      return {
        ...item,
        startSec: Number(Math.max(0, item.startSec - shiftSec).toFixed(3)),
      };
    }
    return item;
  });
}

/**
 * Magnetically snaps a moved overlay/audio clip to the end of the previous clip,
 * start of the next clip, or any global snap target, returning the active snap guide line timestamp.
 */
export function magneticSnapPositionedStart<
  T extends { id: string; trackId?: string; startSec: number; durationSec: number },
>(
  items: readonly T[],
  movingId: string,
  rawStartSec: number,
  durationSec: number,
  targetTrackId: string,
  globalTargets: readonly number[],
  snapEnabled: boolean,
  thresholdSec = 0.22
): { snappedSec: number; snapGuideSec: number | null } {
  const safeRaw = Math.max(0, rawStartSec);
  if (!snapEnabled) {
    return { snappedSec: Number(safeRaw.toFixed(2)), snapGuideSec: null };
  }

  const edgeTargets = new Set<number>(globalTargets);
  for (const other of items) {
    if (other.id === movingId) continue;
    if ((other.trackId ?? 'v2') !== targetTrackId) continue;
    edgeTargets.add(Number(other.startSec.toFixed(3)));
    edgeTargets.add(Number((other.startSec + other.durationSec).toFixed(3)));
  }

  let bestStart = safeRaw;
  let bestGuide: number | null = null;
  let bestDist = thresholdSec + 1e-6;

  for (const t of edgeTargets) {
    // Snap clip head to target (e.g. magnetic attach to previous clip tail!)
    const headDist = Math.abs(safeRaw - t);
    if (headDist <= bestDist) {
      bestDist = headDist;
      bestStart = t;
      bestGuide = t;
    }
    // Snap clip tail to target
    const tailDist = Math.abs(safeRaw + durationSec - t);
    if (tailDist <= bestDist && t - durationSec >= 0) {
      bestDist = tailDist;
      bestStart = Math.max(0, t - durationSec);
      bestGuide = t;
    }
  }

  return {
    snappedSec: Number(Math.max(0, bestStart).toFixed(3)),
    snapGuideSec: bestGuide !== null ? Number(bestGuide.toFixed(3)) : null,
  };
}

/**
 * Inserts a 2-second slow-hold / freeze-frame clip at the current playhead and magnetically
 * shifts the trailing portion right with zero gaps.
 */
export function createFreezeFrameAtPlayhead(
  clips: readonly VideoClipItem[],
  playheadSec: number,
  freezeClipId: string,
  tailClipId: string,
  holdDurationSec = 2.0
): { clips: VideoClipItem[]; createdClipId: string | null } {
  const active = resolveActiveClipAtTimelineTime(clips, playheadSec);
  if (!active) return { clips: [...clips], createdClipId: null };

  const { slot, sourceTimeSec } = active;
  const clip = slot.clip;
  const minSlice = 0.25;
  const freezeSpanSrc = Math.min(
    Math.max(0.25, holdDurationSec * 0.25),
    Math.max(0.25, clip.trimEndSec - clip.trimStartSec)
  );
  const freezeStart = Number(
    Math.max(clip.trimStartSec, Math.min(clip.trimEndSec - freezeSpanSrc, sourceTimeSec)).toFixed(3)
  );
  const freezeEnd = Number(Math.min(clip.trimEndSec, freezeStart + freezeSpanSrc).toFixed(3));

  const freezeClip: VideoClipItem = {
    ...clip,
    id: freezeClipId,
    name: `${clip.name.replace(/\s+\(Hold\)$/i, '')} (Hold)`,
    trimStartSec: freezeStart,
    trimEndSec: freezeEnd,
    speed: 0.25,
    reversed: false,
    muted: true,
    transitionInId: 'tr-cut',
    transitionDurationSec: 0,
    colorTag: '#f59e0b',
  };

  const pieces: VideoClipItem[] = [];
  if (sourceTimeSec - clip.trimStartSec >= minSlice) {
    pieces.push({ ...clip, trimEndSec: Number(sourceTimeSec.toFixed(3)) });
  }
  pieces.push(freezeClip);
  if (clip.trimEndSec - sourceTimeSec >= minSlice) {
    pieces.push({
      ...clip,
      id: tailClipId,
      name: `${clip.name.replace(/\s+\(Part \d+\)$/i, '')} (Part 2)`,
      trimStartSec: Number(sourceTimeSec.toFixed(3)),
      transitionInId: 'tr-cut',
      transitionDurationSec: 0,
    });
  }

  const next = [...clips];
  next.splice(slot.index, 1, ...pieces);
  return { clips: next, createdClipId: freezeClip.id };
}

/**
 * Sets or clears an independent per-cut Audio Crossfade on a target clip's incoming seam.
 */
export function applyAudioCrossfadeToClip(
  clips: readonly VideoClipItem[],
  clipId: string,
  audioCrossfadeId: AudioCrossfadeType,
  durationSec = 0.6
): VideoClipItem[] {
  const safeDur =
    audioCrossfadeId === 'none'
      ? 0
      : Number(Math.max(0.1, Math.min(4.0, durationSec)).toFixed(2));
  return clips.map((c, idx) => {
    if (c.id !== clipId || idx === 0) return c;
    return {
      ...c,
      audioCrossfadeId,
      audioCrossfadeDurationSec: safeDur,
    };
  });
}

/**
 * Applies an Audio Crossfade uniformly to every cut between consecutive clips in the sequence.
 */
export function applyAudioCrossfadeToAllCuts(
  clips: readonly VideoClipItem[],
  audioCrossfadeId: AudioCrossfadeType,
  durationSec = 0.6
): VideoClipItem[] {
  const safeDur =
    audioCrossfadeId === 'none'
      ? 0
      : Number(Math.max(0.1, Math.min(4.0, durationSec)).toFixed(2));
  return clips.map((c, idx) =>
    idx === 0
      ? c
      : {
          ...c,
          audioCrossfadeId,
          audioCrossfadeDurationSec: safeDur,
        }
  );
}

/**
 * Updates the visual color tag of a clip on the timeline.
 */
export function updateClipColorTag(
  clips: readonly VideoClipItem[],
  clipId: string,
  colorTag: string
): VideoClipItem[] {
  return clips.map((c) => (c.id === clipId ? { ...c, colorTag } : c));
}

// ============================================================================
// Premiere Pro–Style Gaussian Blur Effect Clips (Portion / Full Length + Mask)
// ============================================================================

export function createGaussianBlurClip(
  id: string,
  options?: Partial<GaussianBlurClip> & { totalDurationSec?: number }
): GaussianBlurClip {
  const totalDur = Math.max(1, options?.totalDurationSec ?? 8);
  const timeScope: GaussianBlurScope = options?.timeScope ?? 'portion';
  const startSec = timeScope === 'full' ? 0 : Math.max(0, Number((options?.startSec ?? 0).toFixed(2)));
  const durationSec =
    timeScope === 'full'
      ? Number(totalDur.toFixed(2))
      : Number(Math.max(0.25, Math.min(600, options?.durationSec ?? Math.min(3, totalDur))).toFixed(2));
  return {
    id,
    name: options?.name ?? 'Gaussian Blur',
    startSec,
    durationSec,
    timeScope,
    blurriness: Math.max(0, Math.min(100, options?.blurriness ?? 28)),
    dimensions: options?.dimensions ?? 'both',
    targetLayer: options?.targetLayer ?? 'v1',
    maskShape: options?.maskShape ?? 'full-frame',
    maskXPct: options?.maskXPct ?? 28,
    maskYPct: options?.maskYPct ?? 28,
    maskWidthPct: options?.maskWidthPct ?? 44,
    maskHeightPct: options?.maskHeightPct ?? 42,
    maskFeatherPx: Math.max(0, Math.min(60, options?.maskFeatherPx ?? 14)),
    invertMask: options?.invertMask ?? false,
    enabled: options?.enabled ?? true,
  };
}

export function moveGaussianBlurClip(
  blurs: readonly GaussianBlurClip[],
  blurId: string,
  nextStartSec: number
): GaussianBlurClip[] {
  const clamped = Number(Math.max(0, nextStartSec).toFixed(2));
  return blurs.map((b) =>
    b.id === blurId ? { ...b, startSec: clamped, timeScope: 'portion' } : b
  );
}

export function trimGaussianBlurClip(
  blurs: readonly GaussianBlurClip[],
  blurId: string,
  edge: 'in' | 'out',
  targetTimeSec: number
): GaussianBlurClip[] {
  const minDur = 0.25;
  return blurs.map((b) => {
    if (b.id !== blurId) return b;
    const end = b.startSec + b.durationSec;
    if (edge === 'in') {
      const nextStart = Math.max(0, Math.min(end - minDur, targetTimeSec));
      return {
        ...b,
        timeScope: 'portion',
        startSec: Number(nextStart.toFixed(2)),
        durationSec: Number((end - nextStart).toFixed(2)),
      };
    }
    const nextEnd = Math.max(b.startSec + minDur, targetTimeSec);
    return {
      ...b,
      timeScope: 'portion',
      durationSec: Number((nextEnd - b.startSec).toFixed(2)),
    };
  });
}

export function splitGaussianBlurClipAtTime(
  blurs: readonly GaussianBlurClip[],
  timelineSec: number,
  newBlurId: string,
  targetId?: string,
  totalDurationSec = 10
): { blurs: GaussianBlurClip[]; createdBlurId: string | null } {
  const minSlice = 0.25;
  const idx = blurs.findIndex((b) => {
    if (targetId && b.id !== targetId) return false;
    const effStart = b.timeScope === 'full' ? 0 : b.startSec;
    const effDur = b.timeScope === 'full' ? Math.max(totalDurationSec, b.durationSec) : b.durationSec;
    return timelineSec > effStart + minSlice && timelineSec < effStart + effDur - minSlice;
  });
  if (idx < 0) return { blurs: [...blurs], createdBlurId: null };
  const target = blurs[idx];
  const effStart = target.timeScope === 'full' ? 0 : target.startSec;
  const effEnd = effStart + (target.timeScope === 'full' ? Math.max(totalDurationSec, target.durationSec) : target.durationSec);
  const leftDur = Number((timelineSec - effStart).toFixed(2));
  const rightDur = Number((effEnd - timelineSec).toFixed(2));
  const left: GaussianBlurClip = {
    ...target,
    timeScope: 'portion',
    startSec: Number(effStart.toFixed(2)),
    durationSec: leftDur,
  };
  const right: GaussianBlurClip = {
    ...target,
    id: newBlurId,
    name: `${target.name.replace(/\s+\(Part \d+\)$/i, '')} (Part 2)`,
    timeScope: 'portion',
    startSec: Number(timelineSec.toFixed(2)),
    durationSec: rightDur,
  };
  const next = [...blurs];
  next.splice(idx, 1, left, right);
  return { blurs: next, createdBlurId: newBlurId };
}

export function setGaussianBlurScope(
  blurs: readonly GaussianBlurClip[],
  blurId: string,
  scope: GaussianBlurScope,
  totalDurationSec: number,
  playheadSec = 0
): GaussianBlurClip[] {
  const safeTotal = Math.max(0.5, totalDurationSec);
  return blurs.map((b) => {
    if (b.id !== blurId) return b;
    if (scope === 'full') {
      return {
        ...b,
        timeScope: 'full',
        startSec: 0,
        durationSec: Number(safeTotal.toFixed(2)),
      };
    }
    const portionDur = Number(Math.max(0.5, Math.min(safeTotal, Math.min(3, safeTotal * 0.45))).toFixed(2));
    const portionStart = Number(
      Math.max(0, Math.min(safeTotal - portionDur, playheadSec)).toFixed(2)
    );
    return {
      ...b,
      timeScope: 'portion',
      startSec: portionStart,
      durationSec: portionDur,
    };
  });
}

export function duplicateGaussianBlurClip(
  blurs: readonly GaussianBlurClip[],
  blurId: string,
  newBlurId: string
): { blurs: GaussianBlurClip[]; createdBlurId: string | null } {
  const target = blurs.find((b) => b.id === blurId);
  if (!target) return { blurs: [...blurs], createdBlurId: null };
  const copy: GaussianBlurClip = {
    ...target,
    id: newBlurId,
    name: `${target.name.replace(/\s+\(Copy\)$/i, '')} (Copy)`,
    timeScope: 'portion',
    startSec: Number((target.startSec + target.durationSec + 0.1).toFixed(2)),
  };
  return { blurs: [...blurs, copy], createdBlurId: newBlurId };
}

export function resolveActiveGaussianBlursAtTime(
  blurs: readonly GaussianBlurClip[],
  timeSec: number,
  totalDurationSec: number,
  layer: GaussianBlurTarget
): GaussianBlurClip[] {
  const safeTotal = Math.max(0.1, totalDurationSec);
  return blurs.filter((b) => {
    if (!b.enabled || b.blurriness <= 0.1) return false;
    if (b.targetLayer !== layer) return false;
    if (b.timeScope === 'full') return timeSec >= 0 && timeSec <= safeTotal + 0.05;
    return timeSec >= b.startSec && timeSec < b.startSec + b.durationSec;
  });
}

/**
 * Computes effective Gaussian blur sigma/radius in CSS pixels for Canvas 2D rendering.
 * Premiere Pro's Blurriness (0..100) maps smoothly to 0..32px visual blur radius.
 */
export function computeGaussianBlurRadiusPx(blurriness: number): number {
  const clamped = Math.max(0, Math.min(100, blurriness));
  return Number((clamped * 0.32).toFixed(2));
}

/**
 * Builds FFmpeg filtergraph segments for full-frame, rectangular, or elliptical Gaussian blur
 * with exact temporal enable='between(t,start,end)' support (or full length).
 * Accepts an optional unique `labelPrefix` so per-layer blurs (`v1`, `v2`, `v3`, `all`) can
 * coexist inside the same `filter_complex` without pad collisions.
 */
export function buildFfmpegGaussianBlurFilterSteps(
  blurs: readonly GaussianBlurClip[],
  width: number,
  height: number,
  totalDurationSec: number,
  inLabel: string,
  labelPrefix = 'gb'
): { filterSteps: string[]; outLabel: string } {
  const active = blurs.filter((b) => b.enabled && b.blurriness > 0.25);
  if (active.length === 0) return { filterSteps: [], outLabel: inLabel };

  const filterSteps: string[] = [];
  let curLabel = inLabel;
  const safeW = Math.max(16, Math.round(width));
  const safeH = Math.max(16, Math.round(height));
  const pfx = labelPrefix.replace(/[^a-zA-Z0-9_]/g, '') || 'gb';

  active.forEach((b, idx) => {
    const sigma = Math.max(0.5, Math.min(36, Number((b.blurriness * 0.35).toFixed(2))));
    const sigmaV = b.dimensions === 'horizontal' ? 0.01 : sigma;
    const sigmaH = b.dimensions === 'vertical' ? 0.01 : sigma;
    const gblurExpr = `gblur=sigma=${sigmaH}:sigmaV=${sigmaV}`;
    const enableClause =
      b.timeScope === 'full'
        ? ''
        : `:enable='between(t,${Math.max(0, b.startSec).toFixed(3)},${Math.max(
            b.startSec + 0.1,
            Math.min(totalDurationSec + 1, b.startSec + b.durationSec)
          ).toFixed(3)})'`;
    const nextLabel = `[${pfx}_out_${idx}]`;

    if (b.maskShape === 'full-frame') {
      filterSteps.push(`${curLabel}${gblurExpr}${enableClause}${nextLabel}`);
    } else {
      const rx = Math.max(0, Math.min(safeW - 16, Math.round((b.maskXPct / 100) * safeW)));
      const ry = Math.max(0, Math.min(safeH - 16, Math.round((b.maskYPct / 100) * safeH)));
      const rw = Math.max(16, Math.min(safeW - rx, Math.round((b.maskWidthPct / 100) * safeW)));
      const rh = Math.max(16, Math.min(safeH - ry, Math.round((b.maskHeightPct / 100) * safeH)));
      const baseLbl = `[${pfx}_base_${idx}]`;
      const cropLbl = `[${pfx}_crop_${idx}]`;
      const patchLbl = `[${pfx}_patch_${idx}]`;
      const ellipseAlpha =
        b.maskShape === 'ellipse'
          ? `,format=yuva420p,geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='if(lte(pow((X-W/2)/(W/2),2)+pow((Y-H/2)/(H/2),2),1),255,0)'`
          : '';
      if (b.invertMask) {
        // Blur entire frame, then overlay sharp unblurred region (box or ellipse) back on top
        filterSteps.push(
          `${curLabel}split=2${baseLbl}${cropLbl}`,
          `${baseLbl}${gblurExpr}${enableClause}[${pfx}_bg_${idx}]`,
          `${cropLbl}crop=${rw}:${rh}:${rx}:${ry}${ellipseAlpha}${patchLbl}`,
          `[${pfx}_bg_${idx}]${patchLbl}overlay=${rx}:${ry}${enableClause}${nextLabel}`
        );
      } else {
        // Blur only the selected portion region (box or ellipse) and overlay cleanly onto the video
        filterSteps.push(
          `${curLabel}split=2${baseLbl}${cropLbl}`,
          `${cropLbl}crop=${rw}:${rh}:${rx}:${ry},${gblurExpr}${ellipseAlpha}${patchLbl}`,
          `${baseLbl}${patchLbl}overlay=${rx}:${ry}${enableClause}${nextLabel}`
        );
      }
    }
    curLabel = nextLabel;
  });

  return { filterSteps, outLabel: curLabel };
}


