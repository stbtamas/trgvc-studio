import type { LyricCue, TimelineMarker } from '../types';
import { formatTimecode } from './lyrics';
import type { WaveformWindow } from './waveformZoom';

export const MIN_CUE_DURATION_SEC = 0.3;
export const TIMELINE_PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5] as const;
export type TimelinePlaybackRate = (typeof TIMELINE_PLAYBACK_RATES)[number];

export interface TimelineRulerTick {
  timeSec: number;
  pct: number;
  major: boolean;
  label: string;
}

export type TimelineBeatGridSubdivision = 'half-beat' | 'beat' | 'bar';

export interface TimelineBeatMarker {
  timeSec: number;
  pct: number;
  beatNumber: number; // 1..4 within bar
  barNumber: number; // 1-indexed musical bar
  isDownbeat: boolean;
  isSubBeat?: boolean;
}

export interface TimelineBeatGridResult {
  markers: TimelineBeatMarker[];
  strideBeats: number; // 0.5 for half-beat, 1 for every beat, 2/4/8/16/32 when zoomed out
  beatPeriodSec: number;
  effectiveBpm: number;
  phaseOffsetMs: number;
}

export interface SnapTargetCandidate {
  timeSec: number;
  kind: 'beat' | 'trim' | 'marker' | 'cue';
}

export interface TimelineSnapResult {
  timeSec: number;
  snapped: boolean;
  snappedKind: SnapTargetCandidate['kind'] | null;
}

function roundMillis(value: number): number {
  const rounded = Math.round(value * 1000) / 1000;
  return rounded === 0 ? 0 : rounded;
}

function pickRulerStepSeconds(windowDuration: number): { majorStep: number; minorDivisor: number } {
  if (windowDuration <= 3) return { majorStep: 0.5, minorDivisor: 5 };
  if (windowDuration <= 8) return { majorStep: 1, minorDivisor: 4 };
  if (windowDuration <= 18) return { majorStep: 2, minorDivisor: 4 };
  if (windowDuration <= 40) return { majorStep: 5, minorDivisor: 5 };
  if (windowDuration <= 90) return { majorStep: 10, minorDivisor: 5 };
  if (windowDuration <= 200) return { majorStep: 30, minorDivisor: 3 };
  return { majorStep: 60, minorDivisor: 4 };
}

export function generateTimelineRulerTicks(window: WaveformWindow): TimelineRulerTick[] {
  if (window.windowDuration <= 0) return [];
  const { majorStep, minorDivisor } = pickRulerStepSeconds(window.windowDuration);
  const minorStep = majorStep / minorDivisor;
  const firstIdx = Math.ceil((window.startTime - 1e-6) / minorStep);
  const lastIdx = Math.floor((window.endTime + 1e-6) / minorStep);

  const ticks: TimelineRulerTick[] = [];
  for (let idx = firstIdx; idx <= lastIdx; idx++) {
    const timeSec = roundMillis(idx * minorStep);
    if (timeSec < window.startTime - 1e-4 || timeSec > window.endTime + 1e-4) continue;
    const pct = ((timeSec - window.startTime) / window.windowDuration) * 100;
    const isMajor = idx % minorDivisor === 0;
    ticks.push({
      timeSec,
      pct: Math.max(0, Math.min(100, pct)),
      major: isMajor,
      label: isMajor ? formatTimecode(Math.max(0, timeSec)).replace(/\.0$/, '') : '',
    });
  }
  return ticks;
}

const ADAPTIVE_BEAT_STRIDES = [1, 2, 4, 8, 16, 32] as const;

/**
 * Generates vertical beat grid lines for the visible timeline window from the active BPM
 * and phase offset. Automatically adapts musical stride (beats -> bars) on long tracks so
 * the visual beat grid stays legible and never disappears when zoomed out.
 */
