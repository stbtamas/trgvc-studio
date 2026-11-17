import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSpectrumFloor,
  getFilterBandResponse,
  hzToLogPosition,
  logPositionToHz,
} from './frequencyFloor.ts';

test('hzToLogPosition and logPositionToHz round-trip across spectrum bounds', () => {
  assert.equal(hzToLogPosition(20), 0);
  assert.equal(hzToLogPosition(20000), 1);

  const midHz = 632.45;
  const norm = hzToLogPosition(midHz);
  assert.ok(norm > 0.45 && norm < 0.55);
  assert.ok(Math.abs(logPositionToHz(norm) - midHz) < 1);
});

test('getFilterBandResponse attenuates frequencies outside high-pass and low-pass cutoffs', () => {
  const effects = { highPassHz: 400, lowPassHz: 4000, gain: 1.0 };

  const subBass = getFilterBandResponse(60, effects);
  assert.equal(subBass.inPassband, false);
  assert.ok(subBass.gain < 0.05);

  const midBand = getFilterBandResponse(1200, effects);
  assert.equal(midBand.inPassband, true);
  assert.ok(midBand.gain > 0.95);

  const highTreble = getFilterBandResponse(14000, effects);
  assert.equal(highTreble.inPassband, false);
  assert.ok(highTreble.gain < 0.1);
});

test('computeSpectrumFloor reacts directly to highPassHz and lowPassHz node changes', () => {
  const flatSpectrum = new Uint8Array(512).fill(200);

  const wide = computeSpectrumFloor({
    barCount: 32,
    frequencyData: flatSpectrum,
    sampleRate: 48000,
    audioEffects: { highPassHz: 20, lowPassHz: 20000, gain: 1.0 },
    beatPulse: 0,
    idleWave: 0,
    phase: 0,
  });

  const bandLimited = computeSpectrumFloor({
    barCount: 32,
    frequencyData: flatSpectrum,
    sampleRate: 48000,
    audioEffects: { highPassHz: 1000, lowPassHz: 3000, gain: 1.0 },
    beatPulse: 0,
    idleWave: 0,
    phase: 0,
  });

  // Wide passband leaves sub-bass and highs active
  assert.ok(wide.bars[1].amplitude > 0.5);
  assert.ok(wide.bars[30].amplitude > 0.5);

  // Narrow passband attenuates low & high ends while preserving center passband
  assert.ok(bandLimited.bars[1].amplitude < 0.1);
  assert.ok(bandLimited.bars[30].amplitude < 0.1);
  assert.ok(bandLimited.bars[18].amplitude > 0.5);
  assert.ok(bandLimited.highPassNorm > wide.highPassNorm);
  assert.ok(bandLimited.lowPassNorm < wide.lowPassNorm);
});
