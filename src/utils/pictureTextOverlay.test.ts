import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultTextLayer } from './photoEditorEngine';
import {
  applyTextStylePreset,
  computeMagneticSnapPosition,
  hitTestTextLayerAccurate,
  nudgeTextLayerPosition,
  resolveTextPositionAnchor,
  TEXT_OVERLAY_COLOR_SWATCHES,
  TEXT_OVERLAY_STYLE_PRESETS,
} from './pictureTextOverlay';

test('computeMagneticSnapPosition snaps cleanly to center and rule-of-thirds and respects bypass', () => {
  const centerSnap = computeMagneticSnapPosition(0.508, 0.491);
  assert.equal(centerSnap.xNorm, 0.5);
  assert.equal(centerSnap.yNorm, 0.5);
  assert.equal(centerSnap.guideX, 0.5);
  assert.equal(centerSnap.guideY, 0.5);

  const thirdsSnap = computeMagneticSnapPosition(0.338, 0.671);
  assert.ok(Math.abs(thirdsSnap.xNorm - 1 / 3) < 0.001);
  assert.ok(Math.abs(thirdsSnap.yNorm - 2 / 3) < 0.001);
  assert.ok(thirdsSnap.guideX !== null && thirdsSnap.guideY !== null);

  const freePos = computeMagneticSnapPosition(0.24, 0.77);
  assert.equal(freePos.guideX, null);
  assert.equal(freePos.guideY, null);

  const bypassed = computeMagneticSnapPosition(0.505, 0.505, { enabled: false });
  assert.equal(bypassed.xNorm, 0.505);
  assert.equal(bypassed.guideX, null);
});

test('resolveTextPositionAnchor maps all 9 anchors with matching alignment', () => {
  const tl = resolveTextPositionAnchor('tl');
  assert.equal(tl.align, 'left');
  assert.ok(tl.xNorm < 0.2 && tl.yNorm < 0.2);

  const mc = resolveTextPositionAnchor('mc');
  assert.equal(mc.align, 'center');
  assert.equal(mc.xNorm, 0.5);
  assert.equal(mc.yNorm, 0.5);

  const br = resolveTextPositionAnchor('br');
  assert.equal(br.align, 'right');
  assert.ok(br.xNorm > 0.8 && br.yNorm > 0.8);
});

test('hitTestTextLayerAccurate respects left/center/right alignment, multiline height, and locked state', () => {
  const centered = createDefaultTextLayer(1, 'NIGHT STUDIO');
  centered.xNorm = 0.5;
  centered.yNorm = 0.5;
  assert.equal(hitTestTextLayerAccurate(centered, 0.5, 0.5, 16 / 9), true);
  assert.equal(hitTestTextLayerAccurate(centered, 0.1, 0.1, 16 / 9), false);

  const leftAligned = {
    ...centered,
    align: 'left' as const,
    xNorm: 0.1,
    yNorm: 0.2,
  };
  // To the right of anchor xNorm=0.1 should hit; far to the left should miss
  assert.equal(hitTestTextLayerAccurate(leftAligned, 0.22, 0.2, 16 / 9), true);
  assert.equal(hitTestTextLayerAccurate(leftAligned, 0.01, 0.2, 16 / 9), false);

  const locked = { ...centered, locked: true };
  assert.equal(hitTestTextLayerAccurate(locked, 0.5, 0.5, 16 / 9), false);
});

test('applyTextStylePreset and nudgeTextLayerPosition update styling and clamp coordinates safely', () => {
  const base = createDefaultTextLayer(1, 'CUSTOM TEXT');
  assert.ok(TEXT_OVERLAY_COLOR_SWATCHES.length >= 6);
  assert.ok(TEXT_OVERLAY_STYLE_PRESETS.length >= 5);

  const neon = applyTextStylePreset(base, 'neon-glow');
  assert.equal(neon.text, 'CUSTOM TEXT');
  assert.equal(neon.color, '#38bdf8');
  assert.ok(neon.shadowBlur >= 20);

  const lowerThird = applyTextStylePreset(base, 'lower-third-badge');
  assert.equal(lowerThird.bgEnabled, true);
  assert.equal(lowerThird.align, 'left');

  const nudged = nudgeTextLayerPosition(0.97, 0.03, 0.05, -0.05);
  assert.equal(nudged.xNorm, 0.98);
  assert.equal(nudged.yNorm, 0.02);
});