export function buildTimelineBeatGrid(
  window: WaveformWindow,
  bpm: number,
  phaseOffsetMs = 0,
  maxMarkers = 160,
  subdivision: TimelineBeatGridSubdivision = 'beat'
): TimelineBeatGridResult {
  const safePhaseMs = Number.isFinite(phaseOffsetMs) ? Math.round(phaseOffsetMs) : 0;
  if (window.windowDuration <= 0 || !Number.isFinite(bpm) || bpm <= 0) {
    return {
      markers: [],
      strideBeats: 1,
      beatPeriodSec: 0.5,
      effectiveBpm: 120,
      phaseOffsetMs: safePhaseMs,
    };
  }

  const effectiveBpm = Math.max(40, Math.min(240, bpm));
  const beatPeriodSec = 60 / effectiveBpm;
  const phaseSec = safePhaseMs / 1000;
  const cap = Math.max(16, maxMarkers);

  const rawBeatSpan = window.windowDuration / beatPeriodSec;
  let strideBeats: number = 1;

  if (subdivision === 'bar') {
    strideBeats = 4;
    for (const candidate of [4, 8, 16, 32] as const) {
      if (rawBeatSpan / candidate + 2 <= cap) {
        strideBeats = candidate;
        break;
      }
      strideBeats = candidate;
    }
  } else if (subdivision === 'half-beat' && rawBeatSpan * 2 + 2 <= cap) {
    strideBeats = 0.5;
  } else {
    for (const candidate of ADAPTIVE_BEAT_STRIDES) {
      strideBeats = candidate;
      if (rawBeatSpan / candidate + 2 <= cap) {
        break;
      }
    }
  }

  const stepSec = beatPeriodSec * strideBeats;
  const firstStepIdx = Math.ceil((window.startTime - phaseSec - 1e-6) / stepSec);
  const lastStepIdx = Math.floor((window.endTime - phaseSec + 1e-6) / stepSec);
  const markers: TimelineBeatMarker[] = [];

  for (let stepIdx = firstStepIdx; stepIdx <= lastStepIdx; stepIdx++) {
    const timeSec = roundMillis(phaseSec + stepIdx * stepSec);
    if (timeSec < window.startTime - 1e-4 || timeSec > window.endTime + 1e-4) continue;
    const pct = ((timeSec - window.startTime) / window.windowDuration) * 100;

    const beatFloat = stepIdx * strideBeats;
    const isSubBeat = strideBeats === 0.5 && Math.abs(beatFloat - Math.round(beatFloat)) > 0.01;
    const wholeBeatIdx = Math.floor(beatFloat + 1e-6);
    const mod = ((wholeBeatIdx % 4) + 4) % 4;
    const barNumber = Math.floor(wholeBeatIdx / 4) + 1;

    markers.push({
      timeSec: Math.max(0, timeSec),
      pct: Math.max(0, Math.min(100, pct)),
      beatNumber: mod + 1,
      barNumber,
      isDownbeat: !isSubBeat && mod === 0,
      ...(isSubBeat ? { isSubBeat: true } : {}),
    });
  }

  return {
    markers,
    strideBeats,
    beatPeriodSec,
    effectiveBpm,
    phaseOffsetMs: safePhaseMs,
  };
}

export function generateTimelineBeatMarkers(
  window: WaveformWindow,
  bpm: number,
  phaseOffsetMs = 0,
  maxMarkers = 160,
  subdivision: TimelineBeatGridSubdivision = 'beat'
): TimelineBeatMarker[] {
  return buildTimelineBeatGrid(window, bpm, phaseOffsetMs, maxMarkers, subdivision).markers;
}

export function snapTimeToTimelineTargets(params: {
  rawTime: number;
  duration: number;
  windowDuration: number;
  bpm: number;
  phaseOffsetMs?: number;
  snapEnabled: boolean;
  extraTargets?: SnapTargetCandidate[];
  thresholdPx?: number;
  trackWidthPx?: number;
}): TimelineSnapResult {
  const safeDuration = Math.max(0, params.duration);
  const clampedRaw = Math.max(0, Math.min(safeDuration, params.rawTime));
  if (!params.snapEnabled || params.windowDuration <= 0) {
    return { timeSec: roundMillis(clampedRaw), snapped: false, snappedKind: null };
  }

  const trackPx = Math.max(120, params.trackWidthPx ?? 640);
  const tolPx = Math.max(4, params.thresholdPx ?? 10);
  const thresholdSec = (tolPx / trackPx) * params.windowDuration;

  let bestDist = thresholdSec;
  let bestTime = clampedRaw;
  let bestKind: SnapTargetCandidate['kind'] | null = null;

  if (Array.isArray(params.extraTargets)) {
    for (const candidate of params.extraTargets) {
      if (!Number.isFinite(candidate.timeSec)) continue;
      const dist = Math.abs(candidate.timeSec - clampedRaw);
      if (dist <= bestDist) {
        bestDist = dist;
        bestTime = candidate.timeSec;
        bestKind = candidate.kind;
      }
    }
  }

  if (Number.isFinite(params.bpm) && params.bpm > 0) {
    const beatPeriodSec = 60 / Math.max(40, Math.min(240, params.bpm));
    const phaseSec = (params.phaseOffsetMs ?? 0) / 1000;
    const nearestBeatIdx = Math.round((clampedRaw - phaseSec) / beatPeriodSec);
    const beatTime = Math.max(0, Math.min(safeDuration, phaseSec + nearestBeatIdx * beatPeriodSec));
    const dist = Math.abs(beatTime - clampedRaw);
    if (dist <= bestDist) {
      bestDist = dist;
      bestTime = beatTime;
      bestKind = 'beat';
    }
  }

  return {
    timeSec: roundMillis(Math.max(0, Math.min(safeDuration, bestTime))),
    snapped: bestKind !== null,
    snappedKind: bestKind,
  };
}

