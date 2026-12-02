import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STUDIO_PANEL_LAYOUT,
  applyPaneDelta,
  applySplitRatioDelta,
  clampPaneSize,
} from './panelLayout';

test('clampPaneSize bounds values safely and handles non-finite inputs', () => {
  assert.equal(clampPaneSize(350, 220, 600), 350);
  assert.equal(clampPaneSize(120, 220, 600), 220);
  assert.equal(clampPaneSize(900, 220, 600), 600);
  assert.equal(clampPaneSize(Number.NaN, 220, 600), 220);
});

test('applyPaneDelta supports both left/top (+1) and right/bottom (-1) panel resize directions', () => {
  // Left sidebar dragged 80px right grows by 80px
  assert.equal(applyPaneDelta(340, 80, 1, 240, 600), 420);
  // Right sidebar dragged 80px left (delta -80) grows by 80px
  assert.equal(applyPaneDelta(340, -80, -1, 240, 600), 420);
  // Bottom timeline dragged 120px up (delta -120) grows by 120px
  assert.equal(applyPaneDelta(240, -120, -1, 160, 520), 360);
  // Respects hard ceiling
  assert.equal(applyPaneDelta(480, -200, -1, 160, 520), 520);
});

test('applySplitRatioDelta converts pixel drag deltas cleanly into clamped split percentages', () => {
  // Dragging horizontal splitter down 100px in a 1000px container increases top pane by 10%
  assert.equal(applySplitRatioDelta(54, 100, 1000, 22, 78), 64);
  // Dragging horizontal splitter up 200px in a 1000px container decreases top pane by 20% (enlarging timeline)
  assert.equal(applySplitRatioDelta(54, -200, 1000, 22, 78), 34);
  // Clamps to bounds
  assert.equal(applySplitRatioDelta(54, -500, 1000, 22, 78), 22);
  assert.equal(applySplitRatioDelta(54, 500, 1000, 22, 78), 78);
  // Zero-height container never divides by zero
  assert.equal(applySplitRatioDelta(54, 100, 0, 22, 78), 54);
});

test('DEFAULT_STUDIO_PANEL_LAYOUT defines sensible non-zero starting dimensions for every independent studio block', () => {
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorTopPct >= 40 && DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorTopPct <= 65);
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorLeftTopPx >= 300);
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorLeftBottomPx >= 300);
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorTrackHeaderPx >= 120);
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerTimelinePx >= 200);
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerTrackHeaderPx >= 60);
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerAudioTrackPct >= 40 && DEFAULT_STUDIO_PANEL_LAYOUT.visualizerAudioTrackPct <= 75);
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.audioRightLyricsPx >= 300);
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.audioSpectrumPx >= 60);
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.audioEmptyCardPx >= 180);
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.photoRightInspectorPx >= 300);
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.photoQuickFiltersPx >= 96);
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.aiSplitLeftPct >= 40 && DEFAULT_STUDIO_PANEL_LAYOUT.aiSplitLeftPct <= 60);
  assert.ok(DEFAULT_STUDIO_PANEL_LAYOUT.aiReleaseKitLeftPct >= 35 && DEFAULT_STUDIO_PANEL_LAYOUT.aiReleaseKitLeftPct <= 55);
});
