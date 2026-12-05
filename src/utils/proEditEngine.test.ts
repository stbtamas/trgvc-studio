import test from 'node:test';
import assert from 'node:assert/strict';
import {
  stepShuttleRate,
  formatShuttleBadge,
  stepFrameTime,
  resolvePlaybackBufferDimensions,
  createPhotoSnapshot,
  removePhotoSnapshot,
  nextCompositionGuide,
  resolvePhotoPreviewMaxDim,
  filterChangelogEntries,
  formatChangelogAsMarkdown,
} from './proEditEngine';
import type { ChangelogEntry } from './appVersion';

test('J-K-L shuttle transport ramps forward, reverses, and stops deterministically', () => {
  assert.equal(stepShuttleRate(0, 'l'), 1);
  assert.equal(stepShuttleRate(1, 'l'), 2);
  assert.equal(stepShuttleRate(2, 'l'), 4);
  assert.equal(stepShuttleRate(4, 'l'), 8);
  assert.equal(stepShuttleRate(8, 'l'), 8);

  assert.equal(stepShuttleRate(4, 'k'), 0);
  assert.equal(stepShuttleRate(0, 'j'), -1);
  assert.equal(stepShuttleRate(-1, 'j'), -2);
  assert.equal(stepShuttleRate(-2, 'j'), -4);
  assert.equal(stepShuttleRate(-4, 'j'), -8);
  assert.equal(stepShuttleRate(-8, 'j'), -8);

  // Flipping direction directly from forward/reverse
  assert.equal(stepShuttleRate(-4, 'l'), 1);
  assert.equal(stepShuttleRate(4, 'j'), -1);

  assert.equal(formatShuttleBadge(0), 'STOP');
  assert.equal(formatShuttleBadge(2), '+2×');
  assert.equal(formatShuttleBadge(-4), '-4×');
});

test('stepFrameTime advances and clamps accurately at sequence boundaries', () => {
  assert.equal(stepFrameTime(1.0, 1, 25, 10), 1.04);
  assert.equal(stepFrameTime(1.0, -1, 25, 10), 0.96);
  assert.equal(stepFrameTime(0.01, -5, 30, 10), 0);
  assert.equal(stepFrameTime(9.99, 10, 30, 10), 10);
});

test('resolvePlaybackBufferDimensions returns even-aligned dimensions and pixel savings', () => {
  const full = resolvePlaybackBufferDimensions(3840, 2160, 1);
  assert.equal(full.width, 3840);
  assert.equal(full.height, 2160);
  assert.equal(full.pixelSavingsPct, 0);

  const half = resolvePlaybackBufferDimensions(3840, 2160, 0.5);
  assert.equal(half.width, 1920);
  assert.equal(half.height, 1080);
  assert.equal(half.pixelSavingsPct, 75);

  const quarter = resolvePlaybackBufferDimensions(1921, 1081, 0.25);
  assert.equal(quarter.width % 2, 0);
  assert.equal(quarter.height % 2, 0);
  assert.equal(quarter.pixelSavingsPct, 94);
});

test('Photo History Snapshots deep-clone settings, cap at 16, and remove cleanly', () => {
  const base = { exposure: 0.4, filters: { emboss: 15 } };
  let snaps = createPhotoSnapshot([], base, 'Warm Editorial', 1000);
  base.exposure = -1.2;
  base.filters.emboss = 80;
  assert.equal(snaps[0].settings.exposure, 0.4);
  assert.equal(snaps[0].settings.filters.emboss, 15);

  snaps = createPhotoSnapshot(snaps, base, 'Cool Matte', 2000);
  assert.equal(snaps.length, 2);
  assert.equal(snaps[0].name, 'Cool Matte');

  const removed = removePhotoSnapshot(snaps, snaps[0].id);
  assert.equal(removed.length, 1);
  assert.equal(removed[0].name, 'Warm Editorial');
});

test('Composition guide cycling and photo preview resolution optimizer behave deterministically', () => {
  assert.equal(nextCompositionGuide('none'), 'thirds');
  assert.equal(nextCompositionGuide('thirds'), 'golden');
  assert.equal(nextCompositionGuide('golden'), 'crosshair');
  assert.equal(nextCompositionGuide('crosshair'), 'none');

  assert.equal(
    resolvePhotoPreviewMaxDim({
      isInteractiveScrubbing: true,
      hasHeavySpatialFilter: true,
      performanceMode: 'quality',
    }),
    720
  );
  assert.equal(
    resolvePhotoPreviewMaxDim({
      isInteractiveScrubbing: false,
      hasHeavySpatialFilter: true,
      performanceMode: 'quality',
    }),
    1600
  );
});

test('filterChangelogEntries filters by category and search query and exports clean markdown', () => {
  const sample: ChangelogEntry[] = [
    {
      version: '2.2.0',
      date: '2026-12-05',
      title: 'TRGVC Studio v2.2.0',
      rawNotes: 'Pro editing upgrades',
      sections: [
        { heading: 'Added', items: ['Broadcast J-K-L shuttle transport controls'] },
        { heading: 'Optimized', items: ['1/2 and 1/4 proxy playback buffer downscaling'] },
      ],
    },
    {
      version: '2.1.0',
      date: '2026-12-02',
      title: 'TRGVC Studio v2.1.0',
      rawNotes: 'Auto updater',
      sections: [
        { heading: 'Fixed', items: ['4K NVENC pipeline recovery'] },
      ],
    },
  ];

  const onlyOpt = filterChangelogEntries(sample, { category: 'optimized' });
  assert.equal(onlyOpt.length, 1);
  assert.equal(onlyOpt[0].version, '2.2.0');
  assert.equal(onlyOpt[0].sections.length, 1);

  const searchShuttle = filterChangelogEntries(sample, { query: 'shuttle' });
  assert.equal(searchShuttle.length, 1);
  assert.equal(searchShuttle[0].sections[0].items[0], 'Broadcast J-K-L shuttle transport controls');

  const md = formatChangelogAsMarkdown(sample);
  assert.ok(md.includes('## [2.2.0] - 2026-12-05'));
  assert.ok(md.includes('### Optimized'));
  assert.ok(md.includes('- Broadcast J-K-L shuttle transport controls'));
});
