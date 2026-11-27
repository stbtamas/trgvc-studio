/**
 * VEXORA Studio — Pro Multi-Track NLE Timeline Logic
 * Pure, decoupled TypeScript module (zero DOM dependencies) powering:
 * - Multi-track video/overlay/title/audio state (V2, V1, T1, A1)
 * - Zoomable SMPTE timecode ruler tick calculation
 * - Magnetic snapping to clip cuts, markers, and In/Out points
 * - Non-destructive edge trimming & drag-and-drop clip reordering
 * - Picture-in-Picture / Split-Screen / Blend V2 B-Roll overlay resolution
 * - Deterministic audio waveform envelope generation for Track A1
 */

import {
  buildTimelineLayout,
  computeClipEffectiveDurationSec,
  type VideoClipItem,
} from './videoEditorPro200';

export type TimelineToolMode = 'select' | 'razor';

export type TimelineTrackId = 'v2' | 'v1' | 't1' | 'a1';

export interface TimelineTrackState {
  id: TimelineTrackId;
  label: string;
  shortLabel: string;
  visible: boolean;
  muted: boolean;
  locked: boolean;
  solo: boolean;
}

export const DEFAULT_TIMELINE_TRACKS: readonly TimelineTrackState[] = [
  { id: 'v2', label: 'Overlay / B-Roll', shortLabel: 'V2', visible: true, muted: false, locked: false, solo: false },
  { id: 'v1', label: 'Main Video', shortLabel: 'V1', visible: true, muted: false, locked: false, solo: false },
  { id: 't1', label: 'Titles & Graphics', shortLabel: 'T1', visible: true, muted: false, locked: false, solo: false },
  { id: 'a1', label: 'Audio Track', shortLabel: 'A1', visible: true, muted: false, locked: false, solo: false },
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
  | 'full-blend';

export interface BrollOverlayClip {
  id: string;
  name: string;
  sourceKind: 'upload' | 'demo';
  fileIndex: number;
  startSec: number;
  durationSec: number;
  layout: BrollOverlayLayout;
  opacityPct: number;
  scalePct: number;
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
 * Computes destination rectangle on the Program Monitor canvas for a V2 overlay layout.
 */
export function computeOverlayRect(
  layout: BrollOverlayLayout,
  canvasW: number,
  canvasH: number,
  scalePct: number
): { x: number; y: number; w: number; h: number } {
  const s = Math.max(0.18, Math.min(0.65, scalePct / 100));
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
    case 'full-blend':
    default:
      return { x: 0, y: 0, w: canvasW, h: canvasH };
  }
}

/**
 * Generates deterministic, musical-looking waveform bar heights (0.12..1.0) for Track A1.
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
 * Calculates total duration including V2 overlay tails if an overlay extends past V1.
 */
export function computeSequenceTotalDurationSec(
  clips: readonly VideoClipItem[],
  overlays: readonly BrollOverlayClip[]
): number {
  const v1Total = clips.reduce((acc, c) => acc + computeClipEffectiveDurationSec(c), 0);
  const v2Max = overlays.reduce((acc, o) => Math.max(acc, o.startSec + o.durationSec), 0);
  return Number(Math.max(0.5, v1Total, v2Max).toFixed(3));
}
