/**
 * Pure, deterministic video timeline preview synchronization helpers.
 * Prevents <video> preload deadlocks, clip-switch blackouts, and drift seek-thrashing
 * when importing and playing uploaded videos on the NLE timeline.
 */

export interface VideoPreviewSyncInput {
  hasUploadedAsset: boolean;
  desiredUrl: string;
  loadedUrl: string;
  readyState: number;
  seeking: boolean;
  paused: boolean;
  currentTimeSec: number;
  targetTimeSec: number;
  isPlaying: boolean;
  shuttleRate: number;
  clipSpeed: number;
  seekThresholdSec: number;
  nowMs: number;
  lastSeekMs: number;
}

export interface VideoPreviewSyncPlan {
  needsReload: boolean;
  pendingSeekSec: number | null;
  desiredPlaybackRate: number;
  shouldSeek: boolean;
  seekTargetSec: number;
  shouldPlay: boolean;
  shouldPause: boolean;
}

export function resolveVideoPreviewSyncPlan(
  input: VideoPreviewSyncInput
): VideoPreviewSyncPlan {
  const safeTarget = Number.isFinite(input.targetTimeSec)
    ? Math.max(0, input.targetTimeSec)
    : 0;
  const clipSpeed = Math.max(0.25, Math.min(4, input.clipSpeed || 1));
  const shuttleMag =
    input.shuttleRate !== 0 ? Math.max(0.25, Math.min(8, Math.abs(input.shuttleRate))) : 1;
  const desiredPlaybackRate = Math.max(0.25, Math.min(8, clipSpeed * shuttleMag));
  const isReverseShuttle = input.isPlaying && input.shuttleRate < 0;

  if (!input.hasUploadedAsset || !input.desiredUrl) {
    return {
      needsReload: false,
      pendingSeekSec: null,
      desiredPlaybackRate,
      shouldSeek: false,
      seekTargetSec: safeTarget,
      shouldPlay: false,
      shouldPause: !input.paused,
    };
  }

  const needsReload = input.loadedUrl !== input.desiredUrl;
  if (needsReload) {
    return {
      needsReload: true,
      pendingSeekSec: safeTarget,
      desiredPlaybackRate,
      shouldSeek: false,
      seekTargetSec: safeTarget,
      shouldPlay: false,
      shouldPause: false,
    };
  }

  const currentSec = Number.isFinite(input.currentTimeSec) ? input.currentTimeSec : 0;
  const driftSec = Math.abs(currentSec - safeTarget);
  const msSinceSeek = Math.max(0, input.nowMs - input.lastSeekMs);

  let shouldSeek = false;
  if (input.readyState >= 1 && !input.seeking) {
    if (!input.isPlaying) {
      const pausedTolerance = Math.max(0.05, input.seekThresholdSec);
      shouldSeek = driftSec > pausedTolerance && msSinceSeek >= 45;
    } else if (isReverseShuttle) {
      shouldSeek = driftSec > 0.08 && msSinceSeek >= 85;
    } else {
      // Forward playback: keep wide drift tolerance + cooldown so hardware decode never seek-thrashes
      const playTolerance = Math.max(0.85, input.seekThresholdSec * 5);
      shouldSeek = driftSec > playTolerance && msSinceSeek >= 420;
    }
  }

  // Allow play() starting at readyState >= 1 (HAVE_METADATA) so browser begins decoding immediately
  const shouldPlay =
    input.isPlaying && !isReverseShuttle && input.paused && input.readyState >= 1;
  const shouldPause = (!input.isPlaying || isReverseShuttle) && !input.paused;

  return {
    needsReload: false,
    pendingSeekSec: input.readyState < 1 ? safeTarget : null,
    desiredPlaybackRate,
    shouldSeek,
    seekTargetSec: safeTarget,
    shouldPlay,
    shouldPause,
  };
}

export type MonitorFrameSourceMode =
  | 'native-video'
  | 'canvas-video'
  | 'hold-uploaded-frame'
  | 'demo-procedural';

/**
 * Decides how the Program Monitor should paint the current video layer.
 * Never falls back to procedural demo bars for an uploaded video clip while it is loading/seeking.
 */
export function resolveMonitorFrameSourceMode(input: {
  isUploadedClip: boolean;
  hasPreviewUrl: boolean;
  v1Visible: boolean;
  hasActiveTransition: boolean;
  requiresCanvasEffects: boolean;
  previewScale: number;
  readyState: number;
  videoWidth: number;
  videoHeight: number;
}): MonitorFrameSourceMode {
  if (!input.isUploadedClip || !input.hasPreviewUrl) {
    return 'demo-procedural';
  }
  const hasDecodedFrame =
    input.readyState >= 2 && input.videoWidth > 0 && input.videoHeight > 0;
  if (!hasDecodedFrame) {
    return 'hold-uploaded-frame';
  }
  if (
    input.v1Visible &&
    !input.hasActiveTransition &&
    !input.requiresCanvasEffects &&
    input.previewScale === 1
  ) {
    return 'native-video';
  }
  return 'canvas-video';
}
