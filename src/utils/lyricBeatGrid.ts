import type { LyricCue } from '../types';
import { sortLyricCues } from './lyrics';
import {
  MIN_CUE_DURATION_SEC,
  addLyricCueAtTime,
  moveLyricCue,
  resizeLyricCueEdge,
  splitLyricCueAtTime,
} from './timelineEditor';

export type LyricGridDivision = 'half-beat' | 'beat' | 'bar';

export interface LyricGridDivisionMeta {
  id: LyricGridDivision;
  shortLabel: string;
  label: string;
  beatsPerStep: number;
}

export const LYRIC_GRID_DIVISIONS: readonly LyricGridDivisionMeta[] = [
  { id: 'half-beat', shortLabel: '1/2', label: '1/2 Beat', beatsPerStep: 0.5 },
  { id: 'beat', shortLabel: '1 Beat', label: '1 Beat', beatsPerStep: 1 },
  { id: 'bar', shortLabel: 'Bar', label: '1 Bar', beatsPerStep: 4 },
] as const;

export interface LyricBeatGridConfig {
  bpm: number;
  beatOriginSec?: number;
  beatPhaseOffsetMs?: number;
  division?: LyricGridDivision;
  duration: number;
}

export interface ResolvedBeatGrid {
  bpm: number;
  beatPeriodSec: number;
  stepSec: number;
  originSec: number;
  division: LyricGridDivision;
  duration: number;
}

export interface BeatGridSnapResult {
  timeSec: number;
  rawTimeSec: number;
  deltaMs: number;
  gridIndex: number;
  snapped: boolean;
}

export interface CueGridEditResult {
  cues: LyricCue[];
  snap: BeatGridSnapResult | null;
  createdId?: string;
  splitCueId?: string | null;
}

export interface BatchGridSnapResult {
  cues: LyricCue[];
  adjustedCount: number;
  avgDeltaMs: number;
}

const ZERO_ORIGIN_JITTER_SEC = 0.025;

