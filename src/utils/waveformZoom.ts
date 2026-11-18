export const WAVEFORM_ZOOM_LEVELS = [1, 2, 4, 8, 16] as const;
export type WaveformZoomLevel = (typeof WAVEFORM_ZOOM_LEVELS)[number];

export interface WaveformWindow {
  startTime: number;
  endTime: number;
  windowDuration: number;
  startRatio: number;
  endRatio: number;
}

export function getWaveformWindow(
  duration: number,
  currentTime: number,
  zoom: number
): WaveformWindow {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  if (safeDuration === 0) {
    return {
      startTime: 0,
      endTime: 0,
      windowDuration: 0,
      startRatio: 0,
      endRatio: 1,
    };
  }

  const safeZoom = Math.max(1, zoom);
  const windowDuration = safeDuration / safeZoom;
  const clampedPlayhead = Math.max(0, Math.min(safeDuration, currentTime));

  let startTime = clampedPlayhead - windowDuration / 2;
  if (startTime < 0) startTime = 0;
  if (startTime + windowDuration > safeDuration) {
    startTime = Math.max(0, safeDuration - windowDuration);
  }
  const endTime = Math.min(safeDuration, startTime + windowDuration);

  return {
    startTime,
    endTime,
    windowDuration: endTime - startTime,
    startRatio: startTime / safeDuration,
    endRatio: endTime / safeDuration,
  };
}

export function scrubRatioToTime(ratio: number, window: WaveformWindow): number {
  const clamped = Math.max(0, Math.min(1, ratio));
  return window.startTime + clamped * window.windowDuration;
}

export function getPlayheadPctInWindow(
  currentTime: number,
  window: WaveformWindow
): number {
  if (window.windowDuration <= 0) return 0;
  const ratio = (currentTime - window.startTime) / window.windowDuration;
  return Math.max(0, Math.min(100, ratio * 100));
}

export function slicePeaksForWindow(
  peaks: number[],
  startRatio: number,
  endRatio: number,
  targetBars = 120
): number[] {
  if (peaks.length === 0) {
    return Array.from({ length: targetBars }, () => 0.15);
  }

  const safeStart = Math.max(0, Math.min(1, startRatio));
  const safeEnd = Math.max(safeStart + 0.0001, Math.min(1, endRatio));
  const span = safeEnd - safeStart;

  const result: number[] = [];
  for (let i = 0; i < targetBars; i++) {
    const t = safeStart + (i / Math.max(1, targetBars - 1)) * span;
    const exactIdx = t * (peaks.length - 1);
    const low = Math.floor(exactIdx);
    const high = Math.min(peaks.length - 1, low + 1);
    const frac = exactIdx - low;
    const val = peaks[low] * (1 - frac) + peaks[high] * frac;
    result.push(Math.max(0.08, Math.min(1, val)));
  }
  return result;
}
