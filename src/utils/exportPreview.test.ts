import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceFastPreviewTime,
  FAST_PREVIEW_SPEC,
  getFastPreviewDimensions,
} from './exportPreview';

test('getFastPreviewDimensions computes crisp low-res dimensions for each aspect ratio', () => {
  assert.deepEqual(getFastPreviewDimensions('16:9'), { width: 320, height: 180 });
  assert.deepEqual(getFastPreviewDimensions('9:16'), { width: 180, height: 320 });
  assert.deepEqual(getFastPreviewDimensions('1:1'), { width: 240, height: 240 });
  assert.equal(FAST_PREVIEW_SPEC.fps, 15);
});

test('advanceFastPreviewTime wraps playback cleanly within trimmed [clipStart, clipEnd] bounds', () => {
  const atStart = advanceFastPreviewTime({ elapsedSec: 0, clipStart: 4, clipEnd: 12 });
  assert.equal(atStart.currentTimeSec, 4);
  assert.equal(atStart.progressRatio, 0);

  const mid = advanceFastPreviewTime({ elapsedSec: 2, clipStart: 4, clipEnd: 12 });
  assert.equal(mid.currentTimeSec, 6);
  assert.equal(mid.progressRatio, 0.25);

  // Loops smoothly back into [4, 12] after reaching clipEnd
  const wrapped = advanceFastPreviewTime({ elapsedSec: 10, clipStart: 4, clipEnd: 12 });
  assert.equal(wrapped.currentTimeSec, 6);
  assert.equal(wrapped.progressRatio, 0.25);
});
