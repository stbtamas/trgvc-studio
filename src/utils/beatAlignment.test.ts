import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampBeatPhaseOffsetMs,
  computeShiftedBeatPhase,
  formatPhaseOffsetMs,
} from './beatAlignment.ts';

test('clampBeatPhaseOffsetMs and formatPhaseOffsetMs enforce bounds and sign formatting', () => {
  assert.equal(clampBeatPhaseOffsetMs(-400), -250);
  assert.equal(clampBeatPhaseOffsetMs(400), 250);
  assert.equal(clampBeatPhaseOffsetMs(42.6), 43);
  assert.equal(clampBeatPhaseOffsetMs(Number.NaN), 0);

  assert.equal(formatPhaseOffsetMs(0), '0 ms');
  assert.equal(formatPhaseOffsetMs(85), '+85 ms');
  assert.equal(formatPhaseOffsetMs(-60), '-60 ms');
});

test('computeShiftedBeatPhase shifts phase and beatIndex accurately relative to audio clock', () => {
  // At 120 BPM, beatPeriodMs = 500ms. At audioClockMs = 1000ms, 0ms offset is beat 2, phase 0.
  const aligned = computeShiftedBeatPhase(1000, 120, 0);
  assert.equal(aligned.beatPeriodMs, 500);
  assert.equal(aligned.beatIndex, 2);
  assert.equal(aligned.phase, 0);
  assert.equal(aligned.offsetDegrees, 0);

  // +125ms offset advances phase by 0.25 cycle (+90 deg)
  const advanced = computeShiftedBeatPhase(1000, 120, 125);
  assert.equal(advanced.beatIndex, 2);
  assert.ok(Math.abs(advanced.phase - 0.25) < 1e-6);
  assert.equal(advanced.offsetDegrees, 90);

  // -125ms offset shifts phase back by 0.25 cycle -> beatIndex 1, phase 0.75 (-90 deg)
  const delayed = computeShiftedBeatPhase(1000, 120, -125);
  assert.equal(delayed.beatIndex, 1);
  assert.ok(Math.abs(delayed.phase - 0.75) < 1e-6);
  assert.equal(delayed.offsetDegrees, -90);
});
