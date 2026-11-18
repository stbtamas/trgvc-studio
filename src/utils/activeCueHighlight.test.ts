import test from 'node:test';
import assert from 'node:assert/strict';
import type { AudioMetrics } from '../types';
import { computeActiveCueBeatHighlight } from './activeCueHighlight';

const IDLE_METRICS: AudioMetrics = {
  bass: 0,
  mid: 0,
  treble: 0,
  overall: 0,
  isBeat: false,
  beatPulse: 0,
  estimatedBpm: 120,
  beatPhase: 0,
};

test('computeActiveCueBeatHighlight returns resting neutral state when paused or idle', () => {
  const paused = computeActiveCueBeatHighlight({
    metrics: { ...IDLE_METRICS, isBeat: true, beatPulse: 1, bass: 0.9 },
    primaryHex: '#00D8FF',
    secondaryHex: '#E273EE',
    isPlaying: false,
  });
  assert.equal(paused.active, false);
  assert.equal(paused.intensity, 0);
  assert.equal(paused.bannerScale, 1);
  assert.equal(paused.rowScale, 1);
  assert.equal(paused.textColor, 'rgb(245, 245, 248)');

  const idle = computeActiveCueBeatHighlight({
    metrics: IDLE_METRICS,
    primaryHex: '#00D8FF',
    secondaryHex: '#E273EE',
    isPlaying: true,
  });
  assert.equal(idle.active, false);
  assert.equal(idle.bannerScale, 1);
});

test('computeActiveCueBeatHighlight scales and color-shifts progressively with beat intensity', () => {
  const midPulse = computeActiveCueBeatHighlight({
    metrics: { ...IDLE_METRICS, beatPulse: 0.45, bass: 0.35, overall: 0.3 },
    primaryHex: '#00D8FF',
    secondaryHex: '#E273EE',
    pulseIntensity: 1.0,
    isPlaying: true,
  });
  const peakBeat = computeActiveCueBeatHighlight({
    metrics: { ...IDLE_METRICS, isBeat: true, beatPulse: 1.0, bass: 0.85, overall: 0.7 },
    primaryHex: '#00D8FF',
    secondaryHex: '#E273EE',
    pulseIntensity: 1.0,
    isPlaying: true,
  });

  assert.equal(midPulse.active, true);
  assert.equal(peakBeat.active, true);
  assert.ok(peakBeat.intensity > midPulse.intensity);
  assert.ok(midPulse.bannerScale > 1 && peakBeat.bannerScale > midPulse.bannerScale);
  assert.ok(midPulse.rowScale > 1 && peakBeat.rowScale > midPulse.rowScale);
  assert.notEqual(midPulse.textColor, 'rgb(245, 245, 248)');
  assert.notEqual(peakBeat.textColor, midPulse.textColor);
  assert.notEqual(peakBeat.accentColor, midPulse.accentColor);
  assert.ok(peakBeat.textShadow.includes('rgba('));
});

test('computeActiveCueBeatHighlight respects reducedMotion and pulseIntensity multiplier', () => {
  const zeroIntensity = computeActiveCueBeatHighlight({
    metrics: { ...IDLE_METRICS, isBeat: true, beatPulse: 1 },
    primaryHex: '#00D8FF',
    secondaryHex: '#E273EE',
    pulseIntensity: 0,
    isPlaying: true,
  });
  assert.equal(zeroIntensity.active, false);
  assert.equal(zeroIntensity.bannerScale, 1);

  const reduced = computeActiveCueBeatHighlight({
    metrics: { ...IDLE_METRICS, isBeat: true, beatPulse: 1, bass: 0.8 },
    primaryHex: '#00D8FF',
    secondaryHex: '#E273EE',
    pulseIntensity: 1.4,
    isPlaying: true,
    reducedMotion: true,
  });
  assert.equal(reduced.active, true);
  assert.equal(reduced.bannerScale, 1);
  assert.equal(reduced.rowScale, 1);
  assert.notEqual(reduced.textColor, 'rgb(245, 245, 248)');
});
