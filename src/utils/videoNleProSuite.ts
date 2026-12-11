/**
 * TRGVC Studio — Pro Broadcast NLE Suite Pure Logic
 * Decoupled TypeScript engine (zero DOM dependencies) powering:
 * - 8 Broadcast NLE Tools (Select V, Track Select Forward A, Ripple B, Rate Stretch R,
 *   Razor C, Slip Y, Hand H, Type T)
 * - Source Monitor 3-Point Editing (Insert / Overwrite with In/Out bounds)
 * - Selective Copy & Paste Clip Attributes
 * - 3-Way Color Wheels (Lift / Gamma / Gain) live filter math
 * - Timed Captions & Subtitles (SRT / VTT export & SRT import)
 * - 8-Color Broadcast Markers & YouTube Chapter Export
 * - Workspace Layout Presets & Sequence Timecode formatting
 */

import {
  buildTimelineLayout,
  computeClipEffectiveDurationSec,
  type AudioCrossfadeType,
  type VideoClipItem,
} from './videoEditorPro200';
import type { TimelineMarker, TimelineToolMode } from './videoTimelinePro';

export type ExtendedNleToolId =
  | 'select'
  | 'track-forward'
  | 'ripple'
  | 'rate-stretch'
  | 'razor'
  | 'slip'
  | 'hand'
  | 'type';

export interface NleToolSpec {
  id: ExtendedNleToolId;
  label: string;
  shortcut: string;
  description: string;
  baseTimelineMode: TimelineToolMode;
}

export const BROADCAST_NLE_TOOLS: readonly NleToolSpec[] = [
  {
    id: 'select',
    label: 'Selection Tool',
    shortcut: 'V',
    description: 'Select, move, trim, and reorder clips on the timeline',
    baseTimelineMode: 'select',
  },
  {
    id: 'track-forward',
    label: 'Track Select Forward',
    shortcut: 'A',
    description: 'Click any clip to select it and every clip to its right',
    baseTimelineMode: 'select',
  },
  {
    id: 'ripple',
    label: 'Ripple Edit Tool',
    shortcut: 'B',
    description: 'Trim clip edges and magnetically close or shift downstream clips',
    baseTimelineMode: 'ripple',
  },
  {
    id: 'rate-stretch',
    label: 'Rate Stretch Tool',
    shortcut: 'R',
    description: 'Adjust clip speed cleanly to match a target timeline duration',
    baseTimelineMode: 'select',
  },
  {
    id: 'razor',
    label: 'Razor Tool',
    shortcut: 'C',
    description: 'Split clips at click point with magnetic auto-attach and audio crossfade',
    baseTimelineMode: 'razor',
  },
  {
    id: 'slip',
    label: 'Slip Tool',
    shortcut: 'Y',
    description: 'Shift a clip internal In/Out window without changing its timeline duration',
    baseTimelineMode: 'select',
  },
  {
    id: 'hand',
    label: 'Hand Tool',
    shortcut: 'H',
    description: 'Drag horizontally to pan across zoomed multi-track timelines',
    baseTimelineMode: 'select',
  },
  {
    id: 'type',
    label: 'Type / Title Tool',
    shortcut: 'T',
    description: 'Jump to Graphics & Titles or add a timed overlay at the playhead',
    baseTimelineMode: 'select',
  },
] as const;

export function getNleToolSpec(id: ExtendedNleToolId): NleToolSpec {
  return BROADCAST_NLE_TOOLS.find((t) => t.id === id) ?? BROADCAST_NLE_TOOLS[0];
}

/**
 * Track Select Forward Tool (A): selects the clicked clip and all subsequent clips in V1.
 */
export function selectTrackForwardFromClip(
  clips: readonly VideoClipItem[],
  startClipId: string
): string[] {
  const idx = clips.findIndex((c) => c.id === startClipId);
  if (idx < 0) return [];
  return clips.slice(idx).map((c) => c.id);
}

/**
 * Slip Tool (Y): shifts a clip's internal trimStartSec & trimEndSec by deltaSec
 * while preserving exact trimmed duration and clamping strictly within [0, sourceDurationSec].
 */