function roundCentis(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

export function getDivisionMeta(division: LyricGridDivision): LyricGridDivisionMeta {
  return LYRIC_GRID_DIVISIONS.find((d) => d.id === division) ?? LYRIC_GRID_DIVISIONS[1];
}

/**
 * Formats seconds for lyric cue inputs without floor-truncation artifacts.
 * Shows MM:SS.x when on an exact tenth and MM:SS.xx when hundredths are non-zero.
 */
export function formatCueTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const totalCentis = Math.round(seconds * 100);
  const mins = Math.floor(totalCentis / 6000);
  const secs = Math.floor((totalCentis % 6000) / 100);
  const centis = totalCentis % 100;
  const frac = centis % 10 === 0 ? String(centis / 10) : String(centis).padStart(2, '0');
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${frac}`;
}

/**
 * Computes the effective combined phase offset in ms for timeline beat grid markers,
 * combining detected PCM beat origin with the user's manual phase alignment offset.
 */
export function resolveCombinedBeatPhaseMs(
  bpm: number,
  beatOriginSec = 0,
  beatPhaseOffsetMs = 0
): number {
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? Math.max(40, Math.min(240, bpm)) : 120;
  const beatPeriodSec = 60 / safeBpm;
  const normalizedOrigin = normalizeDetectedOriginSec(beatOriginSec, beatPeriodSec);
  const manualMs = Number.isFinite(beatPhaseOffsetMs) ? beatPhaseOffsetMs : 0;
  return Math.round(normalizedOrigin * 1000 + manualMs);
}

function normalizeDetectedOriginSec(beatOriginSec: number, beatPeriodSec: number): number {
  if (!Number.isFinite(beatOriginSec) || beatPeriodSec <= 0) return 0;
  const mod = ((beatOriginSec % beatPeriodSec) + beatPeriodSec) % beatPeriodSec;
  if (mod <= ZERO_ORIGIN_JITTER_SEC || beatPeriodSec - mod <= ZERO_ORIGIN_JITTER_SEC) {
    return 0;
  }
  return mod;
}

/**
 * Resolves the active musical beat grid from estimated track BPM, detected PCM beat origin,
 * manual phase offset, and chosen grid subdivision.
 */
export function resolveEffectiveBeatGrid(config: LyricBeatGridConfig): ResolvedBeatGrid {
  const safeBpm =
    Number.isFinite(config.bpm) && config.bpm > 0
      ? Math.max(40, Math.min(240, config.bpm))
      : 120;
  const beatPeriodSec = 60 / safeBpm;
  const division = config.division ?? 'beat';
  const divisionMeta = getDivisionMeta(division);
  const stepSec = beatPeriodSec * divisionMeta.beatsPerStep;

  const detectedOrigin = normalizeDetectedOriginSec(config.beatOriginSec ?? 0, beatPeriodSec);
  const manualOffsetSec = (Number.isFinite(config.beatPhaseOffsetMs) ? config.beatPhaseOffsetMs! : 0) / 1000;
  const rawOrigin = detectedOrigin + manualOffsetSec;
  const originSec = ((rawOrigin % stepSec) + stepSec) % stepSec;

  const safeDuration = Number.isFinite(config.duration) && config.duration > 0 ? config.duration : 0;

  return {
    bpm: Math.round(safeBpm),
    beatPeriodSec,
    stepSec,
    originSec,
    division,
    duration: safeDuration,
  };
}

/**
 * Aligns an arbitrary timestamp to the nearest estimated beat grid line within [0, duration].
 */
export function snapTimestampToBeatGrid(
  rawTimeSec: number,
  config: LyricBeatGridConfig | ResolvedBeatGrid,
  options?: { minTimeSec?: number; maxTimeSec?: number }
): BeatGridSnapResult {
  const grid = 'stepSec' in config ? config : resolveEffectiveBeatGrid(config);
  const minBound = Math.max(0, options?.minTimeSec ?? 0);
  const maxBound =
    options?.maxTimeSec !== undefined
      ? Math.max(minBound, options.maxTimeSec)
      : grid.duration > 0
        ? Math.max(minBound, grid.duration)
        : Number.POSITIVE_INFINITY;

  const clampedRaw = Math.max(
    minBound,
    Math.min(maxBound, Number.isFinite(rawTimeSec) ? rawTimeSec : 0)
  );

  if (grid.stepSec <= 0) {
    const clean = roundCentis(clampedRaw);
    return {
      timeSec: clean,
      rawTimeSec: roundCentis(clampedRaw),
      deltaMs: 0,
      gridIndex: 1,
      snapped: false,
    };
  }

  let idx = Math.round((clampedRaw - grid.originSec) / grid.stepSec);
  let candidate = grid.originSec + idx * grid.stepSec;

  // Keep snapped beat strictly inside [minBound, maxBound] by choosing the nearest in-bounds beat
  if (candidate < minBound - 1e-6) {
    idx = Math.ceil((minBound - grid.originSec - 1e-6) / grid.stepSec);
    candidate = grid.originSec + idx * grid.stepSec;
  }
  if (Number.isFinite(maxBound) && candidate > maxBound + 1e-6) {
    idx = Math.floor((maxBound - grid.originSec + 1e-6) / grid.stepSec);
    candidate = grid.originSec + idx * grid.stepSec;
  }

  // If no grid line exists inside a very tight [minBound, maxBound] interval, clamp cleanly
  if (candidate < minBound - 1e-6 || (Number.isFinite(maxBound) && candidate > maxBound + 1e-6)) {
    const fallback = roundCentis(clampedRaw);
    return {
      timeSec: fallback,
      rawTimeSec: roundCentis(clampedRaw),
      deltaMs: 0,
      gridIndex: Math.max(1, Math.round((fallback - grid.originSec) / grid.stepSec) + 1),
      snapped: false,
    };
  }

  const snappedSec = roundCentis(
    Math.max(minBound, Number.isFinite(maxBound) ? Math.min(maxBound, candidate) : candidate)
  );
  const deltaMs = Math.round((snappedSec - clampedRaw) * 1000);

  return {
    timeSec: snappedSec,
    rawTimeSec: roundCentis(clampedRaw),
    deltaMs,
    gridIndex: Math.max(1, idx + 1),
    snapped: true,
  };
}

/**
 * Updates a lyric cue's startTime or endTime from manual user input, snapping to the nearest
 * estimated beat when `snapEnabled` is true and preserving minimum cue duration (0.3s).
 */
export function applyLyricTimestampEdit(params: {
  cues: LyricCue[];
  cueId: string;
  field: 'startTime' | 'endTime';
  rawTimeSec: number;
  grid: LyricBeatGridConfig;
  snapEnabled: boolean;
}): CueGridEditResult {
  const { cues, cueId, field, rawTimeSec, grid, snapEnabled } = params;
  const target = cues.find((c) => c.id === cueId);
  if (!target) {
    return { cues, snap: null };
  }

  const resolved = resolveEffectiveBeatGrid(grid);
  const maxDur = resolved.duration > 0 ? resolved.duration : Math.max(target.endTime, rawTimeSec + 1);

  if (field === 'startTime') {
    const maxStart = Math.max(0, maxDur - MIN_CUE_DURATION_SEC);
    const snap = snapEnabled
      ? snapTimestampToBeatGrid(rawTimeSec, resolved, { minTimeSec: 0, maxTimeSec: maxStart })
      : null;
    const nextStart = snap
      ? snap.timeSec
      : roundCentis(Math.max(0, Math.min(maxStart, rawTimeSec)));

    let nextEnd = target.endTime;
    if (nextEnd < nextStart + MIN_CUE_DURATION_SEC) {
      if (snapEnabled) {
        const endSnap = snapTimestampToBeatGrid(nextStart + Math.max(MIN_CUE_DURATION_SEC, resolved.stepSec), resolved, {
          minTimeSec: nextStart + MIN_CUE_DURATION_SEC,
          maxTimeSec: maxDur,
        });
        nextEnd = Math.max(nextStart + MIN_CUE_DURATION_SEC, endSnap.timeSec);
      } else {
        nextEnd = roundCentis(Math.min(maxDur, nextStart + MIN_CUE_DURATION_SEC));
      }
    }

    const nextCues = sortLyricCues(
      cues.map((cue) =>
        cue.id === cueId ? { ...cue, startTime: nextStart, endTime: roundCentis(nextEnd) } : cue
      )
    );
    return { cues: nextCues, snap };
  }

  // field === 'endTime'
  const minEnd = Math.min(maxDur, target.startTime + MIN_CUE_DURATION_SEC);
  const snap = snapEnabled
    ? snapTimestampToBeatGrid(rawTimeSec, resolved, { minTimeSec: minEnd, maxTimeSec: maxDur })
    : null;
  const nextEnd = snap
    ? snap.timeSec
    : roundCentis(Math.min(maxDur, Math.max(minEnd, rawTimeSec)));

  const nextCues = cues.map((cue) =>
    cue.id === cueId ? { ...cue, endTime: nextEnd } : cue
  );
  return { cues: nextCues, snap };
}

/**
 * Stamps a lyric cue's start time to the current playhead, snapping to the nearest estimated beat
 * when Snap to Grid is active while preserving cue length within track duration.
 */
export function stampLyricCueToPlayhead(params: {
  cues: LyricCue[];
  cueId: string;
  playheadSec: number;
  grid: LyricBeatGridConfig;
  snapEnabled: boolean;
}): CueGridEditResult {
  const { cues, cueId, playheadSec, grid, snapEnabled } = params;
  const target = cues.find((c) => c.id === cueId);
  if (!target) return { cues, snap: null };

  const resolved = resolveEffectiveBeatGrid(grid);
  const span = Math.max(1.2, target.endTime - target.startTime);
  const maxDur = resolved.duration > 0 ? resolved.duration : Math.max(playheadSec + span, target.endTime);
  const maxStart = Math.max(0, maxDur - MIN_CUE_DURATION_SEC);

  const snap = snapEnabled
    ? snapTimestampToBeatGrid(playheadSec, resolved, { minTimeSec: 0, maxTimeSec: maxStart })
    : null;
  const nextStart = snap
    ? snap.timeSec
    : roundCentis(Math.max(0, Math.min(maxStart, playheadSec)));
  const rawEnd = Math.min(maxDur, nextStart + span);
  const nextEnd = snapEnabled
    ? snapTimestampToBeatGrid(rawEnd, resolved, {
        minTimeSec: Math.min(maxDur, nextStart + MIN_CUE_DURATION_SEC),
        maxTimeSec: maxDur,
      }).timeSec
    : roundCentis(Math.max(nextStart + MIN_CUE_DURATION_SEC, rawEnd));

  const nextCues = sortLyricCues(
    cues.map((cue) =>
      cue.id === cueId ? { ...cue, startTime: nextStart, endTime: nextEnd } : cue
    )
  );
  return { cues: nextCues, snap };
}

/**
 * Moves a lyric cue on the timeline, snapping its start edge to the nearest estimated beat
 * when Snap to Grid is enabled.
 */
export function moveLyricCueWithBeatGrid(params: {
  cues: LyricCue[];
  cueId: string;
  proposedStartSec: number;
  grid: LyricBeatGridConfig;
  snapEnabled: boolean;
}): CueGridEditResult {
  const { cues, cueId, proposedStartSec, grid, snapEnabled } = params;
  const target = cues.find((c) => c.id === cueId);
  if (!target) return { cues, snap: null };

  const resolved = resolveEffectiveBeatGrid(grid);
  const span = Math.max(MIN_CUE_DURATION_SEC, target.endTime - target.startTime);
  const maxDur = Math.max(MIN_CUE_DURATION_SEC, resolved.duration);
  const maxStart = Math.max(0, maxDur - span);

  const snap = snapEnabled
    ? snapTimestampToBeatGrid(proposedStartSec, resolved, { minTimeSec: 0, maxTimeSec: maxStart })
    : null;
  const finalStart = snap ? snap.timeSec : proposedStartSec;

  return {
    cues: moveLyricCue(cues, cueId, finalStart, maxDur),
    snap,
  };
}

/**
 * Resizes a lyric cue's start or end edge on the timeline, snapping to the nearest estimated beat
 * when Snap to Grid is enabled.
 */
export function resizeLyricCueWithBeatGrid(params: {
  cues: LyricCue[];
  cueId: string;
  edge: 'start' | 'end';
  proposedTimeSec: number;
  grid: LyricBeatGridConfig;
  snapEnabled: boolean;
}): CueGridEditResult {
  const { cues, cueId, edge, proposedTimeSec, grid, snapEnabled } = params;
  const target = cues.find((c) => c.id === cueId);
  if (!target) return { cues, snap: null };

  const resolved = resolveEffectiveBeatGrid(grid);
  const maxDur = Math.max(MIN_CUE_DURATION_SEC, resolved.duration);

  const bounds =
    edge === 'start'
      ? { minTimeSec: 0, maxTimeSec: Math.max(0, target.endTime - MIN_CUE_DURATION_SEC) }
      : {
          minTimeSec: Math.min(maxDur, target.startTime + MIN_CUE_DURATION_SEC),
          maxTimeSec: maxDur,
        };

  const snap = snapEnabled
    ? snapTimestampToBeatGrid(proposedTimeSec, resolved, bounds)
    : null;
  const finalTime = snap ? snap.timeSec : proposedTimeSec;

  return {
    cues: resizeLyricCueEdge(cues, cueId, edge, finalTime, maxDur),
    snap,
  };
}

/**
 * Adds a new lyric cue at `rawTimeSec`, snapping start and default end timestamps to the
 * nearest estimated beats when Snap to Grid is enabled.
 */
export function addLyricCueWithBeatGrid(params: {
  cues: LyricCue[];
  rawTimeSec: number;
  grid: LyricBeatGridConfig;
  snapEnabled: boolean;
  id?: string;
}): CueGridEditResult {
  const { cues, rawTimeSec, grid, snapEnabled, id } = params;
  const resolved = resolveEffectiveBeatGrid(grid);
  const maxDur = Math.max(MIN_CUE_DURATION_SEC, resolved.duration || rawTimeSec + 3);

  const snap = snapEnabled
    ? snapTimestampToBeatGrid(rawTimeSec, resolved, {
        minTimeSec: 0,
        maxTimeSec: Math.max(0, maxDur - MIN_CUE_DURATION_SEC),
      })
    : null;
  const startTime = snap ? snap.timeSec : rawTimeSec;

  const added = addLyricCueAtTime(cues, startTime, maxDur, id);
  if (!snapEnabled) {
    return { cues: added.cues, snap: null, createdId: added.createdId };
  }

  // Also align the newly inserted cue's end boundary cleanly onto the beat grid without overlapping next cue
  const created = added.cues.find((c) => c.id === added.createdId);
  if (!created) {
    return { cues: added.cues, snap, createdId: added.createdId };
  }

  const nextCueAfter = added.cues.find(
    (c) => c.id !== created.id && c.startTime > created.startTime + 0.05
  );
  const maxEnd = nextCueAfter ? Math.min(maxDur, nextCueAfter.startTime) : maxDur;
  const minEnd = Math.min(maxEnd, created.startTime + MIN_CUE_DURATION_SEC);
  const endSnap = snapTimestampToBeatGrid(created.endTime, resolved, {
    minTimeSec: minEnd,
    maxTimeSec: maxEnd,
  });

  const aligned = added.cues.map((c) =>
    c.id === created.id ? { ...c, endTime: Math.max(minEnd, endSnap.timeSec) } : c
  );
  return { cues: aligned, snap, createdId: added.createdId };
}

/**
 * Splits a lyric cue at `rawTimeSec`, snapping the split point to the nearest beat inside the cue
 * when Snap to Grid is active.
 */
export function splitLyricCueWithBeatGrid(params: {
  cues: LyricCue[];
  rawTimeSec: number;
  grid: LyricBeatGridConfig;
  snapEnabled: boolean;
  newId?: string;
}): CueGridEditResult {
  const { cues, rawTimeSec, grid, snapEnabled, newId } = params;
  const target = cues.find(
    (cue) =>
      rawTimeSec > cue.startTime + MIN_CUE_DURATION_SEC * 0.5 &&
      rawTimeSec < cue.endTime - MIN_CUE_DURATION_SEC * 0.5
  );
  if (!target) {
    return { cues, snap: null, splitCueId: null };
  }

  const resolved = resolveEffectiveBeatGrid(grid);
  const snap = snapEnabled
    ? snapTimestampToBeatGrid(rawTimeSec, resolved, {
        minTimeSec: target.startTime + MIN_CUE_DURATION_SEC * 0.5 + 0.01,
        maxTimeSec: target.endTime - MIN_CUE_DURATION_SEC * 0.5 - 0.01,
      })
    : null;
  const splitTime = snap && snap.snapped ? snap.timeSec : rawTimeSec;
  const res = splitLyricCueAtTime(cues, splitTime, newId);

  return {
    cues: res.cues,
    snap: res.splitCueId ? snap : null,
    splitCueId: res.splitCueId,
  };
}

/**
 * Steps all lyric cues forward or backward by 1 beat grid division and locks them to the grid.
 */
export function stepAllLyricCuesByGrid(
  cues: LyricCue[],
  direction: -1 | 1,
  grid: LyricBeatGridConfig
): BatchGridSnapResult {
  if (cues.length === 0) return { cues, adjustedCount: 0, avgDeltaMs: 0 };
  const resolved = resolveEffectiveBeatGrid(grid);
  const delta = direction * resolved.stepSec;
  const maxDur = resolved.duration > 0 ? resolved.duration : Number.POSITIVE_INFINITY;

  const shifted = cues.map((cue) => {
    const span = Math.max(MIN_CUE_DURATION_SEC, cue.endTime - cue.startTime);
    const maxStart = Number.isFinite(maxDur) ? Math.max(0, maxDur - span) : Number.POSITIVE_INFINITY;
    const rawStart = Math.max(0, Math.min(maxStart, cue.startTime + delta));
    const snappedStart = snapTimestampToBeatGrid(rawStart, resolved, {
      minTimeSec: 0,
      maxTimeSec: maxStart,
    }).timeSec;
    const rawEnd = Math.min(maxDur, snappedStart + span);
    const snappedEnd = snapTimestampToBeatGrid(rawEnd, resolved, {
      minTimeSec: Math.min(maxDur, snappedStart + MIN_CUE_DURATION_SEC),
      maxTimeSec: maxDur,
    }).timeSec;
    return {
      ...cue,
      startTime: snappedStart,
      endTime: Math.max(roundCentis(snappedStart + MIN_CUE_DURATION_SEC), snappedEnd),
    };
  });

  const sorted = sortLyricCues(shifted);
  let adjustedCount = 0;
  let totalDeltaMs = 0;
  for (let i = 0; i < sorted.length; i++) {
    const orig = cues.find((c) => c.id === sorted[i].id);
    if (!orig) continue;
    const dStart = Math.abs(sorted[i].startTime - orig.startTime);
    const dEnd = Math.abs(sorted[i].endTime - orig.endTime);
    if (dStart >= 0.005 || dEnd >= 0.005) {
      adjustedCount++;
      totalDeltaMs += dStart * 1000;
    }
  }

  return {
    cues: sorted,
    adjustedCount,
    avgDeltaMs: adjustedCount > 0 ? Math.round(totalDeltaMs / adjustedCount) : 0,
  };
}

/**
 * Quantizes every lyric cue's start and end timestamps to the nearest estimated beat
 * on the resolved audio beat grid while preventing cue inversions or overlaps.
 */
export function snapAllLyricCuesToBeatGrid(
  cues: LyricCue[],
  grid: LyricBeatGridConfig
): BatchGridSnapResult {
  if (cues.length === 0) {
    return { cues, adjustedCount: 0, avgDeltaMs: 0 };
  }

  const resolved = resolveEffectiveBeatGrid(grid);
  const sorted = sortLyricCues(cues);
  const maxDur = resolved.duration > 0 ? resolved.duration : Number.POSITIVE_INFINITY;

  const snappedList: LyricCue[] = sorted.map((cue) => {
    const maxStart = Number.isFinite(maxDur)
      ? Math.max(0, maxDur - MIN_CUE_DURATION_SEC)
      : Number.POSITIVE_INFINITY;
    const startSnap = snapTimestampToBeatGrid(cue.startTime, resolved, {
      minTimeSec: 0,
      maxTimeSec: maxStart,
    });
    const minEnd = Number.isFinite(maxDur)
      ? Math.min(maxDur, startSnap.timeSec + MIN_CUE_DURATION_SEC)
      : startSnap.timeSec + MIN_CUE_DURATION_SEC;
    const endSnap = snapTimestampToBeatGrid(cue.endTime, resolved, {
      minTimeSec: minEnd,
      maxTimeSec: maxDur,
    });

    return {
      ...cue,
      startTime: startSnap.timeSec,
      endTime: Math.max(roundCentis(minEnd), endSnap.timeSec),
    };
  });

  // Prevent adjacent cue overlap introduced purely by snapping endTime up onto next cue's beat
  for (let i = 0; i < snappedList.length - 1; i++) {
    const current = snappedList[i];
    const next = snappedList[i + 1];
    if (current.endTime > next.startTime && next.startTime >= current.startTime + MIN_CUE_DURATION_SEC) {
      snappedList[i] = { ...current, endTime: next.startTime };
    }
  }

  let adjustedCount = 0;
  let totalDeltaMs = 0;
  for (let i = 0; i < snappedList.length; i++) {
    const before = sorted[i];
    const after = snappedList[i];
    const startDiff = Math.abs(after.startTime - before.startTime);
    const endDiff = Math.abs(after.endTime - before.endTime);
    if (startDiff >= 0.005 || endDiff >= 0.005) {
      adjustedCount++;
      totalDeltaMs += Math.max(startDiff, endDiff) * 1000;
    }
  }

  return {
    cues: snappedList,
    adjustedCount,
    avgDeltaMs: adjustedCount > 0 ? Math.round(totalDeltaMs / adjustedCount) : 0,
  };
}

/**
 * Formats a concise human-readable feedback string for a snapped timestamp edit.
 */
export function formatBeatGridSnapLabel(
  snap: BeatGridSnapResult,
  division: LyricGridDivision = 'beat'
): string {
  const unit = division === 'bar' ? 'Bar' : division === 'half-beat' ? '1/2 Beat' : 'Beat';
  const sign = snap.deltaMs > 0 ? '+' : '';
  const deltaText = snap.deltaMs === 0 ? 'exact' : `${sign}${snap.deltaMs}ms`;
  return `Snapped to ${unit} #${snap.gridIndex} (${deltaText})`;
}
