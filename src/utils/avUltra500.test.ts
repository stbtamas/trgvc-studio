import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createDemoAlbumItems,
  DEFAULT_ALBUM_EXPORT_OPTIONS,
  DEFAULT_ALBUM_METADATA,
} from './albumBatchEngine';
import {
  AV_ULTRA_500_CATEGORIES,
  AV_ULTRA_500_FEATURES,
  executeAvUltra500Feature,
  filterAvUltra500Features,
} from './avUltra500';

describe('avUltra500 (500 Extra Video/Audio Features & Optimizations)', () => {
  it('contains exactly 500 unique, sequentially numbered features across 10 categories of 50', () => {
    assert.equal(AV_ULTRA_500_CATEGORIES.length, 10);
    assert.equal(AV_ULTRA_500_FEATURES.length, 500);

    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const countsByCat = new Map<string, number>();

    AV_ULTRA_500_FEATURES.forEach((feat, idx) => {
      assert.equal(feat.number, idx + 1, `Expected #${idx + 1} but got #${feat.number}`);
      assert.ok(!seenIds.has(feat.id), `Duplicate ID: ${feat.id}`);
      assert.ok(!seenNames.has(feat.name), `Duplicate Name: ${feat.name}`);
      seenIds.add(feat.id);
      seenNames.add(feat.name);
      countsByCat.set(feat.category, (countsByCat.get(feat.category) ?? 0) + 1);
    });

    for (const cat of AV_ULTRA_500_CATEGORIES) {
      assert.equal(countsByCat.get(cat.id), 50, `Category ${cat.id} should have 50 features`);
    }
  });

  it('filters accurately by category and search query', () => {
    assert.equal(filterAvUltra500Features('all', '').length, 500);
    assert.equal(filterAvUltra500Features('audio-trim-edit', '').length, 50);
    assert.equal(filterAvUltra500Features('video-optimization', '').length, 50);

    const trimMatches = filterAvUltra500Features('all', 'trim');
    assert.ok(trimMatches.length >= 15);
    const numMatch = filterAvUltra500Features('all', '#500');
    assert.equal(numMatch.length, 1);
    assert.equal(numMatch[0].number, 500);
  });

  it('executes every single one of all 500 features cleanly without errors', () => {
    const baseItems = createDemoAlbumItems();
    for (const feat of AV_ULTRA_500_FEATURES) {
      const result = executeAvUltra500Feature(feat.id, {
        items: baseItems.map((it) => ({
          ...it,
          metadata: { ...it.metadata },
          audioEdit: { ...it.audioEdit },
          videoEdit: { ...it.videoEdit },
        })),
        selectedItemId: baseItems[0].id,
        albumMeta: { ...DEFAULT_ALBUM_METADATA },
        exportOptions: { ...DEFAULT_ALBUM_EXPORT_OPTIONS },
      });
      assert.equal(
        result.applied,
        true,
        `Feature #${feat.number} (${feat.id}: ${feat.name}) failed to apply: ${result.summary}`
      );
      assert.ok(result.summary.length > 0);
    }
  });
});