export function slipClipContent(
  clips: readonly VideoClipItem[],
  clipId: string,
  deltaSec: number
): VideoClipItem[] {
  if (!Number.isFinite(deltaSec) || Math.abs(deltaSec) < 0.001) return [...clips];
  return clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    const windowLen = Math.max(0.25, clip.trimEndSec - clip.trimStartSec);
    const maxStart = Math.max(0, clip.sourceDurationSec - windowLen);
    const nextStart = Number(
      Math.max(0, Math.min(maxStart, clip.trimStartSec + deltaSec)).toFixed(3)
    );
    const nextEnd = Number(Math.min(clip.sourceDurationSec, nextStart + windowLen).toFixed(3));
    return {
      ...clip,
      trimStartSec: nextStart,
      trimEndSec: nextEnd,
    };
  });
}

/**
 * Rate Stretch Tool (R): solves the clip playback speed needed to fit targetDurationSec,
 * clamped to the NLE speed envelope [0.25x, 4.0x].
 */
export function rateStretchClipToDuration(
  clips: readonly VideoClipItem[],
  clipId: string,
  targetDurationSec: number
): VideoClipItem[] {
  const safeTarget = Math.max(0.25, Number.isFinite(targetDurationSec) ? targetDurationSec : 1);
  return clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    const rawTrimmed = Math.max(0.25, clip.trimEndSec - clip.trimStartSec);
    const nextSpeed = Number(Math.max(0.25, Math.min(4, rawTrimmed / safeTarget)).toFixed(2));
    return {
      ...clip,
      speed: nextSpeed,
    };
  });
}

export interface SourceMonitorClipInput {
  name: string;
  sourceKind: 'upload' | 'demo';
  fileIndex: number;
  sourceDurationSec: number;
  inSec: number;
  outSec: number;
  colorTag?: string;
}

export type ThreePointEditMode = 'insert' | 'overwrite';

/**
 * Source Monitor 3-Point Editing (Insert ',' or Overwrite '.'):
 * Inserts or overwrites a bounded source clip onto V1 at the current timeline playhead.
 */
export function applyThreePointEdit(
  clips: readonly VideoClipItem[],
  playheadSec: number,
  source: SourceMonitorClipInput,
  mode: ThreePointEditMode,
  newClipId: string
): { clips: VideoClipItem[]; insertedClipId: string; newPlayheadSec: number } {
  const safeSourceDur = Math.max(0.5, source.sourceDurationSec);
  const clampedIn = Number(Math.max(0, Math.min(safeSourceDur - 0.25, source.inSec)).toFixed(2));
  const clampedOut = Number(
    Math.max(clampedIn + 0.25, Math.min(safeSourceDur, source.outSec)).toFixed(2)
  );

  const newClip: VideoClipItem = {
    id: newClipId,
    name: source.name,
    sourceKind: source.sourceKind,
    fileIndex: source.fileIndex,
    sourceDurationSec: safeSourceDur,
    trimStartSec: clampedIn,
    trimEndSec: clampedOut,
    speed: 1,
    reversed: false,
    volumePct: 100,
    muted: false,
    fadeInSec: 0,
    fadeOutSec: 0,
    transitionInId: clips.length > 0 ? 'tr-cut' : 'tr-cut',
    transitionDurationSec: 0,
    audioCrossfadeId: 'constant-power',
    audioCrossfadeDurationSec: 0.35,
    colorTag: source.colorTag ?? '#31a8ff',
    vfxId: 'vfx-none',
  };

  if (clips.length === 0) {
    return {
      clips: [newClip],
      insertedClipId: newClip.id,
      newPlayheadSec: Number(computeClipEffectiveDurationSec(newClip).toFixed(2)),
    };
  }

  const slots = buildTimelineLayout(clips);
  const totalDur = slots.length > 0 ? slots[slots.length - 1].timelineEndSec : 0;
  const clampedPlayhead = Math.max(0, Math.min(totalDur, playheadSec));

  // Find target slot index at playhead
  let insertIdx = clips.length;
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (clampedPlayhead <= slot.timelineStartSec + slot.effectiveDurationSec * 0.5) {
      insertIdx = i;
      break;
    }
  }

  const next = [...clips];
  if (mode === 'overwrite' && insertIdx < next.length) {
    next[insertIdx] = newClip;
  } else {
    next.splice(insertIdx, 0, newClip);
  }

  const nextSlots = buildTimelineLayout(next);
  const insertedSlot = nextSlots.find((s) => s.clip.id === newClip.id);
  const endPos =
    insertedSlot?.timelineEndSec ??
    (nextSlots.length > 0 ? nextSlots[nextSlots.length - 1].timelineEndSec : 0);

  return {
    clips: next,
    insertedClipId: newClip.id,
    newPlayheadSec: Number(endPos.toFixed(2)),
  };
}

