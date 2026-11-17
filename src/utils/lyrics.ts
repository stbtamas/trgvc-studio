import type { LyricCue } from '../types';

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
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
    const ms = Math.round((sec % 1) * 1000);
    const totalSec = Math.floor(sec);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  };

  return sorted
    .map((cue, idx) => `${idx + 1}\n${toSrtTimestamp(cue.startTime)} --> ${toSrtTimestamp(cue.endTime)}\n${cue.text}`)
    .join('\n\n');
}
