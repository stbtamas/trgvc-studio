import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLogFrequencyBands, stepPeakHoldLevels } from './frequencyMeter';

test('computeLogFrequencyBands returns zeros for silent FFT buffer', () => {
  const silent = new Uint8Array(512);
  const bands = computeLogFrequencyBands(silent, { bandCount: 32, sampleRate: 48000 });
  assert.equal(bands.length, 32);
  assert.equal(Math.max(...bands), 0);
});

test('computeLogFrequencyBands maps bass bins to low bands and treble bins to upper bands', () => {
  const binCount = 512;
  const sampleRate = 48000; // ~46.875 Hz/bin

  const bassFft = new Uint8Array(binCount);
  bassFft[2] = 255; // ~94 Hz
  const bassBands = computeLogFrequencyBands(bassFft, { bandCount: 32, sampleRate });
  const lowEnergy = Math.max(...bassBands.slice(0, 8));
  const highEnergy = Math.max(...bassBands.slice(20));
  assert.ok(lowEnergy > 0.5 && highEnergy === 0);

  const trebleFft = new Uint8Array(binCount);
  trebleFft[213] = 255; // ~10 kHz
  const trebleBands = computeLogFrequencyBands(trebleFft, { bandCount: 32, sampleRate });
  const trebleLow = Math.max(...trebleBands.slice(0, 12));
  const trebleHigh = Math.max(...trebleBands.slice(24));
  assert.ok(trebleHigh > 0.5 && trebleLow === 0);
});

test('stepPeakHoldLevels snaps up to new peaks and decays gradually', () => {
  const peaks = new Float32Array([0.2, 0.8]);
  const next = new Float32Array([0.9, 0.1]);

  stepPeakHoldLevels(peaks, next, 0.05);
  assert.ok(Math.abs(peaks[0] - 0.9) < 1e-6);
  assert.ok(Math.abs(peaks[1] - 0.75) < 1e-6);
});