export function getWindowPercentForTime(timeSec: number, window: WaveformWindow): number {
  if (window.windowDuration <= 0) return 0;
  return ((timeSec - window.startTime) / window.windowDuration) * 100;
}

export function stepFrameTime(
  currentTime: number,
  direction: -1 | 1,
  fps: number,
  duration: number
): number {
  const frameStep = 1 / Math.max(1, fps);
  const max = Math.max(0, duration);
  return roundMillis(Math.max(0, Math.min(max, currentTime + direction * frameStep)));
}

export function stepBeatTime(
  currentTime: number,
  direction: -1 | 1,
  bpm: number,
  phaseOffsetMs: number,
  duration: number
): number {
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? Math.max(40, Math.min(240, bpm)) : 120;
  const beatPeriod = 60 / safeBpm;
  const phaseSec = (Number.isFinite(phaseOffsetMs) ? phaseOffsetMs : 0) / 1000;
  const epsilon = 0.02;
  const rawIdx = (currentTime - phaseSec) / beatPeriod;
  const targetIdx =
    direction > 0 ? Math.floor(rawIdx + epsilon) + 1 : Math.ceil(rawIdx - epsilon) - 1;
  const next = phaseSec + targetIdx * beatPeriod;
  return roundMillis(Math.max(0, Math.min(Math.max(0, duration), next)));
}

function splitTextAtRatio(text: string, ratio: number): [string, string] {
  const trimmed = text.trim();
  if (!trimmed) return ['Part 1', 'Part 2'];
  const words = trimmed.split(/\s+/);
  if (words.length <= 1) {
    return [trimmed, `${trimmed} (cont.)`];
  }
  const splitWordIdx = Math.max(1, Math.min(words.length - 1, Math.round(words.length * ratio)));
  return [words.slice(0, splitWordIdx).join(' '), words.slice(splitWordIdx).join(' ')];
}

export function findCueAtTime(cues: LyricCue[], timeSec: number): LyricCue | null {
  return (
    cues.find((cue) => timeSec >= cue.startTime - 0.02 && timeSec <= cue.endTime + 0.02) ?? null
  );
}

export function splitLyricCueAtTime(
  cues: LyricCue[],
  timeSec: number,
  newId?: string
): { cues: LyricCue[]; splitCueId: string | null } {
  const targetIdx = cues.findIndex(
    (cue) =>
      timeSec > cue.startTime + MIN_CUE_DURATION_SEC * 0.5 &&
      timeSec < cue.endTime - MIN_CUE_DURATION_SEC * 0.5
  );
  if (targetIdx === -1) {
    return { cues, splitCueId: null };
  }

  const target = cues[targetIdx];
  const splitPoint = roundMillis(
    Math.max(
      target.startTime + MIN_CUE_DURATION_SEC * 0.5,
      Math.min(target.endTime - MIN_CUE_DURATION_SEC * 0.5, timeSec)
    )
  );
  const ratio = (splitPoint - target.startTime) / Math.max(0.01, target.endTime - target.startTime);
  const [firstText, secondText] = splitTextAtRatio(target.text, ratio);

  const firstCue: LyricCue = {
    ...target,
    endTime: splitPoint,
    text: firstText,
  };
  const createdId = newId ?? `${target.id}-split-${Math.round(splitPoint * 100)}`;
  const secondCue: LyricCue = {
    id: createdId,
    startTime: splitPoint,
    endTime: target.endTime,
    text: secondText,
  };

  const next = [...cues];
  next.splice(targetIdx, 1, firstCue, secondCue);
  return { cues: next, splitCueId: createdId };
}