export interface CopiedClipAttributes {
  sourceClipName: string;
  speed: number;
  reversed: boolean;
  volumePct: number;
  muted: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  transitionInId: string;
  transitionDurationSec: number;
  audioCrossfadeId: AudioCrossfadeType;
  audioCrossfadeDurationSec: number;
  vfxId: string;
  vfxIds?: string[];
  colorTag?: string;
}

export interface PasteAttributeMask {
  speed: boolean;
  audio: boolean;
  transitions: boolean;
  vfx: boolean;
  colorTag: boolean;
}

export const DEFAULT_PASTE_ATTRIBUTE_MASK: PasteAttributeMask = {
  speed: true,
  audio: true,
  transitions: true,
  vfx: true,
  colorTag: false,
};

export function copyClipAttributes(clip: VideoClipItem): CopiedClipAttributes {
  return {
    sourceClipName: clip.name,
    speed: clip.speed,
    reversed: clip.reversed,
    volumePct: clip.volumePct,
    muted: clip.muted,
    fadeInSec: clip.fadeInSec,
    fadeOutSec: clip.fadeOutSec,
    transitionInId: clip.transitionInId,
    transitionDurationSec: clip.transitionDurationSec,
    audioCrossfadeId: clip.audioCrossfadeId ?? 'none',
    audioCrossfadeDurationSec: clip.audioCrossfadeDurationSec ?? 0.4,
    vfxId: clip.vfxId,
    vfxIds: clip.vfxIds ? [...clip.vfxIds] : undefined,
    colorTag: clip.colorTag,
  };
}

export function pasteClipAttributes(
  clips: readonly VideoClipItem[],
  targetIds: readonly string[],
  attrs: CopiedClipAttributes,
  mask: PasteAttributeMask = DEFAULT_PASTE_ATTRIBUTE_MASK
): VideoClipItem[] {
  const targetSet = new Set(targetIds);
  return clips.map((clip) => {
    if (!targetSet.has(clip.id)) return clip;
    return {
      ...clip,
      ...(mask.speed ? { speed: attrs.speed, reversed: attrs.reversed } : {}),
      ...(mask.audio
        ? {
            volumePct: attrs.volumePct,
            muted: attrs.muted,
            fadeInSec: attrs.fadeInSec,
            fadeOutSec: attrs.fadeOutSec,
          }
        : {}),
      ...(mask.transitions
        ? {
            transitionInId: attrs.transitionInId,
            transitionDurationSec: attrs.transitionDurationSec,
            audioCrossfadeId: attrs.audioCrossfadeId,
            audioCrossfadeDurationSec: attrs.audioCrossfadeDurationSec,
          }
        : {}),
      ...(mask.vfx
        ? {
            vfxId: attrs.vfxId,
            vfxIds: attrs.vfxIds ? [...attrs.vfxIds] : undefined,
          }
        : {}),
      ...(mask.colorTag && attrs.colorTag ? { colorTag: attrs.colorTag } : {}),
    };
  });
}

// ============================================================================
// 3-WAY PRO COLOR WHEELS (SHADOWS / MIDTONES / HIGHLIGHTS)
// ============================================================================

