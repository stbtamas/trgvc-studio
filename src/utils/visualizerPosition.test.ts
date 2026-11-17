import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCanvasDragDelta,
  clampVisualizerOffsetAxis,
  DEFAULT_VISUALIZER_OFFSET,
  formatVisualizerOffsetPct,
  isDefaultVisualizerOffset,
  normalizeVisualizerOffset,
} from './visualizerPosition';

test('clampVisualizerOffsetAxis clamps within [-0.5, 0.5] and normalizes -0', () => {
  assert.equal(clampVisualizerOffsetAxis(-1.2), -0.5);
  assert.equal(clampVisualizerOffsetAxis(0.95), 0.5);
  assert.equal(clampVisualizerOffsetAxis(-0), 0);
  assert.equal(clampVisualizerOffsetAxis(0.146), 0.15);
  assert.equal(clampVisualizerOffsetAxis(Number.NaN), 0);
});

test('normalizeVisualizerOffset sanitizes partial and invalid inputs cleanly', () => {
  assert.deepEqual(normalizeVisualizerOffset(null), DEFAULT_VISUALIZER_OFFSET);
  assert.deepEqual(normalizeVisualizerOffset({ x: 0.25, y: -0.9 }), { x: 0.25, y: -0.5 });
  assert.deepEqual(normalizeVisualizerOffset({ x: 'bad' }, { x: 0.1, y: -0.2 }), {
    x: 0.1,
    y: -0.2,
  });
});

test('applyCanvasDragDelta translates pixel drag deltas into clamped normalized offsets', () => {
  const moved = applyCanvasDragDelta({ x: 0.1, y: -0.1 }, 80, -45, 800, 450);
  assert.deepEqual(moved, { x: 0.2, y: -0.2 });

  const clamped = applyCanvasDragDelta({ x: 0.4, y: -0.4 }, 300, -300, 800, 450);
  assert.deepEqual(clamped, { x: 0.5, y: -0.5 });
});

test('isDefaultVisualizerOffset and formatVisualizerOffsetPct work as expected', () => {
  assert.equal(isDefaultVisualizerOffset({ x: 0, y: 0 }), true);
  assert.equal(isDefaultVisualizerOffset({ x: 0.05, y: 0 }), false);
  assert.equal(formatVisualizerOffsetPct(0), '0%');
  assert.equal(formatVisualizerOffsetPct(0.18), '+18%');
  assert.equal(formatVisualizerOffsetPct(-0.24), '-24%');
});
