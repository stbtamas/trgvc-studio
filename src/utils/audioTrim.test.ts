import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampAudioTimeToTrim,
  DEFAULT_AUDIO_TRIM,
  normalizeAudioTrimRange,
  resolveAudioTrimRange,
  slicePcmForTrimRange,
  updateAudioTrimEnd,
  updateAudioTrimStart,
} from './audioTrim';

test('resolveAudioTrimRange resolves null endSec to full duration and clamps bounds', () => {
  const full = resolveAudioTrimRange(DEFAULT_AUDIO_TRIM, 20);
  assert.deepEqual(full, {
    startSec: 0,
    endSec: 20,
    trimmedDuration: 20,
    isTrimmed: false,
  });

  const clamped = resolveAudioTrimRange({ startSec: 19.7, endSec: 25 }, 20);
  assert.equal(clamped.startSec, 19);
  assert.equal(clamped.endSec, 20);
  assert.equal(clamped.trimmedDuration, 1);
  assert.equal(clamped.isTrimmed, true);
});

test('updateAudioTrimStart and updateAudioTrimEnd enforce minimum 1s window', () => {
  const step1 = updateAudioTrimStart({ startSec: 0, endSec: 10 }, 15, 20);
  assert.equal(step1.startSec, 9);
  assert.equal(step1.endSec, 10);

  const step2 = updateAudioTrimEnd({ startSec: 5, endSec: 12 }, 3, 20);
  assert.equal(step2.startSec, 5);
  assert.equal(step2.endSec, 6);

  const backToFull = updateAudioTrimEnd({ startSec: 0, endSec: 12 }, 20, 20);
  assert.equal(backToFull.endSec, null);
});

test('slicePcmForTrimRange extracts only the trimmed sample window for BPM and waveform analysis', () => {
  const sampleRate = 1000;
  const pcm = Float32Array.from({ length: 10000 }, (_, i) => i);
  const trim = resolveAudioTrimRange({ startSec: 2.5, endSec: 6.0 }, 10);

  const sliced = slicePcmForTrimRange(pcm, sampleRate, trim);
  assert.equal(sliced.length, 3500);
  assert.equal(sliced[0], 2500);
  assert.equal(sliced[sliced.length - 1], 5999);

  assert.equal(clampAudioTimeToTrim(1.0, trim), 2.5);
  assert.equal(clampAudioTimeToTrim(8.0, trim), 6.0);
  assert.equal(clampAudioTimeToTrim(4.2, trim), 4.2);
});

test('normalizeAudioTrimRange sanitizes invalid stored values cleanly', () => {
  assert.deepEqual(normalizeAudioTrimRange({ startSec: -4, endSec: -1 }), {
    startSec: 0,
    endSec: null,
  });
  assert.deepEqual(normalizeAudioTrimRange({ startSec: 5, endSec: 3 }), {
    startSec: 5,
    endSec: null,
  });
  assert.deepEqual(normalizeAudioTrimRange({ startSec: 2.34, endSec: 9.86 }), {
    startSec: 2.3,
    endSec: 9.9,
  });
});
