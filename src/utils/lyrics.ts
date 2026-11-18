import type { LyricCue } from '../types';

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const totalTenths = Math.floor(seconds * 10 + 1e-6);
  const mins = Math.floor(totalTenths / 600);
  const secs = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatShortTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function parseTimecode(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Accept raw seconds like "14.5"
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const val = Number(trimmed);
    return Number.isFinite(val) ? val : null;
  }

  // Accept MM:SS or MM:SS.ms or HH:MM:SS.ms
  const parts = trimmed.split(':');
  if (parts.length === 2) {
    const mins = Number(parts[0]);
    const secs = Number(parts[1].replace(',', '.'));
    if (Number.isFinite(mins) && Number.isFinite(secs) && mins >= 0 && secs >= 0 && secs < 60) {
      return Number((mins * 60 + secs).toFixed(2));
    }
  } else if (parts.length === 3) {
    const hrs = Number(parts[0]);
    const mins = Number(parts[1]);
    const secs = Number(parts[2].replace(',', '.'));
    if (
      Number.isFinite(hrs) &&
      Number.isFinite(mins) &&
      Number.isFinite(secs) &&
      hrs >= 0 &&
      mins >= 0 &&
      secs >= 0
    ) {
      return Number((hrs * 3600 + mins * 60 + secs).toFixed(2));
    }
  }
  return null;
}

export interface ActiveLyricState {
  current: LyricCue | null;
  previous: LyricCue | null;
  next: LyricCue | null;
  progress: number; // 0..1 through current cue
}

export function getActiveLyricState(cues: LyricCue[], currentTime: number): ActiveLyricState {
  if (cues.length === 0) {
    return { current: null, previous: null, next: null, progress: 0 };
  }

  const sorted = sortLyricCues(cues);

  for (let i = 0; i < sorted.length; i++) {
    const cue = sorted[i];
    if (currentTime >= cue.startTime && currentTime <= cue.endTime) {
      const duration = Math.max(0.1, cue.endTime - cue.startTime);
      const progress = Math.min(1, Math.max(0, (currentTime - cue.startTime) / duration));
      return {
        current: cue,
        previous: i > 0 ? sorted[i - 1] : null,
        next: i + 1 < sorted.length ? sorted[i + 1] : null,
        progress,
      };
    }
  }

  // Between cues: find nearest previous and upcoming cue
  let previous: LyricCue | null = null;
  let next: LyricCue | null = null;
  for (const cue of sorted) {
    if (cue.endTime < currentTime) {
      previous = cue;
    } else if (cue.startTime > currentTime && !next) {
      next = cue;
      break;
    }
  }

  return { current: null, previous, next, progress: 0 };
}

export const LYRIC_TRANSITION_TIMING = {
  enterSec: 0.24,
  exitSec: 0.22,
} as const;

export interface LyricTransitionItem {
  cue: LyricCue;
  progress: number;
  opacity: number;
  slideOffsetNorm: number;
  phase: 'entering' | 'steady' | 'exiting';
}

/**
 * Computes active and transitioning lyric cues at `currentTime` for smooth
 * cross-fade and vertical slide rendering without pulse or pre-cue spoilers.
 */
export function getLyricRenderTransitions(
  cues: LyricCue[],
  currentTime: number
): LyricTransitionItem[] {
  if (cues.length === 0 || !Number.isFinite(currentTime)) return [];

  const sorted = sortLyricCues(cues);
  const items: LyricTransitionItem[] = [];

  for (const cue of sorted) {
    const duration = Math.max(0.1, cue.endTime - cue.startTime);
    const enterDur = Math.min(LYRIC_TRANSITION_TIMING.enterSec, duration * 0.35);
    const exitDur = Math.min(LYRIC_TRANSITION_TIMING.exitSec, duration * 0.45);

    if (currentTime >= cue.startTime && currentTime <= cue.endTime) {
      const elapsed = currentTime - cue.startTime;
      const progress = Math.min(1, Math.max(0, elapsed / duration));
      if (elapsed < enterDur && enterDur > 0) {
        const raw = Math.min(1, Math.max(0, elapsed / enterDur));
        const eased = 1 - Math.pow(1 - raw, 3);
        items.push({
          cue,
          progress,
          opacity: Number(eased.toFixed(4)),
          slideOffsetNorm: Number((1 - eased).toFixed(4)),
          phase: 'entering',
        });
      } else {
        items.push({
          cue,
          progress,
          opacity: 1,
          slideOffsetNorm: 0,
          phase: 'steady',
        });
      }
    } else if (currentTime > cue.endTime && currentTime < cue.endTime + exitDur && exitDur > 0) {
      const outRaw = Math.min(1, Math.max(0, (currentTime - cue.endTime) / exitDur));
      const opacity = 0.5 * (1 + Math.cos(Math.PI * outRaw));
      if (opacity > 0.01) {
        items.push({
          cue,
          progress: 1,
          opacity: Number(opacity.toFixed(4)),
          slideOffsetNorm: Number((-(1 - opacity)).toFixed(4)),
          phase: 'exiting',
        });
      }
    }
  }

  if (items.length <= 2) return items;
  // Cap simultaneous layers to avoid multi-cue clutter on tightly overlapping edits
  return items.slice(-2);
}