export interface ColorWheelVector {
  /** -1 (cyan/blue) to +1 (warm/red) horizontal puck offset */
  x: number;
  /** -1 (magenta/purple) to +1 (green/yellow) vertical puck offset */
  y: number;
  /** -50 to +50 luminance lift/gamma/gain offset */
  luma: number;
}

export interface VideoColorWheelsState {
  shadows: ColorWheelVector;
  midtones: ColorWheelVector;
  highlights: ColorWheelVector;
  vibrance: number; // -50..50
  fadedFilm: number; // 0..100
}

export const DEFAULT_COLOR_WHEELS: VideoColorWheelsState = {
  shadows: { x: 0, y: 0, luma: 0 },
  midtones: { x: 0, y: 0, luma: 0 },
  highlights: { x: 0, y: 0, luma: 0 },
  vibrance: 0,
  fadedFilm: 0,
};

export function clampWheelVector(vec: ColorWheelVector): ColorWheelVector {
  const mag = Math.hypot(vec.x, vec.y);
  const scale = mag > 1 ? 1 / mag : 1;
  return {
    x: Number((vec.x * scale).toFixed(3)),
    y: Number((vec.y * scale).toFixed(3)),
    luma: Math.max(-50, Math.min(50, Math.round(vec.luma))),
  };
}

export function isColorWheelsModified(w: VideoColorWheelsState): boolean {
  return (
    Math.abs(w.shadows.x) > 0.01 ||
    Math.abs(w.shadows.y) > 0.01 ||
    w.shadows.luma !== 0 ||
    Math.abs(w.midtones.x) > 0.01 ||
    Math.abs(w.midtones.y) > 0.01 ||
    w.midtones.luma !== 0 ||
    Math.abs(w.highlights.x) > 0.01 ||
    Math.abs(w.highlights.y) > 0.01 ||
    w.highlights.luma !== 0 ||
    w.vibrance !== 0 ||
    w.fadedFilm > 0
  );
}

/**
 * Maps 3-way color wheels + vibrance + faded film into fast real-time CSS/Canvas filter directives
 * that stack cleanly with the primary Pro Color grade.
 */
export function computeColorWheelsCssFilter(w: VideoColorWheelsState): string {
  if (!isColorWheelsModified(w)) return '';
  const combinedLuma =
    w.shadows.luma * 0.35 + w.midtones.luma * 0.45 + w.highlights.luma * 0.4;
  const brightness = Math.max(0.45, Math.min(1.65, 1 + combinedLuma / 110));
  const contrastDelta = (w.highlights.luma - w.shadows.luma) * 0.45 - w.fadedFilm * 0.25;
  const contrast = Math.max(0.55, Math.min(1.75, 1 + contrastDelta / 100));

  const warmBias = w.shadows.x * 0.25 + w.midtones.x * 0.45 + w.highlights.x * 0.3;
  const tintBias = w.shadows.y * 0.25 + w.midtones.y * 0.45 + w.highlights.y * 0.3;
  const hueDeg = Math.round(tintBias * 26 - warmBias * 14);
  const sepia = Math.max(0, Math.min(0.45, warmBias > 0 ? warmBias * 0.32 : 0));
  const satBoost =
    1 +
    w.vibrance / 100 +
    Math.min(0.35, Math.hypot(warmBias, tintBias) * 0.28) -
    w.fadedFilm * 0.002;
  const saturate = Math.max(0.2, Math.min(2.1, satBoost));

  const parts: string[] = [];
  if (Math.abs(brightness - 1) > 0.005) parts.push(`brightness(${brightness.toFixed(3)})`);
  if (Math.abs(contrast - 1) > 0.005) parts.push(`contrast(${contrast.toFixed(3)})`);
  if (Math.abs(saturate - 1) > 0.005) parts.push(`saturate(${saturate.toFixed(3)})`);
  if (hueDeg !== 0) parts.push(`hue-rotate(${hueDeg}deg)`);
  if (sepia > 0.01) parts.push(`sepia(${sepia.toFixed(3)})`);
  return parts.join(' ');
}

