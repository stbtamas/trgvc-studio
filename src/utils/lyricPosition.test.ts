import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyLyricDragDelta,
  clampLyricOffsetAxis,
  DEFAULT_LYRIC_OFFSET,
  formatLyricOffsetPct,
  getPresetLyricOffset,
  isDefaultLyricPlacement,
  normalizeLyricOffset,
  resolveLyricAnchorCoords,
} from './lyricPosition';

test('clampLyricOffsetAxis bounds values to safe stage coordinates and normalizes -0', () => {
  assert.equal(clampLyricOffsetAxis(0.9), 0.44);
  assert.equal(clampLyricOffsetAxis(-0.9), -0.44);
  assert.equal(clampLyricOffsetAxis(-0), 0);
  assert.equal(clampLyricOffsetAxis(Number.NaN), 0);
  assert.equal(clampLyricOffsetAxis(0.186), 0.19);
});

test('resolveLyricAnchorCoords honors presets and free custom (x, y) coordinates', () => {
  const bottomCoords = resolveLyricAnchorCoords(
    { lyricPosition: 'bottom', lyricOffset: DEFAULT_LYRIC_OFFSET },
    'radial-pulse',
    1920,
    1080
  );
  assert.equal(bottomCoords.anchorX, 960);
  assert.ok(Math.abs(bottomCoords.anchorY - 1080 * 0.84) < 0.01);

  const customCoords = resolveLyricAnchorCoords(
    { lyricPosition: 'custom', lyricOffset: { x: -0.25, y: -0.15 } },
    'filter-floor',
    1000,
    1000
  );
  assert.equal(customCoords.anchorX, 250);
  assert.equal(customCoords.anchorY, 350);
  assert.ok(customCoords.maxWidth >= 320 && customCoords.maxWidth <= 820);
});

test('applyLyricDragDelta and getPresetLyricOffset track free movement cleanly', () => {
  const dragged = applyLyricDragDelta({ x: 0, y: 0.34 }, 100, -200, 1000, 1000);
  assert.deepEqual(dragged, { x: 0.1, y: 0.14 });

  assert.deepEqual(getPresetLyricOffset('top'), { x: 0, y: -0.36 });
  assert.deepEqual(getPresetLyricOffset('center'), { x: 0, y: 0 });
  assert.equal(isDefaultLyricPlacement({ lyricPosition: 'bottom', lyricOffset: DEFAULT_LYRIC_OFFSET }), true);
  assert.equal(isDefaultLyricPlacement({ lyricPosition: 'custom', lyricOffset: dragged }), false);
  assert.equal(formatLyricOffsetPct(0.25), '+25%');
  assert.deepEqual(normalizeLyricOffset(null), DEFAULT_LYRIC_OFFSET);
});
