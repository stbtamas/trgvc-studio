import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPlayheadPctInWindow,
  getWaveformWindow,
  scrubRatioToTime,
  slicePeaksForWindow,
} from './waveformZoom';

test('getWaveformWindow centers around playhead and clamps to track bounds', () => {
  const full = getWaveformWindow(20, 5, 1);
  assert.equal(full.startTime, 0);
  assert.equal(full.endTime, 20);
  assert.equal(full.startRatio, 0);
  assert.equal(full.endRatio, 1);

  const zoomedCenter = getWaveformWindow(20, 10, 4);
  assert.equal(zoomedCenter.windowDuration, 5);
  assert.equal(zoomedCenter.startTime, 7.5);
  assert.equal(zoomedCenter.endTime, 12.5);

  // Near start clamps to 0
  const nearStart = getWaveformWindow(20, 1, 4);
  assert.equal(nearStart.startTime, 0);
  assert.equal(nearStart.endTime, 5);

  // Near end clamps to duration
  const nearEnd = getWaveformWindow(20, 19.5, 4);
  assert.equal(nearEnd.startTime, 15);
  assert.equal(nearEnd.endTime, 20);
});

test('scrubRatioToTime and getPlayheadPctInWindow map zoomed coordinates accurately', () => {
  const win = getWaveformWindow(20, 10, 4); // 7.5s .. 12.5s
  assert.equal(scrubRatioToTime(0, win), 7.5);
  assert.equal(scrubRatioToTime(0.5, win), 10);
  assert.equal(scrubRatioToTime(1, win), 12.5);
  assert.equal(getPlayheadPctInWindow(10, win), 50);
});

test('slicePeaksForWindow interpolates zoomed window peaks cleanly', () => {
  const peaks = Array.from({ length: 101 }, (_, i) => i / 100);
  const zoomed = slicePeaksForWindow(peaks, 0.5, 1.0, 51);
  assert.equal(zoomed.length, 51);
  assert.ok(Math.abs(zoomed[0] - 0.5) < 0.02);
  assert.ok(Math.abs(zoomed[50] - 1.0) < 0.02);
});