// ============================================================================
// TIMED CAPTIONS & SUBTITLES ENGINE (SRT / VTT)
// ============================================================================

export type CaptionVisualStyleId = 'broadcast-box' | 'cinema-outline' | 'social-pop' | 'minimal-lower';

export interface VideoCaptionCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export function findActiveCaptionAtTime(
  cues: readonly VideoCaptionCue[],
  timeSec: number
): VideoCaptionCue | null {
  for (const cue of cues) {
    if (timeSec >= cue.startSec && timeSec <= cue.endSec) {
      return cue;
    }
  }
  return null;
}

export function formatSrtTimestamp(sec: number, separator: ',' | '.' = ','): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}${separator}${String(ms).padStart(3, '0')}`;
}

export function exportCaptionsToSrt(cues: readonly VideoCaptionCue[]): string {
  const sorted = [...cues].sort((a, b) => a.startSec - b.startSec);
  return sorted
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatSrtTimestamp(cue.startSec, ',')} --> ${formatSrtTimestamp(cue.endSec, ',')}\n${cue.text.trim()}`
    )
    .join('\n\n');
}

export function exportCaptionsToVtt(cues: readonly VideoCaptionCue[]): string {
  const sorted = [...cues].sort((a, b) => a.startSec - b.startSec);
  const body = sorted
    .map(
      (cue) =>
        `${formatSrtTimestamp(cue.startSec, '.')} --> ${formatSrtTimestamp(cue.endSec, '.')}\n${cue.text.trim()}`
    )
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

function parseSrtTimeToSec(raw: string): number | null {
  const m = /^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/.exec(raw.trim());
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
}

export function parseSrtToCaptions(srtText: string): VideoCaptionCue[] {
  const blocks = srtText.replace(/\r\n/g, '\n').split(/\n{2,}/);
  const cues: VideoCaptionCue[] = [];
  let idx = 1;
  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) continue;
    const timingLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingLineIdx < 0) continue;
    const [rawStart, rawEnd] = lines[timingLineIdx].split('-->').map((s) => s.trim());
    const startSec = parseSrtTimeToSec(rawStart);
    const endSec = parseSrtTimeToSec(rawEnd);
    if (startSec === null || endSec === null || endSec <= startSec) continue;
    const text = lines.slice(timingLineIdx + 1).join('\n').trim();
    if (!text) continue;
    cues.push({
      id: `cap-imp-${idx++}`,
      startSec: Number(startSec.toFixed(3)),
      endSec: Number(endSec.toFixed(3)),
      text,
    });
  }
  return cues.sort((a, b) => a.startSec - b.startSec);
}

// ============================================================================
// 8-COLOR BROADCAST MARKERS & YOUTUBE CHAPTER EXPORT
// ============================================================================

export const MARKER_COLOR_SWATCHES: ReadonlyArray<{
  id: string;
  label: string;
  hex: string;
}> = [
  { id: 'green', label: 'Green', hex: '#22c55e' },
  { id: 'red', label: 'Red', hex: '#ef4444' },
  { id: 'violet', label: 'Violet', hex: '#a855f7' },
  { id: 'orange', label: 'Orange', hex: '#f97316' },
  { id: 'amber', label: 'Amber', hex: '#f59e0b' },
  { id: 'blue', label: 'Blue', hex: '#3b82f6' },
  { id: 'cyan', label: 'Cyan', hex: '#06b6d4' },
  { id: 'white', label: 'White', hex: '#e2e8f0' },
] as const;

