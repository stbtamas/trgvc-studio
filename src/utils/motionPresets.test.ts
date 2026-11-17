import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPanelContainerVariants,
  createSectionEntryVariants,
  getStaggerDelaySeconds,
  STUDIO_EASE,
} from './motionPresets';

test('getStaggerDelaySeconds clamps maximum stagger within latency budget', () => {
  assert.equal(getStaggerDelaySeconds(0), 0);
  assert.equal(getStaggerDelaySeconds(-2), 0);
  assert.ok(Math.abs(getStaggerDelaySeconds(3) - 0.072) < 1e-9);
  assert.ok(getStaggerDelaySeconds(20) <= 0.15);
});

test('createSectionEntryVariants animates only compositor properties and respects reducedMotion', () => {
  const normal = createSectionEntryVariants(false);
  assert.deepEqual(normal.hidden, { opacity: 0, y: 8 });
  assert.equal(typeof normal.visible, 'function');
  if (typeof normal.visible === 'function') {
    const step2 = normal.visible(2, {}, {}) as {
      opacity: number;
      y: number;
      transition: { duration: number; delay: number; ease: readonly number[] };
    };
    assert.equal(step2.opacity, 1);
    assert.equal(step2.y, 0);
    assert.equal(step2.transition.duration, 0.18);
    assert.deepEqual(step2.transition.ease, STUDIO_EASE);
  }

  const reduced = createSectionEntryVariants(true);
  assert.deepEqual(reduced.hidden, { opacity: 0 });
  assert.deepEqual(reduced.visible, {
    opacity: 1,
    transition: { duration: 0.01 },
  });
});

test('createPanelContainerVariants computes directional horizontal offsets', () => {
  const left = createPanelContainerVariants('left', false);
  assert.deepEqual(left.hidden, { opacity: 0, x: -10 });

  const right = createPanelContainerVariants('right', false);
  assert.deepEqual(right.hidden, { opacity: 0, x: 10 });

  const reduced = createPanelContainerVariants('left', true);
  assert.deepEqual(reduced.hidden, { opacity: 0 });
});
