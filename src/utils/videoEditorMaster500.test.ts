import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createVideoClip,
  DEFAULT_VIDEO_COLOR_GRADE,
  DEFAULT_VIDEO_EXPORT_OPTIONS,
  DEFAULT_VIDEO_TITLE_OVERLAY,
  DEFAULT_VIDEO_TRANSFORM,
} from './videoEditorPro200';
import { DEFAULT_VIDEO_PREVIEW_PERF } from './videoEditorUltra500';
import { DEFAULT_TIMELINE_TRACKS } from './videoTimelinePro';
import {
  executeVideoMaster500Feature,
  filterVideoMaster500Features,
  VIDEO_MASTER_500_CATEGORIES,
  VIDEO_MASTER_500_FEATURES,
} from './videoEditorMaster500';

test('VIDEO_MASTER_500_FEATURES has exactly 500 unique tools (#701..#1200) across 10 categories of 50', () => {
  assert.equal(VIDEO_MASTER_500_CATEGORIES.length, 10);
  assert.equal(VIDEO_MASTER_500_FEATURES.length, 500);

  const ids = new Set<string>();
  const names = new Set<string>();
  const catCounts = new Map<string, number>();

  VIDEO_MASTER_500_FEATURES.forEach((feat, idx) => {
    assert.equal(feat.number, 701 + idx);
    assert.equal(feat.localIndex, idx + 1);
    assert.ok(!ids.has(feat.id), `Duplicate ID: ${feat.id}`);
    assert.ok(!names.has(feat.name), `Duplicate Name: ${feat.name}`);
    ids.add(feat.id);
    names.add(feat.name);
    catCounts.set(feat.category, (catCounts.get(feat.category) ?? 0) + 1);
  });

  for (const cat of VIDEO_MASTER_500_CATEGORIES) {
    assert.equal(catCounts.get(cat.id), 50, `Expected 50 features in ${cat.id}`);
  }
});

test('filterVideoMaster500Features filters accurately by category, query, and number', () => {
  assert.equal(filterVideoMaster500Features('all', '').length, 500);
  assert.equal(filterVideoMaster500Features('broll-pip-layers', '').length, 50);
  assert.ok(filterVideoMaster500Features('all', 'TikTok').length >= 3);
  assert.equal(filterVideoMaster500Features('all', '1200').length, 1);
});

test('every single one of all 500 new tools (#701..#1200) executes cleanly without errors', () => {
  const baseClips = [
    createVideoClip({ id: 'c1', name: 'Intro Clip', sourceKind: 'demo', fileIndex: 0, durationSec: 8, colorIndex: 0 }),
    createVideoClip({ id: 'c2', name: 'Main Scene', sourceKind: 'demo', fileIndex: 0, durationSec: 10, colorIndex: 1 }),
  ];

  let executed = 0;
  for (const feat of VIDEO_MASTER_500_FEATURES) {
    const res = executeVideoMaster500Feature(feat.id, {
      clips: baseClips.map((c) => ({ ...c })),
      selectedClipId: 'c1',
      selectedClipIds: ['c1'],
      playheadSec: 3.0,
      brollClips: [
        {
          id: 'ov-seed',
          name: 'Seed B-Roll',
          sourceKind: 'demo',
          fileIndex: 0,
          startSec: 1,
          durationSec: 4,
          layout: 'pip-br',
          opacityPct: 95,
          scalePct: 34,
          colorTag: '#a855f7',
        },
      ],
      markers: [
        { id: 'mk-1', timeSec: 1.5, label: 'Start', color: '#38bdf8' },
        { id: 'mk-2', timeSec: 6.5, label: 'Drop', color: '#f59e0b' },
      ],
      inOut: { inSec: 1, outSec: 10 },
      timelineZoomPct: 100,
      snapEnabled: true,
      toolMode: 'select',
      tracks: DEFAULT_TIMELINE_TRACKS.map((t) => ({ ...t })),
      grade: { ...DEFAULT_VIDEO_COLOR_GRADE },
      transform: { ...DEFAULT_VIDEO_TRANSFORM },
      titleOverlay: { ...DEFAULT_VIDEO_TITLE_OVERLAY },
      exportOptions: { ...DEFAULT_VIDEO_EXPORT_OPTIONS },
      perfConfig: { ...DEFAULT_VIDEO_PREVIEW_PERF },
    });
    assert.equal(res.applied, true, `Tool #${feat.number} (${feat.name}) failed to apply: ${res.summary}`);
    assert.ok(res.summary.length > 0);
    executed += 1;
  }
  assert.equal(executed, 500);
});
