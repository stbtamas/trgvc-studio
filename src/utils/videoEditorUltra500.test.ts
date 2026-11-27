import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createVideoClip,
  DEFAULT_VIDEO_COLOR_GRADE,
  DEFAULT_VIDEO_EXPORT_OPTIONS,
  DEFAULT_VIDEO_TITLE_OVERLAY,
  DEFAULT_VIDEO_TRANSFORM,
} from './videoEditorPro200';
import {
  DEFAULT_VIDEO_PREVIEW_PERF,
  executeVideoUltra500Feature,
  filterVideoUltra500Features,
  VIDEO_ULTRA_500_CATEGORIES,
  VIDEO_ULTRA_500_FEATURES,
} from './videoEditorUltra500';

describe('videoEditorUltra500 (500 Additional Video Editing Features & Optimizations)', () => {
  it('contains exactly 500 unique features numbered #201..#700 across 10 categories of 50', () => {
    assert.equal(VIDEO_ULTRA_500_CATEGORIES.length, 10);
    assert.equal(VIDEO_ULTRA_500_FEATURES.length, 500);

    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const perCat = new Map<string, number>();

    VIDEO_ULTRA_500_FEATURES.forEach((feat, idx) => {
      assert.equal(feat.localIndex, idx + 1);
      assert.equal(feat.number, 201 + idx);
      assert.ok(!seenIds.has(feat.id), `Duplicate ID: ${feat.id}`);
      assert.ok(!seenNames.has(feat.name), `Duplicate Name: ${feat.name}`);
      seenIds.add(feat.id);
      seenNames.add(feat.name);
      perCat.set(feat.category, (perCat.get(feat.category) ?? 0) + 1);
    });

    for (const cat of VIDEO_ULTRA_500_CATEGORIES) {
      assert.equal(perCat.get(cat.id), 50, `Expected 50 features in ${cat.id}`);
    }
  });

  it('filters accurately by category, keyword, and feature number', () => {
    assert.equal(filterVideoUltra500Features('all', '').length, 500);
    assert.equal(filterVideoUltra500Features('playback-preview-opt', '').length, 50);
    assert.equal(filterVideoUltra500Features('render-pipeline-opt', '').length, 50);

    const proxyMatches = filterVideoUltra500Features('all', 'proxy');
    assert.ok(proxyMatches.length >= 5);

    const num700 = filterVideoUltra500Features('all', '#700');
    assert.equal(num700.length, 1);
    assert.equal(num700[0].number, 700);
  });

  it('executes every single one of all 500 video features & optimizations cleanly', () => {
    const baseClipA = createVideoClip({
      id: 'clip-1',
      name: 'Main Camera A',
      sourceKind: 'demo',
      fileIndex: 0,
      durationSec: 24,
      colorIndex: 0,
    });
    const baseClipB = createVideoClip({
      id: 'clip-2',
      name: 'B-Roll Drone 4K',
      sourceKind: 'demo',
      fileIndex: 0,
      durationSec: 18,
      colorIndex: 1,
    });

    for (const feat of VIDEO_ULTRA_500_FEATURES) {
      const result = executeVideoUltra500Feature(feat.id, {
        clips: [
          { ...baseClipA },
          { ...baseClipB },
        ],
        selectedClipId: 'clip-1',
        playheadSec: 6,
        grade: { ...DEFAULT_VIDEO_COLOR_GRADE },
        transform: { ...DEFAULT_VIDEO_TRANSFORM },
        titleOverlay: { ...DEFAULT_VIDEO_TITLE_OVERLAY },
        exportOptions: { ...DEFAULT_VIDEO_EXPORT_OPTIONS },
        perfConfig: { ...DEFAULT_VIDEO_PREVIEW_PERF },
      });

      assert.equal(
        result.applied,
        true,
        `Feature #${feat.number} (${feat.id}: ${feat.name}) failed: ${result.summary}`
      );
      assert.ok(result.summary.length > 0);
    }
  });
});
