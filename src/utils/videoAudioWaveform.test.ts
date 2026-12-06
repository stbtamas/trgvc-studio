import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dbToLinearGain,
  evaluateClipAudioEnvelope,
  extractAudioPeaksFromChannelData,
  sliceClipWaveformPeaks,
} from './videoAudioWaveform';

test('dbToLinearGain converts unity, boost, cut, and silence accurately', () => {
  assert.ok(Math.abs(dbToLinearGain(0) - 1) < 1e-6);
  assert.ok(Math.abs(dbToLinearGain(6) - Math.pow(10, 6 / 20)) < 1e-4);
  assert.ok(Math.abs(dbToLinearGain(-6) - Math.pow(10, -6 / 20)) < 1e-4);
  assert.equal(dbToLinearGain(-48), 0);
});

test('evaluateClipAudioEnvelope applies smooth fade-in, fade-out, dB gain, and mute', () => {
  // Unity at center
  assert.equal(
    evaluateClipAudioEnvelope(2.0, 4.0, { gainDb: 0, fadeInSec: 1.0, fadeOutSec: 1.0 }),
    1
  );
  // Start of fade-in is silent; midpoint is ~0.7071 (sin(pi/4))
  assert.equal(
    evaluateClipAudioEnvelope(0, 4.0, { gainDb: 0, fadeInSec: 1.0, fadeOutSec: 1.0 }),
    0
  );
  const midFadeIn = evaluateClipAudioEnvelope(0.5, 4.0, {
    gainDb: 0,
    fadeInSec: 1.0,
    fadeOutSec: 1.0,
  });
  assert.ok(Math.abs(midFadeIn - Math.SQRT1_2) < 0.01, `Expected ~0.707, got ${midFadeIn}`);

  // End of fade-out reaches 0
  assert.equal(
    evaluateClipAudioEnvelope(4.0, 4.0, { gainDb: 0, fadeInSec: 1.0, fadeOutSec: 1.0 }),
    0
  );
  // Muted returns 0 even with +6 dB
  assert.equal(
    evaluateClipAudioEnvelope(2.0, 4.0, { gainDb: 6, fadeInSec: 0, fadeOutSec: 0, muted: true }),
    0
  );
});

test('extractAudioPeaksFromChannelData captures loud and quiet sections accurately', () => {
  const sampleRate = 4000;
  const data = new Float32Array(sampleRate * 2);
  // First half quiet (0.05), second half loud (0.95)
  for (let i = 0; i < sampleRate; i++) {
    data[i] = 0.05 * Math.sin((i / sampleRate) * Math.PI * 80);
  }
  for (let i = sampleRate; i < sampleRate * 2; i++) {
    data[i] = 0.95 * Math.sin((i / sampleRate) * Math.PI * 80);
  }

  const peaks = extractAudioPeaksFromChannelData(data, 32);
  assert.equal(peaks.length, 32);
  const quietAvg = peaks.slice(0, 16).reduce((a, b) => a + b, 0) / 16;
  const loudAvg = peaks.slice(16).reduce((a, b) => a + b, 0) / 16;
  assert.ok(loudAvg > quietAvg * 3, `Loud half (${loudAvg}) should exceed quiet half (${quietAvg})`);
});

test('sliceClipWaveformPeaks maps trimmed sub-ranges accurately', () => {
  const fullPeaks = [0.1, 0.1, 0.1, 0.1, 0.9, 0.9, 0.9, 0.9];
  const firstHalf = sliceClipWaveformPeaks(fullPeaks, 0, 5, 10, 8);
  const secondHalf = sliceClipWaveformPeaks(fullPeaks, 5, 10, 10, 8);
  assert.ok(firstHalf.every((v) => v <= 0.15));
  assert.ok(secondHalf.every((v) => v >= 0.85));
});
