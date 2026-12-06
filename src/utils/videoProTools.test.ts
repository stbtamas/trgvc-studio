import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyChromaKeyToRgba,
  applyEasingCurve,
  computeVideoScopeAnalysis,
  DEFAULT_VIDEO_AUDIO_MIXER,
  DEFAULT_VIDEO_CHROMA_KEY,
  DEFAULT_VIDEO_MOTION_KEYFRAMES,
  evaluateMotionKeyframes,
  evaluateMotionOpacityPct,
  evaluateVideoAudioGain,
  removeMotionKeyframe,
  upsertMotionKeyframe,
  VIDEO_MOTION_PRESETS,
} from './videoProTools';

test('evaluateMotionKeyframes interpolates start-to-end scale, offset, and rotation with easing', () => {
  const staticFrame = evaluateMotionKeyframes(DEFAULT_VIDEO_MOTION_KEYFRAMES, 0.5);
  assert.deepEqual(staticFrame, { scale: 1, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0 });

  const pushPreset = VIDEO_MOTION_PRESETS.find((p) => p.id === 'slow-zoom-in')!;
  const state = { ...DEFAULT_VIDEO_MOTION_KEYFRAMES, ...pushPreset.patch };

  const start = evaluateMotionKeyframes(state, 0);
  const mid = evaluateMotionKeyframes(state, 0.5);
  const end = evaluateMotionKeyframes(state, 1);

  assert.equal(start.scale, 1);
  assert.ok(Math.abs(mid.scale - 1.09) < 0.01);
  assert.equal(end.scale, 1.18);
  assert.equal(applyEasingCurve(0, 'ease-out'), 0);
  assert.equal(applyEasingCurve(1, 'ease-out'), 1);
  assert.ok(applyEasingCurve(0.5, 'ease-out') > 0.5);
  assert.equal(applyEasingCurve(0, 'bezier'), 0);
  assert.equal(applyEasingCurve(1, 'bezier'), 1);
  assert.ok(applyEasingCurve(0.5, 'bezier') > 0.45 && applyEasingCurve(0.5, 'bezier') < 0.6);
});

test('upsertMotionKeyframe and removeMotionKeyframe support multi-point keyframes with opacity', () => {
  let state = upsertMotionKeyframe(
    { ...DEFAULT_VIDEO_MOTION_KEYFRAMES, easing: 'linear' },
    { time01: 0.5, scale: 1.5, offsetXPct: 10, offsetYPct: -5, rotationDeg: 12, opacityPct: 50 }
  );
  assert.equal(state.keyframes?.length, 3);
  const mid = evaluateMotionKeyframes(state, 0.5);
  assert.equal(mid.scale, 1.5);
  assert.equal(mid.offsetXPct, 10);
  assert.equal(evaluateMotionOpacityPct(state, 0.5), 50);
  assert.equal(evaluateMotionOpacityPct(state, 0.25), 75);

  const midId = state.keyframes![1].id;
  state = removeMotionKeyframe(state, midId);
  assert.equal(state.keyframes?.length, 2);
});

test('applyChromaKeyToRgba keys green screen pixels and suppresses green spill', () => {
  // 2 pixels: pixel 0 is pure chroma green (#00b140), pixel 1 is skin tone with slight green spill
  const rgba = new Uint8ClampedArray([
    0, 177, 64, 255,
    180, 190, 140, 255,
  ]);
  applyChromaKeyToRgba(rgba, {
    ...DEFAULT_VIDEO_CHROMA_KEY,
    enabled: true,
    keyColorHex: '#00b140',
    tolerance: 25,
    softness: 10,
    spillSuppression: 80,
    bgMode: 'black',
  });

  // Pixel 0 should be replaced with black (0, 0, 0, 255)
  assert.equal(rgba[0], 0);
  assert.equal(rgba[1], 0);
  assert.equal(rgba[2], 0);
  assert.equal(rgba[3], 255);

  // Pixel 1 should remain visible with reduced green spill (G < original 190)
  assert.equal(rgba[4], 180);
  assert.ok(rgba[5] < 185, `Expected green spill reduction, got ${rgba[5]}`);
});

test('computeVideoScopeAnalysis computes Histogram, RGB Parade, Luma Waveform, and Vectorscope data', () => {
  // 4x1 frame: pure black, mid gray, pure white, bright red
  const rgba = new Uint8ClampedArray([
    0, 0, 0, 255,
    128, 128, 128, 255,
    255, 255, 255, 255,
    250, 20, 20, 255,
  ]);
  const scope = computeVideoScopeAnalysis(rgba, 32, 4, 1);
  assert.equal(scope.bins, 32);
  assert.equal(scope.luma.length, 32);
  assert.equal(scope.red.length, 32);
  assert.equal(scope.peakLumaPct, 100);
  assert.ok(scope.clippedHighlightsPct >= 20);
  assert.ok(scope.crushedShadowsPct >= 20);
  assert.equal(scope.paradeCols, 32);
  assert.equal(scope.paradeR.length, 32);
  assert.equal(scope.waveformCols.length, 32);
  assert.ok(scope.vectorPoints.length >= 4);
  // Bright red pixel has strong positive Cr (y > 0.5)
  assert.ok(scope.vectorPoints.some((pt) => pt.y > 0.5));
});

test('evaluateVideoAudioGain handles master dB, auto-ducking, and fade envelopes', () => {
  const mixer = {
    ...DEFAULT_VIDEO_AUDIO_MIXER,
    masterGainDb: 0,
    clipAudioPct: 100,
    musicTrackPct: 100,
    fadeInSec: 2,
    fadeOutSec: 2,
    autoDuckMusic: true,
  };

  assert.equal(evaluateVideoAudioGain(mixer, 0, 10, 'clip'), 0);
  assert.equal(evaluateVideoAudioGain(mixer, 1, 10, 'clip'), 0.5);
  assert.equal(evaluateVideoAudioGain(mixer, 5, 10, 'clip'), 1);
  assert.equal(evaluateVideoAudioGain(mixer, 9, 10, 'clip'), 0.5);
  // Music track is auto-ducked to 45%
  assert.equal(evaluateVideoAudioGain(mixer, 5, 10, 'music'), 0.45);
});
