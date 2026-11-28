import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PHOTO_DEVELOP_SETTINGS, PHOTO_LUT_PRESETS } from './photoEditorEngine';
import {
  applyQuickFilterToSettings,
  clearQuickFilterFromSettings,
  filterQuickPresetsByCategory,
  findQuickFilterById,
  parseQuickFilterDragPayload,
  QUICK_FILTER_PRESETS,
  serializeQuickFilterDragPayload,
} from './quickFilterPresets';

test('QUICK_FILTER_PRESETS includes Vintage Film, B&W Contrast, and Vivid HDR with valid CSS previews', () => {
  const names = QUICK_FILTER_PRESETS.map((p) => p.name);
  assert.ok(names.includes('Vintage Film'));
  assert.ok(names.includes('B&W Contrast'));
  assert.ok(names.includes('Vivid HDR'));

  for (const preset of QUICK_FILTER_PRESETS) {
    assert.ok(preset.cssPreviewFilter.length > 0, `Missing CSS filter for ${preset.name}`);
    assert.equal(preset.id, preset.lutPreset.id);
    assert.equal(preset.name, preset.lutPreset.name);
  }
});

test('serializeQuickFilterDragPayload and parseQuickFilterDragPayload round-trip quick filters and LUTs', () => {
  const payload = serializeQuickFilterDragPayload('quick-vintage-film');
  const parsed = parseQuickFilterDragPayload(payload);
  assert.ok(parsed);
  assert.equal(parsed.id, 'quick-vintage-film');
  assert.equal(parsed.name, 'Vintage Film');

  // Direct ID also resolves
  const direct = parseQuickFilterDragPayload('quick-bw-contrast');
  assert.equal(direct?.name, 'B&W Contrast');

  // Existing 36 Pro LUTs also resolve cleanly if dragged
  const firstLut = PHOTO_LUT_PRESETS[0];
  const parsedLut = parseQuickFilterDragPayload(serializeQuickFilterDragPayload(firstLut.id));
  assert.equal(parsedLut?.id, firstLut.id);

  // Unknown or empty payload returns null
  assert.equal(parseQuickFilterDragPayload(''), null);
  assert.equal(parseQuickFilterDragPayload('unknown-filter-id'), null);
});

test('applyQuickFilterToSettings applies grading parameters and preserves geometry/overlays', () => {
  const base = {
    ...DEFAULT_PHOTO_DEVELOP_SETTINGS,
    cropAspect: '1:1' as const,
    rotateQuarterTurns: 1 as const,
    flipX: true,
    trgvcWatermark: true,
  };

  const bw = applyQuickFilterToSettings(base, 'quick-bw-contrast', 100);
  assert.ok(bw);
  assert.equal(bw.bwMode, true);
  assert.equal(bw.activePresetId, 'quick-bw-contrast');
  assert.ok(bw.contrast > 20);
  // Preserved geometry & overlay flags
  assert.equal(bw.cropAspect, '1:1');
  assert.equal(bw.rotateQuarterTurns, 1);
  assert.equal(bw.flipX, true);
  assert.equal(bw.trgvcWatermark, true);

  // Strength scaling works proportionally
  const hdrHalf = applyQuickFilterToSettings(base, 'quick-vivid-hdr', 50);
  const hdrFull = applyQuickFilterToSettings(base, 'quick-vivid-hdr', 100);
  assert.ok(hdrHalf && hdrFull);
  assert.ok(hdrFull.vibrance > hdrHalf.vibrance);
  assert.equal(hdrHalf.presetStrength, 50);
  assert.equal(hdrFull.presetStrength, 100);
});

test('clearQuickFilterFromSettings resets develop grade while preserving framing and watermark', () => {
  const graded = applyQuickFilterToSettings(
    {
      ...DEFAULT_PHOTO_DEVELOP_SETTINGS,
      cropAspect: '16:9',
      rotateQuarterTurns: 2,
      flipY: true,
      trgvcWatermark: true,
      frameStyle: 'vinyl-sleeve',
    },
    'quick-vintage-film',
    100
  );
  assert.ok(graded);
  assert.equal(graded.activePresetId, 'quick-vintage-film');
  assert.ok(graded.grain > 0);

  const cleared = clearQuickFilterFromSettings(graded);
  assert.equal(cleared.activePresetId, null);
  assert.equal(cleared.grain, 0);
  assert.equal(cleared.temperature, 0);
  assert.equal(cleared.bwMode, false);
  // Framing & overlays preserved
  assert.equal(cleared.cropAspect, '16:9');
  assert.equal(cleared.rotateQuarterTurns, 2);
  assert.equal(cleared.flipY, true);
  assert.equal(cleared.trgvcWatermark, true);
  assert.equal(cleared.frameStyle, 'vinyl-sleeve');
});

test('filterQuickPresetsByCategory filters subsets accurately', () => {
  assert.equal(filterQuickPresetsByCategory('all').length, QUICK_FILTER_PRESETS.length);
  const bwOnly = filterQuickPresetsByCategory('monochrome');
  assert.ok(bwOnly.length >= 2);
  assert.ok(bwOnly.every((p) => p.category === 'monochrome'));
  assert.ok(findQuickFilterById('quick-vivid-hdr')?.category === 'hdr');
});
