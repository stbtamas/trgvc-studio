/**
 * VEXORA Studio — Pro Multi-Track NLE Timeline Logic (Premiere Pro CC-Style)
 * Pure, decoupled TypeScript module (zero DOM dependencies) powering:
 * - Dynamic multi-track Video (V1, V2, V3...), Picture (P1, P2...), Titles (T1), and Audio (A1, A2, A3...) lanes
 * - Zoomable SMPTE timecode ruler tick calculation
 * - Magnetic snapping to clip cuts, markers, and In/Out points
 * - Non-destructive edge trimming & drag-and-drop clip reordering
 * - Multi-layer Video/Picture overlay compositing in Premiere Z-order (V1 bottom -> V2 -> V3 -> P1 top)
 * - Positioned multi-audio track clip editing (move, trim, gain, mute, solo)
 * - Deterministic audio waveform envelope generation for Audio tracks
 */

import {
  buildTimelineLayout,
  computeClipEffectiveDurationSec,
  type VideoClipItem,
} from './videoEditorPro200';

export type TimelineToolMode = 'select' | 'razor';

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
  { id: 'v2', kind: 'video', label: 'Overlay / B-Roll', shortLabel: 'V2', visible: true, muted: false, locked: false, solo: false },
  { id: 'v1', kind: 'video', label: 'Main Video', shortLabel: 'V1', visible: true, muted: false, locked: false, solo: false },
  { id: 't1', kind: 'title', label: 'Titles & Graphics', shortLabel: 'T1', visible: true, muted: false, locked: false, solo: false },
  { id: 'a1', kind: 'audio', label: 'Master Audio', shortLabel: 'A1', visible: true, muted: false, locked: false, solo: false, volumePct: 100 },
  { id: 'a2', kind: 'audio', label: 'Music / SFX', shortLabel: 'A2', visible: true, muted: false, locked: false, solo: false, volumePct: 100, removable: true },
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
  | 'full-fit';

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
  layout: BrollOverlayLayout;
  opacityPct: number;
  scalePct: number;
  colorTag: string;
}

export interface AudioTrackClip {
  id: string;
  trackId: TimelineTrackId;
  name: string;
  sourceKind: 'upload' | 'studio' | 'demo';
  audioUrl?: string;
  startSec: number;
  durationSec: number;
  volumePct: number;
  muted: boolean;
  colorTag: string;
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
  if (sameKind.length >= 6) return null;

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
 * Generates clean major/minor ticks adapted to sequence duration and zoom percentage (50–400%).
 */
export function computeTimelineRulerTicks(
  totalDurationSec: number,
  zoomPct: number
): TimelineRulerTick[] {
  const dur = Math.max(1, totalDurationSec);
  const zoom = Math.max(50, Math.min(400, zoomPct));
  const effectiveDensity = dur / (zoom / 100);

  let majorStep = 5;
  if (effectiveDensity <= 6) majorStep = 1;
  else if (effectiveDensity <= 15) majorStep = 2;
  else if (effectiveDensity <= 40) majorStep = 5;
  else if (effectiveDensity <= 90) majorStep = 10;
  else if (effectiveDensity <= 180) majorStep = 15;
  else majorStep = 30;

  const minorStep = majorStep >= 10 ? majorStep / 5 : majorStep / 2;
  const ticks: TimelineRulerTick[] = [];
  const totalSteps = Math.ceil(dur / minorStep);

  for (let i = 0; i <= totalSteps; i += 1) {
    const t = Number((i * minorStep).toFixed(3));
    if (t > dur + 0.001) break;
    const isMajor = Math.abs(t % majorStep) < 0.01 || Math.abs((t % majorStep) - majorStep) < 0.01;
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
  inOut: TimelineInOutRange
): number[] {
  const set = new Set<number>([0]);
  const slots = buildTimelineLayout(clips);
  for (const s of slots) {
    set.add(Number(s.timelineStartSec.toFixed(3)));
    set.add(Number(s.timelineEndSec.toFixed(3)));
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
 * Trims a V2/V3/Picture overlay clip's start or end edge non-destructively (min 0.4s duration).
 */
export function trimOverlayClip(
  overlays: readonly BrollOverlayClip[],
  clipId: string,
  edge: 'in' | 'out',
  deltaSec: number
): BrollOverlayClip[] {
  const MIN_DUR = 0.4;
  return overlays.map((ov) => {
    if (ov.id !== clipId) return ov;
    if (edge === 'in') {
      const endSec = ov.startSec + ov.durationSec;
      const nextStart = Math.max(0, Math.min(endSec - MIN_DUR, ov.startSec + deltaSec));
      return {
        ...ov,
        startSec: Number(nextStart.toFixed(3)),
        durationSec: Number((endSec - nextStart).toFixed(3)),
      };
    }
    const nextDur = Math.max(MIN_DUR, ov.durationSec + deltaSec);
    return { ...ov, durationSec: Number(nextDur.toFixed(3)) };
  });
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
 * Trims an Audio track clip's duration (min 0.4s).
 */
export function trimAudioClip(
  audioClips: readonly AudioTrackClip[],
  clipId: string,
  edge: 'in' | 'out',
  deltaSec: number
): AudioTrackClip[] {
  const MIN_DUR = 0.4;
  return audioClips.map((ac) => {
    if (ac.id !== clipId) return ac;
    if (edge === 'in') {
      const endSec = ac.startSec + ac.durationSec;
      const nextStart = Math.max(0, Math.min(endSec - MIN_DUR, ac.startSec + deltaSec));
      return {
        ...ac,
        startSec: Number(nextStart.toFixed(3)),
        durationSec: Number((endSec - nextStart).toFixed(3)),
      };
    }
    return {
      ...ac,
      durationSec: Number(Math.max(MIN_DUR, ac.durationSec + deltaSec).toFixed(3)),
    };
  });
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
  scalePct: number
): { x: number; y: number; w: number; h: number } {
  const s = Math.max(0.18, Math.min(0.85, scalePct / 100));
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