export function exportMarkersToYouTubeChapters(markers: readonly TimelineMarker[]): string {
  const sorted = [...markers].sort((a, b) => a.timeSec - b.timeSec);
  if (sorted.length === 0) return '00:00 Intro';
  const lines = sorted.map((m) => {
    const totalSec = Math.max(0, Math.floor(m.timeSec));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} ${m.label || 'Chapter'}`;
  });
  if (sorted[0].timeSec >= 1) {
    lines.unshift('00:00 Intro');
  }
  return lines.join('\n');
}

// ============================================================================
// PROGRAM MONITOR OVERLAY GUIDES & WORKSPACE LAYOUT PRESETS
// ============================================================================

export type MonitorGuideMode = 'off' | 'safe-area' | 'rule-of-thirds' | 'crosshair';

export type NleWorkspacePresetId = 'editing' | 'assembly' | 'color' | 'effects' | 'audio' | 'captions';

export interface NleWorkspacePresetSpec {
  id: NleWorkspacePresetId;
  label: string;
  topLeftPx: number;
  bottomLeftPx: number;
  topRowPct: number;
  showMediaBin: boolean;
  inspectorTab: 'edit' | 'effects' | 'color' | 'audio' | 'titles' | 'captions';
}

export const NLE_WORKSPACE_PRESETS: readonly NleWorkspacePresetSpec[] = [
  {
    id: 'editing',
    label: 'Editing',
    topLeftPx: 420,
    bottomLeftPx: 300,
    topRowPct: 54,
    showMediaBin: true,
    inspectorTab: 'edit',
  },
  {
    id: 'assembly',
    label: 'Assembly',
    topLeftPx: 340,
    bottomLeftPx: 420,
    topRowPct: 48,
    showMediaBin: true,
    inspectorTab: 'edit',
  },
  {
    id: 'effects',
    label: 'Effects',
    topLeftPx: 460,
    bottomLeftPx: 270,
    topRowPct: 56,
    showMediaBin: true,
    inspectorTab: 'effects',
  },
  {
    id: 'color',
    label: 'Color',
    topLeftPx: 480,
    bottomLeftPx: 250,
    topRowPct: 60,
    showMediaBin: false,
    inspectorTab: 'color',
  },
  {
    id: 'audio',
    label: 'Audio',
    topLeftPx: 450,
    bottomLeftPx: 260,
    topRowPct: 50,
    showMediaBin: true,
    inspectorTab: 'audio',
  },
  {
    id: 'captions',
    label: 'Captions',
    topLeftPx: 440,
    bottomLeftPx: 270,
    topRowPct: 56,
    showMediaBin: true,
    inspectorTab: 'captions',
  },
] as const;

export type TimecodeDisplayFormat = 'smpte' | 'frames' | 'seconds';

export function formatSequenceTimecodeDisplay(
  sec: number,
  fps: number,
  mode: TimecodeDisplayFormat
): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const safeFps = Math.max(1, Math.round(fps || 30));
  if (mode === 'frames') {
    return `${Math.round(safe * safeFps)}f`;
  }
  if (mode === 'seconds') {
    return `${safe.toFixed(2)}s`;
  }
  const totalFrames = Math.floor(safe * safeFps);
  const f = totalFrames % safeFps;
  const totalSecs = Math.floor(totalFrames / safeFps);
  const s = totalSecs % 60;
  const m = Math.floor(totalSecs / 60) % 60;
  const h = Math.floor(totalSecs / 3600);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`;
}

export type SpeedInterpolationMode = 'frame-sampling' | 'frame-blending' | 'optical-flow';

export interface SpeedRampPresetSpec {
  id: string;
  label: string;
  speed: number;
  interpolation: SpeedInterpolationMode;
  hint: string;
}

export const SPEED_RAMP_PRESETS: readonly SpeedRampPresetSpec[] = [
  { id: 'hero-slow', label: 'Hero 0.5×', speed: 0.5, interpolation: 'optical-flow', hint: 'Smooth optical-flow 50% slow motion' },
  { id: 'cinematic-slow', label: 'Dream 0.75×', speed: 0.75, interpolation: 'frame-blending', hint: 'Subtle cinematic slow-down' },
  { id: 'normal-1x', label: 'Normal 1×', speed: 1, interpolation: 'frame-sampling', hint: 'Standard real-time playback' },
  { id: 'montage-2x', label: 'Montage 2×', speed: 2, interpolation: 'frame-blending', hint: 'High-energy montage speed-up' },
  { id: 'hyperlapse-4x', label: 'Whip 4×', speed: 4, interpolation: 'frame-sampling', hint: 'Fast hyperlapse transition burst' },
] as const;
