import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampVisualizerOpacity,
  clampVisualizerRotation,
  clampVisualizerScale,
  DEFAULT_VISUALIZER_CHANGES,
  isDefaultVisualizerChanges,
  normalizeVisualizerChanges,
  resolveActiveVisualizerTemplate,
} from './visualizerChanges';

test('clamps visualizer scale, rotation, and opacity within safe studio bounds', () => {
  assert.equal(clampVisualizerScale(0.1), 0.5);
  assert.equal(clampVisualizerScale(2.5), 1.5);
  assert.equal(clampVisualizerScale(1.25), 1.25);

  assert.equal(clampVisualizerRotation(-240), -180);
  assert.equal(clampVisualizerRotation(360), 180);
  assert.equal(clampVisualizerRotation(45), 45);

  assert.equal(clampVisualizerOpacity(0.05), 0.25);
  assert.equal(clampVisualizerOpacity(1.6), 1.0);
  assert.equal(clampVisualizerOpacity(0.8), 0.8);
});

test('normalizeVisualizerChanges sanitizes invalid/missing payloads and preserves defaults', () => {
  assert.deepEqual(normalizeVisualizerChanges(null), DEFAULT_VISUALIZER_CHANGES);
  assert.equal(isDefaultVisualizerChanges(DEFAULT_VISUALIZER_CHANGES), true);

  const normalized = normalizeVisualizerChanges({
    autoChangeMode: 'every-16-beats',
    scale: 1.3,
    rotationDeg: -45,
    opacity: 0.75,
  });

  assert.deepEqual(normalized, {
    autoChangeMode: 'every-16-beats',
    scale: 1.3,
    rotationDeg: -45,
    opacity: 0.75,
  });
  assert.equal(isDefaultVisualizerChanges(normalized), false);
});

test('resolveActiveVisualizerTemplate cycles deterministically by time and beat count', () => {
  assert.equal(resolveActiveVisualizerTemplate('radial-pulse', 'off', 45, 120), 'radial-pulse');

  // Time-based 15s switching starting at index 0 ('radial-pulse')
  assert.equal(resolveActiveVisualizerTemplate('radial-pulse', 'every-15s', 0, 120), 'radial-pulse');
  assert.equal(resolveActiveVisualizerTemplate('radial-pulse', 'every-15s', 15.1, 120), 'spectrum-bars');
  assert.equal(resolveActiveVisualizerTemplate('radial-pulse', 'every-15s', 30.2, 120), 'waveform-horizon');

  // Beat-based 16-beat switching at 120 BPM (0.5s/beat -> 16 beats = 8s)
  assert.equal(resolveActiveVisualizerTemplate('radial-pulse', 'every-16-beats', 2, 120), 'radial-pulse');
  assert.equal(resolveActiveVisualizerTemplate('radial-pulse', 'every-16-beats', 8.1, 120), 'spectrum-bars');
  assert.equal(resolveActiveVisualizerTemplate('radial-pulse', 'every-16-beats', 16.1, 120), 'waveform-horizon');
});
