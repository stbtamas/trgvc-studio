import type { AudioTrimRange } from '../types';

export const MIN_AUDIO_TRIM_SECONDS = 1.0;

export const DEFAULT_AUDIO_TRIM: AudioTrimRange = {
  startSec: 0,
  endSec: null,
};

export interface ResolvedAudioTrim {
  startSec: number;
  endSec: number;
  trimmedDuration: number;
  isTrimmed: boolean;
}

function roundTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

export function normalizeAudioTrimRange(
  raw: Partial<AudioTrimRange> | null | undefined,
  fallback: AudioTrimRange = DEFAULT_AUDIO_TRIM
): AudioTrimRange {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }

  const startSec =
    typeof raw.startSec === 'number' && Number.isFinite(raw.startSec)
      ? Math.max(0, roundTenth(raw.startSec))
      : fallback.startSec;

  let endSec: number | null;
  if (raw.endSec === null) {
    endSec = null;
  } else if (typeof raw.endSec === 'number' && Number.isFinite(raw.endSec) && raw.endSec > 0) {
    const roundedEnd = roundTenth(raw.endSec);
    endSec = roundedEnd > startSec ? roundedEnd : null;
  } else {
    endSec = fallback.endSec;
  }

  return { startSec, endSec };
}

export function resolveAudioTrimRange(
  trim: Partial<AudioTrimRange> | null | undefined,
  trackDuration: number
): ResolvedAudioTrim {
  const safeDuration =
    typeof trackDuration === 'number' && Number.isFinite(trackDuration) && trackDuration > 0
      ? Math.max(0, trackDuration)
      : 0;

  if (safeDuration <= 0) {
    return {
      startSec: 0,
      endSec: 0,
      trimmedDuration: 0,
      isTrimmed: false,
    };
  }

  const minSpan = Math.min(MIN_AUDIO_TRIM_SECONDS, safeDuration);
  const rawStart =
    typeof trim?.startSec === 'number' && Number.isFinite(trim.startSec) ? trim.startSec : 0;
  const maxStart = Math.max(0, safeDuration - minSpan);
  const startSec = roundTenth(Math.min(maxStart, Math.max(0, rawStart)));

  const rawEnd =
    typeof trim?.endSec === 'number' && Number.isFinite(trim.endSec)
      ? trim.endSec
      : safeDuration;
  const minEnd = Math.min(safeDuration, startSec + minSpan);
  const endSec = roundTenth(Math.min(safeDuration, Math.max(minEnd, rawEnd)));
  const trimmedDuration = Math.max(0, roundTenth(endSec - startSec));
  const isTrimmed = startSec > 0.05 || endSec < safeDuration - 0.05;

  return {
    startSec,
    endSec,
    trimmedDuration,
    isTrimmed,
  };
}

export function updateAudioTrimStart(
  currentTrim: AudioTrimRange,
  nextStartSec: number,
  trackDuration: number
): AudioTrimRange {
  const resolved = resolveAudioTrimRange(currentTrim, trackDuration);
  if (trackDuration <= 0) return DEFAULT_AUDIO_TRIM;

  const minSpan = Math.min(MIN_AUDIO_TRIM_SECONDS, trackDuration);
  const safeInput = Number.isFinite(nextStartSec) ? nextStartSec : resolved.startSec;
  const maxStart = Math.max(0, resolved.endSec - minSpan);
  const clampedStart = roundTenth(Math.min(maxStart, Math.max(0, safeInput)));

  return {
    startSec: clampedStart,
    endSec: currentTrim.endSec === null ? null : resolved.endSec,
  };
}

export function updateAudioTrimEnd(
  currentTrim: AudioTrimRange,
  nextEndSec: number,
  trackDuration: number
): AudioTrimRange {
  const resolved = resolveAudioTrimRange(currentTrim, trackDuration);
  if (trackDuration <= 0) return DEFAULT_AUDIO_TRIM;

  const minSpan = Math.min(MIN_AUDIO_TRIM_SECONDS, trackDuration);
  const safeInput = Number.isFinite(nextEndSec) ? nextEndSec : resolved.endSec;
  const minEnd = Math.min(trackDuration, resolved.startSec + minSpan);
  const clampedEnd = roundTenth(Math.min(trackDuration, Math.max(minEnd, safeInput)));
  const isAtFullEnd = clampedEnd >= trackDuration - 0.05;

  return {
    startSec: resolved.startSec,
    endSec: isAtFullEnd ? null : clampedEnd,
  };
}

export function clampAudioTimeToTrim(timeSec: number, trim: ResolvedAudioTrim): number {
  if (!Number.isFinite(timeSec)) return trim.startSec;
  return Math.min(trim.endSec, Math.max(trim.startSec, timeSec));
}

export function slicePcmForTrimRange(
  channelData: Float32Array,
  sampleRate: number,
  trim: ResolvedAudioTrim
): Float32Array {
  if (!channelData || channelData.length === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return channelData;
  }

  const startIdx = Math.max(0, Math.min(channelData.length, Math.floor(trim.startSec * sampleRate)));
  const endIdx = Math.max(
    startIdx,
    Math.min(channelData.length, Math.ceil(trim.endSec * sampleRate))
  );

  if (startIdx === 0 && endIdx === channelData.length) {
    return channelData;
  }
  return channelData.subarray(startIdx, endIdx);
}
