import type { LyricCue } from '../types';
import { sortLyricCues } from './lyrics';
import {
  resolveEffectiveBeatGrid,
  snapTimestampToBeatGrid,
  type LyricBeatGridConfig,
  type ResolvedBeatGrid,
} from './lyricBeatGrid';

export interface FlowGroupBounds {
  count: number;
  minStart: number;
  maxEnd: number;
  spanSec: number;
  minDeltaSec: number;
  maxDeltaSec: number;
  preservedGapsSec: number[];
}

export interface FlowGapEntry {
  fromId: string;
  toId: string;
  gapSec: number;
}

export interface FlowGroupShiftResult {
  cues: LyricCue[];
  appliedDeltaSec: number;
  wasClamped: boolean;
  snappedAnchorSec: number | null;
  shiftedCount: number;
}

function roundCentis(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

/**
 * Toggles a cue ID inside the Flow Mode selection, supporting Shift+Click contiguous range selection.
 */
export function toggleFlowCueSelection(
  currentSelectedIds: readonly string[],
  targetId: string,
  orderedCueIds: readonly string[],
  options?: { shiftKey?: boolean; anchorId?: string | null }
): string[] {
  const validSet = new Set(orderedCueIds);
  const existing = currentSelectedIds.filter((id) => validSet.has(id));
  if (!validSet.has(targetId)) return existing;

  if (options?.shiftKey && options.anchorId && validSet.has(options.anchorId)) {
    const startIdx = orderedCueIds.indexOf(options.anchorId);
    const endIdx = orderedCueIds.indexOf(targetId);
    if (startIdx >= 0 && endIdx >= 0) {
      const lo = Math.min(startIdx, endIdx);
      const hi = Math.max(startIdx, endIdx);
      const merged = new Set(existing);
      for (const id of orderedCueIds.slice(lo, hi + 1)) {
        merged.add(id);
      }
      return orderedCueIds.filter((id) => merged.has(id));
    }
  }

  const nextSet = new Set(existing);
  if (nextSet.has(targetId)) {
    nextSet.delete(targetId);
  } else {
    nextSet.add(targetId);
  }
  return orderedCueIds.filter((id) => nextSet.has(id));
}

/**
 * Selects a cue and all subsequent cues in chronological order (ripple selection).
 */
export function selectFlowCuesFrom(cues: readonly LyricCue[], startCueId: string): string[] {
  const idx = cues.findIndex((c) => c.id === startCueId);
  if (idx < 0) return [];
  return cues.slice(idx).map((c) => c.id);
}

/**
 * Computes rigid group bounds and allowed delta limits so shifting a multi-cue selection
 * never compresses inter-cue gaps or individual cue durations at track boundaries.
 */
export function computeFlowGroupBounds(
  cues: readonly LyricCue[],
  selectedIds: readonly string[],
  trackDuration: number
): FlowGroupBounds | null {
  const selectedSet = new Set(selectedIds);
  const selected = sortLyricCues(cues.filter((c) => selectedSet.has(c.id)));
  if (selected.length === 0) return null;

  let minStart = Number.POSITIVE_INFINITY;
  let maxEnd = 0;
  for (const cue of selected) {
    if (cue.startTime < minStart) minStart = cue.startTime;
    if (cue.endTime > maxEnd) maxEnd = cue.endTime;
  }

  const safeDuration =
    Number.isFinite(trackDuration) && trackDuration > 0
      ? Math.max(trackDuration, maxEnd)
      : Math.max(maxEnd + 60, 60);

  const minDeltaSec = roundCentis(Math.min(0, -minStart));
  const maxDeltaSec = roundCentis(Math.max(0, safeDuration - maxEnd));

  const preservedGapsSec: number[] = [];
  for (let i = 0; i < selected.length - 1; i++) {
    preservedGapsSec.push(roundCentis(selected[i + 1].startTime - selected[i].endTime));
  }

  return {
    count: selected.length,
    minStart: roundCentis(minStart),
    maxEnd: roundCentis(maxEnd),
    spanSec: roundCentis(Math.max(0, maxEnd - minStart)),
    minDeltaSec,
    maxDeltaSec,
    preservedGapsSec,
  };
}

/**
 * Returns chronological inter-cue gap measurements between consecutive selected cues.
 */
export function computeFlowGroupGaps(
  cues: readonly LyricCue[],
  selectedIds: readonly string[]
): FlowGapEntry[] {
  const selectedSet = new Set(selectedIds);
  const selected = sortLyricCues(cues.filter((c) => selectedSet.has(c.id)));
  const gaps: FlowGapEntry[] = [];
  for (let i = 0; i < selected.length - 1; i++) {
    gaps.push({
      fromId: selected[i].id,
      toId: selected[i + 1].id,
      gapSec: roundCentis(selected[i + 1].startTime - selected[i].endTime),
    });
  }
  return gaps;
}

/**
 * Shifts all selected lyric cues simultaneously by a single rigid delta, preserving every
 * selected cue's exact duration and the exact relative gap between all selected cues.
 *
 * When `snapEnabled` is true, snaps the anchor cue's target start time to the nearest beat
 * grid line and applies that single snapped delta rigidly to the entire selection.
 */
export function shiftSelectedCuesPreservingGaps(options: {
  cues: LyricCue[];
  selectedIds: readonly string[];
  rawDeltaSec: number;
  anchorCueId?: string | null;
  duration: number;
  grid?: LyricBeatGridConfig | ResolvedBeatGrid;
  snapEnabled?: boolean;
}): FlowGroupShiftResult {
  const {
    cues,
    selectedIds,
    rawDeltaSec,
    anchorCueId,
    duration,
    grid,
    snapEnabled = false,
  } = options;

  if (!Number.isFinite(rawDeltaSec) || cues.length === 0 || selectedIds.length === 0) {
    return {
      cues,
      appliedDeltaSec: 0,
      wasClamped: false,
      snappedAnchorSec: null,
      shiftedCount: 0,
    };
  }

  const bounds = computeFlowGroupBounds(cues, selectedIds, duration);
  if (!bounds) {
    return {
      cues,
      appliedDeltaSec: 0,
      wasClamped: false,
      snappedAnchorSec: null,
      shiftedCount: 0,
    };
  }

  const selectedSet = new Set(selectedIds);
  const sortedSelected = sortLyricCues(cues.filter((c) => selectedSet.has(c.id)));
  const anchorCue =
    (anchorCueId ? cues.find((c) => c.id === anchorCueId && selectedSet.has(c.id)) : null) ??
    sortedSelected[0];

  let candidateDelta = rawDeltaSec;
  let snappedAnchorSec: number | null = null;

  if (snapEnabled && grid && anchorCue) {
    const resolvedGrid = 'stepSec' in grid ? grid : resolveEffectiveBeatGrid(grid);
    const anchorMinStart = roundCentis(anchorCue.startTime + bounds.minDeltaSec);
    const anchorMaxStart = roundCentis(anchorCue.startTime + bounds.maxDeltaSec);
    const targetAnchorStart = anchorCue.startTime + rawDeltaSec;
    const snap = snapTimestampToBeatGrid(targetAnchorStart, resolvedGrid, {
      minTimeSec: anchorMinStart,
      maxTimeSec: anchorMaxStart,
    });
    snappedAnchorSec = snap.timeSec;
    candidateDelta = snap.timeSec - anchorCue.startTime;
  }

  const unclampedDelta = roundCentis(candidateDelta);
  const clampedDelta = roundCentis(
    Math.max(bounds.minDeltaSec, Math.min(bounds.maxDeltaSec, unclampedDelta))
  );
  const wasClamped = Math.abs(clampedDelta - unclampedDelta) > 0.005;

  if (clampedDelta === 0) {
    return {
      cues,
      appliedDeltaSec: 0,
      wasClamped,
      snappedAnchorSec,
      shiftedCount: 0,
    };
  }

  const shifted = cues.map((cue) => {
    if (!selectedSet.has(cue.id)) return cue;
    return {
      ...cue,
      startTime: roundCentis(cue.startTime + clampedDelta),
      endTime: roundCentis(cue.endTime + clampedDelta),
    };
  });

  return {
    cues: sortLyricCues(shifted),
    appliedDeltaSec: clampedDelta,
    wasClamped,
    snappedAnchorSec,
    shiftedCount: bounds.count,
  };
}

/**
 * Converts horizontal drag distance along the Flow Mode timing track into seconds (1:1 proportional).
 */
export function computeTrackDragDeltaSec(
  deltaPx: number,
  trackWidthPx: number,
  trackDurationSec: number
): number {
  if (!Number.isFinite(deltaPx) || deltaPx === 0) return 0;
  const safeWidth = Math.max(40, Number.isFinite(trackWidthPx) ? trackWidthPx : 320);
  const safeDuration = Math.max(1, Number.isFinite(trackDurationSec) ? trackDurationSec : 20);
  return roundCentis((deltaPx / safeWidth) * safeDuration);
}

/**
 * Converts pointer drag distance on a lyric card's Flow drag handle into seconds.
 * Supports both horizontal (left/right) and vertical (up/down) drags smoothly.
 */
export function computeCardDragDeltaSec(dx: number, dy: number, pxPerSec = 32): number {
  const safeDx = Number.isFinite(dx) ? dx : 0;
  const safeDy = Number.isFinite(dy) ? dy : 0;
  const dominant = Math.abs(safeDy) >= Math.abs(safeDx) ? safeDy : safeDx;
  const safeScale = Math.max(8, Number.isFinite(pxPerSec) ? pxPerSec : 32);
  return roundCentis(dominant / safeScale);
}

/**
 * Formats a signed Flow Mode timing shift in seconds (e.g. "+1.50s", "-0.50s", "0.00s").
 */
export function formatFlowDeltaSec(deltaSec: number): string {
  const safe = Number.isFinite(deltaSec) ? roundCentis(deltaSec) : 0;
  const sign = safe > 0 ? '+' : '';
  return `${sign}${safe.toFixed(2)}s`;
}