export function sortLyricCues(cues: LyricCue[]): LyricCue[] {
  return [...cues].sort((a, b) => a.startTime - b.startTime || a.endTime - b.endTime);
}

/**
 * Parses standard .lrc or .srt or plain-line text into LyricCue[].
 */
export function parseLyricsText(raw: string, fallbackDuration = 30): LyricCue[] {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];

  // Check for LRC format: [00:12.34] Lyric text
  const lrcMatches: Array<{ time: number; text: string }> = [];
  const lrcRegex = /^\[(\d{1,2}:\d{2}(?:[.:]\d{1,3})?)\]\s*(.*)$/;
  for (const line of lines) {
    const m = line.match(lrcRegex);
    if (m) {
      const t = parseTimecode(m[1]);
      if (t !== null && m[2].trim().length > 0) {
        lrcMatches.push({ time: t, text: m[2].trim() });
      }
    }
  }

  if (lrcMatches.length > 0) {
    lrcMatches.sort((a, b) => a.time - b.time);
    return lrcMatches.map((entry, idx) => {
      const nextTime =
        idx + 1 < lrcMatches.length ? lrcMatches[idx + 1].time : entry.time + 3.5;
      return {
        id: `lrc-${idx}-${Math.round(entry.time * 100)}`,
        startTime: Number(entry.time.toFixed(2)),
        endTime: Number(Math.max(entry.time + 0.5, nextTime - 0.1).toFixed(2)),
        text: entry.text,
      };
    });
  }

  // Fallback: plain lines distributed evenly across fallbackDuration
  const step = Math.max(1.5, fallbackDuration / lines.length);
  return lines.map((text, idx) => {
    const start = Number((idx * step).toFixed(2));
    const end = Number(((idx + 1) * step - 0.15).toFixed(2));
    return {
      id: `line-${idx}`,
      startTime: start,
      endTime: Math.max(start + 0.5, end),
      text,
    };
  });
}

export function formatSrt(cues: LyricCue[]): string {
  const sorted = sortLyricCues(cues);
  const toSrtTimestamp = (sec: number): string => {
    const totalMs = Math.max(0, Math.round(sec * 1000));
    const ms = totalMs % 1000;
    const totalSec = Math.floor(totalMs / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  };

  return sorted
    .map((cue, idx) => `${idx + 1}\n${toSrtTimestamp(cue.startTime)} --> ${toSrtTimestamp(cue.endTime)}\n${cue.text}`)
    .join('\n\n');
}

/**
 * Shifts all lyric cue timestamps by `deltaSec`, preserving minimum 0.3s duration
 * and clamping start times to >= 0 (and within `maxDuration` when provided).
 */
export function shiftLyricCues(
  cues: LyricCue[],
  deltaSec: number,
  maxDuration?: number
): LyricCue[] {
  if (!Number.isFinite(deltaSec) || deltaSec === 0) return cues;
  const cap = Number.isFinite(maxDuration) && (maxDuration ?? 0) > 0 ? (maxDuration as number) : null;

  return cues.map((cue) => {
    const duration = Math.max(0.3, cue.endTime - cue.startTime);
    let nextStart = Number(Math.max(0, cue.startTime + deltaSec).toFixed(2));
    if (cap !== null) {
      nextStart = Number(Math.min(Math.max(0, cap - 0.3), nextStart).toFixed(2));
    }
    const rawEnd = Number((nextStart + duration).toFixed(2));
    const nextEnd = cap !== null ? Number(Math.min(cap, Math.max(nextStart + 0.3, rawEnd)).toFixed(2)) : rawEnd;
    return {
      ...cue,
      startTime: nextStart,
      endTime: nextEnd,
    };
  });
}

/**
 * Duplicates a single lyric cue immediately after its end time.
 */
export function duplicateLyricCue(
  cues: LyricCue[],
  targetId: string,
  maxDuration?: number
): LyricCue[] {
  const source = cues.find((c) => c.id === targetId);
  if (!source) return cues;
  const span = Math.max(0.5, source.endTime - source.startTime);
  const cap = Number.isFinite(maxDuration) && (maxDuration ?? 0) > 0 ? (maxDuration as number) : null;
  let nextStart = Number((source.endTime + 0.2).toFixed(2));
  if (cap !== null && nextStart + 0.4 > cap) {
    nextStart = Number(Math.max(0, cap - Math.min(span, 1.5)).toFixed(2));
  }
  const rawEnd = Number((nextStart + span).toFixed(2));
  const nextEnd = cap !== null ? Number(Math.min(cap, Math.max(nextStart + 0.3, rawEnd)).toFixed(2)) : rawEnd;
  const copy: LyricCue = {
    id: `cue-copy-${Date.now()}-${Math.round(nextStart * 100)}`,
    startTime: nextStart,
    endTime: nextEnd,
    text: source.text,
  };
  return sortLyricCues([...cues, copy]);
}

