import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBeatGuideMetrics,
  getVisualizerCenterNorm,
  snapAxisToBeatGrid,
  snapOffsetToBeatGrid,
} from './snapBeatGuide';

test('snapAxisToBeatGrid snaps magnetically within threshold and passes raw offset outside', () => {
  const centerSnap = snapAxisToBeatGrid(0.018, true);
  assert.equal(centerSnap.value, 0);
  assert.equal(centerSnap.snappedTo, 0);
  assert.equal(centerSnap.label, 'Center');

  const quarterSnap = snapAxisToBeatGrid(-0.24, true);
  assert.equal(quarterSnap.value, -0.25);
  assert.equal(quarterSnap.snappedTo, -0.25);

  const freeMove = snapAxisToBeatGrid(0.12, true);
  assert.equal(freeMove.value, 0.12);
  assert.equal(freeMove.snappedTo, null);

  const disabled = snapAxisToBeatGrid(0.01, false);
  assert.equal(disabled.value, 0.01);
  assert.equal(disabled.snappedTo, null);
});

test('snapOffsetToBeatGrid resolves independent X and Y snap guides', () => {
  const res = snapOffsetToBeatGrid({ x: 0.32, y: -0.01 }, true);
  assert.deepEqual(res.offset, { x: 0.33, y: 0 });
  assert.equal(res.snappedX, 0.33);
  assert.equal(res.snappedY, 0);
  assert.equal(res.labelX, '+33%');
  assert.equal(res.labelY, 'Center');
});

test('computeBeatGuideMetrics tracks 4-beat measure position and phase distance from BPM', () => {
  // At 120 BPM, 1 beat = 500ms. t=0ms is beat 1 (downbeat), t=1000ms is beat 3.
  const beat1 = computeBeatGuideMetrics(0, 120, 0);
  assert.equal(beat1.beatInMeasure, 1);
  assert.equal(beat1.isDownbeat, true);
  assert.equal(beat1.isOnBeat, true);
  assert.equal(beat1.beatPeriodMs, 500);
  assert.equal(beat1.phaseDistanceMs, 0);

  const beat3 = computeBeatGuideMetrics(1020, 120, 0);
  assert.equal(beat3.beatInMeasure, 3);
  assert.equal(beat3.isDownbeat, false);
  assert.equal(beat3.isOnBeat, true);
  assert.equal(beat3.phaseDistanceMs, 20);

  // Advancing phase offset by +250ms shifts halfway into next beat
  const shifted = computeBeatGuideMetrics(0, 120, 250);
  assert.ok(Math.abs(shifted.phase - 0.5) < 0.01);
  assert.equal(shifted.isOnBeat, false);
});

test('getVisualizerCenterNorm matches renderer anchor position', () => {
  const bottomCenter = getVisualizerCenterNorm({
    lyricPosition: 'bottom',
    visualizerOffset: { x: 0.1, y: -0.1 },
  });
  assert.ok(Math.abs(bottomCenter.xNorm - 0.6) < 0.001);
  assert.ok(Math.abs(bottomCenter.yNorm - 0.37) < 0.001);

  const topLyricsCenter = getVisualizerCenterNorm({
    lyricPosition: 'top',
    visualizerOffset: { x: 0, y: 0 },
  });
  assert.equal(topLyricsCenter.xNorm, 0.5);
  assert.equal(topLyricsCenter.yNorm, 0.54);
});