export function addLyricCueAtTime(
  cues: LyricCue[],
  timeSec: number,
  duration: number,
  id?: string
): { cues: LyricCue[]; createdId: string } {
  const safeDuration = Math.max(MIN_CUE_DURATION_SEC, duration);
  const start = roundMillis(Math.max(0, Math.min(safeDuration - MIN_CUE_DURATION_SEC, timeSec)));
  const nextCueAfter = cues
    .filter((c) => c.startTime > start + 0.05)
    .sort((a, b) => a.startTime - b.startTime)[0];
  const desiredEnd = start + 2.5;
  const maxEnd = nextCueAfter ? Math.min(safeDuration, nextCueAfter.startTime) : safeDuration;
  const end = roundMillis(Math.max(start + MIN_CUE_DURATION_SEC, Math.min(desiredEnd, maxEnd)));

  const createdId = id ?? `cue-${Math.round(start * 1000)}-${cues.length + 1}`;
  const created: LyricCue = {
    id: createdId,
    startTime: start,
    endTime: Math.min(safeDuration, Math.max(start + MIN_CUE_DURATION_SEC, end)),
    text: 'New lyric line',
  };

  return {
    cues: [...cues, created].sort((a, b) => a.startTime - b.startTime),
    createdId,
  };
}

export function moveLyricCue(
  cues: LyricCue[],
  cueId: string,
  nextStartTime: number,
  duration: number
): LyricCue[] {
  const safeDuration = Math.max(MIN_CUE_DURATION_SEC, duration);
  return cues
    .map((cue) => {
      if (cue.id !== cueId) return cue;
      const span = Math.max(MIN_CUE_DURATION_SEC, cue.endTime - cue.startTime);
      const clampedStart = roundMillis(
        Math.max(0, Math.min(Math.max(0, safeDuration - span), nextStartTime))
      );
      return {
        ...cue,
        startTime: clampedStart,
        endTime: roundMillis(Math.min(safeDuration, clampedStart + span)),
      };
    })
    .sort((a, b) => a.startTime - b.startTime);
}

export function resizeLyricCueEdge(
  cues: LyricCue[],
  cueId: string,
  edge: 'start' | 'end',
  nextTime: number,
  duration: number
): LyricCue[] {
  const safeDuration = Math.max(MIN_CUE_DURATION_SEC, duration);
  return cues.map((cue) => {
    if (cue.id !== cueId) return cue;
    if (edge === 'start') {
      const clampedStart = roundMillis(
        Math.max(0, Math.min(cue.endTime - MIN_CUE_DURATION_SEC, nextTime))
      );
      return { ...cue, startTime: clampedStart };
    }
    const clampedEnd = roundMillis(
      Math.min(safeDuration, Math.max(cue.startTime + MIN_CUE_DURATION_SEC, nextTime))
    );
    return { ...cue, endTime: clampedEnd };
  });
}

export function addTimelineMarker(
  markers: TimelineMarker[],
  timeSec: number,
  duration: number,
  label?: string
): TimelineMarker[] {
  const safeDuration = Math.max(0, duration);
  const clamped = roundMillis(Math.max(0, Math.min(safeDuration, timeSec)));
  const existingClose = markers.find((m) => Math.abs(m.timeSec - clamped) < 0.08);
  if (existingClose) {
    return markers;
  }
  const maxExistingNum = markers.reduce((max, m) => {
    const match = /^M(\d+)$/i.exec(m.label.trim());
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  const nextIdx = Math.max(markers.length + 1, maxExistingNum + 1);
  const marker: TimelineMarker = {
    id: `marker-${Math.round(clamped * 1000)}-${nextIdx}`,
    timeSec: clamped,
    label: label?.trim() || `M${nextIdx}`,
  };
  return [...markers, marker].sort((a, b) => a.timeSec - b.timeSec);
}

export function sanitizeTimelineMarkers(raw: unknown): TimelineMarker[] {
  if (!Array.isArray(raw)) return [];
  const valid: TimelineMarker[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<TimelineMarker>;
    if (typeof candidate.timeSec !== 'number' || !Number.isFinite(candidate.timeSec)) continue;
    valid.push({
      id:
        typeof candidate.id === 'string' && candidate.id.trim()
          ? candidate.id
          : `marker-${i + 1}`,
      timeSec: roundMillis(Math.max(0, candidate.timeSec)),
      label:
        typeof candidate.label === 'string' && candidate.label.trim()
          ? candidate.label.trim().slice(0, 24)
          : `M${i + 1}`,
    });
  }
  return valid.sort((a, b) => a.timeSec - b.timeSec);
}
