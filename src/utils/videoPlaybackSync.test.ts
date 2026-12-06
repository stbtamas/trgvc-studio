import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveMonitorFrameSourceMode,
  resolveVideoPreviewSyncPlan,
} from './videoPlaybackSync';

test('resolveVideoPreviewSyncPlan queues pending seek on reload and allows eager play at readyState 1', () => {
  const reloadPlan = resolveVideoPreviewSyncPlan({
    hasUploadedAsset: true,
    desiredUrl: 'blob:clip-1',
    loadedUrl: '',
    readyState: 0,
    seeking: false,
    paused: true,
    currentTimeSec: 0,
    targetTimeSec: 3.5,
    isPlaying: true,
    shuttleRate: 1,
    clipSpeed: 1,
    seekThresholdSec: 0.12,
    nowMs: 1000,
    lastSeekMs: 0,
  });
  assert.equal(reloadPlan.needsReload, true);
  assert.equal(reloadPlan.pendingSeekSec, 3.5);
  assert.equal(reloadPlan.shouldSeek, false);

  // Once metadata loads (readyState === 1), pressing Play immediately starts decoding/playing
  const eagerPlay = resolveVideoPreviewSyncPlan({
    hasUploadedAsset: true,
    desiredUrl: 'blob:clip-1',
    loadedUrl: 'blob:clip-1',
    readyState: 1,
    seeking: false,
    paused: true,
    currentTimeSec: 3.5,
    targetTimeSec: 3.5,
    isPlaying: true,
    shuttleRate: 1,
    clipSpeed: 1,
    seekThresholdSec: 0.12,
    nowMs: 1200,
    lastSeekMs: 0,
  });
  assert.equal(eagerPlay.shouldPlay, true);
  assert.equal(eagerPlay.shouldSeek, false);
});

test('resolveVideoPreviewSyncPlan prevents drift seek-thrashing during smooth forward playback and scales shuttle rate', () => {
  // Small 0.35s drift during playback must NOT trigger a forced seek
  const smoothPlay = resolveVideoPreviewSyncPlan({
    hasUploadedAsset: true,
    desiredUrl: 'blob:clip-1',
    loadedUrl: 'blob:clip-1',
    readyState: 4,
    seeking: false,
    paused: false,
    currentTimeSec: 5.0,
    targetTimeSec: 5.35,
    isPlaying: true,
    shuttleRate: 2,
    clipSpeed: 1,
    seekThresholdSec: 0.12,
    nowMs: 2000,
    lastSeekMs: 1000,
  });
  assert.equal(smoothPlay.shouldSeek, false);
  assert.equal(smoothPlay.desiredPlaybackRate, 2);

  // Large 1.5s jump after cooldown triggers a clean resync seek
  const bigJump = resolveVideoPreviewSyncPlan({
    hasUploadedAsset: true,
    desiredUrl: 'blob:clip-1',
    loadedUrl: 'blob:clip-1',
    readyState: 4,
    seeking: false,
    paused: false,
    currentTimeSec: 5.0,
    targetTimeSec: 6.5,
    isPlaying: true,
    shuttleRate: 1,
    clipSpeed: 1,
    seekThresholdSec: 0.12,
    nowMs: 2500,
    lastSeekMs: 1000,
  });
  assert.equal(bigJump.shouldSeek, true);
  assert.equal(bigJump.seekTargetSec, 6.5);

  // Reverse shuttle pauses native playback and steps via throttled seeks
  const revShuttle = resolveVideoPreviewSyncPlan({
    hasUploadedAsset: true,
    desiredUrl: 'blob:clip-1',
    loadedUrl: 'blob:clip-1',
    readyState: 4,
    seeking: false,
    paused: false,
    currentTimeSec: 5.0,
    targetTimeSec: 4.7,
    isPlaying: true,
    shuttleRate: -2,
    clipSpeed: 1,
    seekThresholdSec: 0.12,
    nowMs: 2500,
    lastSeekMs: 2000,
  });
  assert.equal(revShuttle.shouldPause, true);
  assert.equal(revShuttle.shouldPlay, false);
  assert.equal(revShuttle.shouldSeek, true);
});

test('resolveMonitorFrameSourceMode never falls back to procedural demo bars for uploaded clips', () => {
  const loadingUpload = resolveMonitorFrameSourceMode({
    isUploadedClip: true,
    hasPreviewUrl: true,
    v1Visible: true,
    hasActiveTransition: false,
    requiresCanvasEffects: false,
    previewScale: 1,
    readyState: 1,
    videoWidth: 0,
    videoHeight: 0,
  });
  assert.equal(loadingUpload, 'hold-uploaded-frame');

  const readyNative = resolveMonitorFrameSourceMode({
    isUploadedClip: true,
    hasPreviewUrl: true,
    v1Visible: true,
    hasActiveTransition: false,
    requiresCanvasEffects: false,
    previewScale: 1,
    readyState: 4,
    videoWidth: 1920,
    videoHeight: 1080,
  });
  assert.equal(readyNative, 'native-video');

  const readyProxy = resolveMonitorFrameSourceMode({
    isUploadedClip: true,
    hasPreviewUrl: true,
    v1Visible: true,
    hasActiveTransition: false,
    requiresCanvasEffects: false,
    previewScale: 0.5,
    readyState: 4,
    videoWidth: 1920,
    videoHeight: 1080,
  });
  assert.equal(readyProxy, 'canvas-video');
});
