import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampTransitionDurationSec,
  formatTransitionDurationWithFrames,
  removeClipsFromTimeline,
  resolveMonitorCanvasDimensions,
  TRANSITION_DURATION_MAX_SEC,
  TRANSITION_DURATION_MIN_SEC,
} from './videoEditorTimelineActions';
import { createVideoClip } from './videoEditorPro200';

test('clampTransitionDurationSec clamps to 0.15s..4.00s in 0.05s steps and formats frames', () => {
  assert.equal(clampTransitionDurationSec(0.01), TRANSITION_DURATION_MIN_SEC);
  assert.equal(clampTransitionDurationSec(9.9), TRANSITION_DURATION_MAX_SEC);
  assert.equal(clampTransitionDurationSec(1.23), 1.25);
  assert.equal(clampTransitionDurationSec(0.85), 0.85);
  assert.equal(formatTransitionDurationWithFrames(0.85, 30), '0.85s · 26f');
  assert.equal(formatTransitionDurationWithFrames(2.0, 60), '2.00s · 120f');
});

test('resolveMonitorCanvasDimensions uses crisp Full HD / Native quality instead of 800x450 blur', () => {
  const fhd = resolveMonitorCanvasDimensions('16:9', 1920, 1080, 1);
  assert.equal(fhd.logicalW, 1920);
  assert.equal(fhd.logicalH, 1080);
  assert.equal(fhd.backingW, 1920);
  assert.equal(fhd.backingH, 1080);

  // 4K 16:9 source scales crisply to 2560x1440 QHD in Native mode
  const uhd = resolveMonitorCanvasDimensions('16:9', 3840, 2160, 1);
  assert.equal(uhd.backingW, 2560);
  assert.equal(uhd.backingH, 1440);

  // 1/2 proxy scales cleanly without odd pixel dimensions
  const half = resolveMonitorCanvasDimensions('16:9', 1920, 1080, 0.5);
  assert.equal(half.backingW, 960);
  assert.equal(half.backingH, 540);

  // Source aspect preserves native portrait dimensions
  const portrait = resolveMonitorCanvasDimensions('source', 1080, 1920, 1);
  assert.equal(portrait.backingW, 1080);
  assert.equal(portrait.backingH, 1920);
});

test('removeClipsFromTimeline deletes single clips, multi-selected clips, and even the final clip cleanly', () => {
  const c1 = createVideoClip({ id: 'c1', name: 'A.mp4', sourceKind: 'upload', fileIndex: 0, durationSec: 8 });
  const c2 = {
    ...createVideoClip({ id: 'c2', name: 'B.mp4', sourceKind: 'upload', fileIndex: 1, durationSec: 10 }),
    transitionInId: 'tr-wave',
    transitionDurationSec: 1.2,
  };
  const c3 = {
    ...createVideoClip({ id: 'c3', name: 'C.mp4', sourceKind: 'upload', fileIndex: 2, durationSec: 6 }),
    transitionInId: 'tr-dip-black',
    transitionDurationSec: 0.9,
  };

  // Delete first clip -> c2 becomes clip 0 and its orphaned transitionInId resets to tr-cut
  const afterDelFirst = removeClipsFromTimeline([c1, c2, c3], ['c1'], 'c1');
  assert.equal(afterDelFirst.clips.length, 2);
  assert.equal(afterDelFirst.clips[0].id, 'c2');
  assert.equal(afterDelFirst.clips[0].transitionInId, 'tr-cut');
  assert.equal(afterDelFirst.clips[0].transitionDurationSec, 0);
  assert.equal(afterDelFirst.clips[1].transitionInId, 'tr-dip-black');
  assert.equal(afterDelFirst.nextSelectedClipId, 'c2');

  // Multi-select delete c2 + c3 -> cleanly empties timeline with no trapped clip
  const afterDelAll = removeClipsFromTimeline(afterDelFirst.clips, ['c2', 'c3'], 'c2');
  assert.equal(afterDelAll.clips.length, 0);
  assert.equal(afterDelAll.removedClips.length, 2);
  assert.equal(afterDelAll.nextSelectedClipId, '');
});

test('computeMarqueeRect and findItemsIntersectingMarquee select clips across V1, overlays, and audio tracks in any drag direction', async () => {
  const {
    computeMarqueeRect,
    findItemsIntersectingMarquee,
    toggleMultiSelectionId,
    removeMultiTrackSelection,
  } = await import('./videoEditorTimelineActions');

  // Reverse drag (bottom-right to top-left)
  const rect = computeMarqueeRect(320, 180, 100, 40);
  assert.deepEqual(rect, { left: 100, top: 40, right: 320, bottom: 180, width: 220, height: 140 });

  const hits = findItemsIntersectingMarquee(rect, [
    { id: 'v1-a', kind: 'v1', left: 20, top: 80, right: 90, bottom: 130 }, // outside left
    { id: 'v1-b', kind: 'v1', left: 95, top: 80, right: 200, bottom: 130 }, // intersects
    { id: 'v1-c', kind: 'v1', left: 210, top: 80, right: 350, bottom: 130 }, // intersects
    { id: 'ov-1', kind: 'overlay', left: 150, top: 30, right: 260, bottom: 60 }, // intersects
    { id: 'au-1', kind: 'audio', left: 120, top: 160, right: 240, bottom: 200 }, // intersects
    { id: 'au-2', kind: 'audio', left: 400, top: 160, right: 500, bottom: 200 }, // outside right
  ]);
  assert.deepEqual(hits.v1Ids, ['v1-b', 'v1-c']);
  assert.deepEqual(hits.overlayIds, ['ov-1']);
  assert.deepEqual(hits.audioIds, ['au-1']);

  // Click toggle in multi-select mode
  assert.deepEqual(toggleMultiSelectionId(['v1-a'], 'v1-b'), ['v1-a', 'v1-b']);
  assert.deepEqual(toggleMultiSelectionId(['v1-a', 'v1-b'], 'v1-a'), ['v1-b']);

  // Atomic multi-track simultaneous delete
  const c1 = createVideoClip({ id: 'v1-a', name: 'A', sourceKind: 'demo', fileIndex: 0, durationSec: 5 });
  const c2 = {
    ...createVideoClip({ id: 'v1-b', name: 'B', sourceKind: 'demo', fileIndex: 0, durationSec: 5 }),
    transitionInId: 'tr-wave',
    transitionDurationSec: 1.0,
  };
  const c3 = {
    ...createVideoClip({ id: 'v1-c', name: 'C', sourceKind: 'demo', fileIndex: 0, durationSec: 5 }),
    transitionInId: 'tr-dip-black',
    transitionDurationSec: 0.8,
  };

  const removed = removeMultiTrackSelection({
    clips: [c1, c2, c3],
    brollClips: [{ id: 'ov-1' }, { id: 'ov-2' }],
    audioClips: [{ id: 'au-1' }, { id: 'au-2' }],
    v1Ids: ['v1-b', 'v1-c'],
    overlayIds: ['ov-1'],
    audioIds: ['au-1'],
    currentSelectedV1Id: 'v1-b',
  });
  assert.equal(removed.removedCount, 4);
  assert.equal(removed.removedV1Count, 2);
  assert.equal(removed.removedOverlayCount, 1);
  assert.equal(removed.removedAudioCount, 1);
  assert.deepEqual(removed.clips.map((c) => c.id), ['v1-a']);
  assert.deepEqual(removed.brollClips.map((o) => o.id), ['ov-2']);
  assert.deepEqual(removed.audioClips.map((a) => a.id), ['au-2']);
  assert.equal(removed.nextSelectedV1Id, 'v1-a');
});

test('media bin drag payload round-trips cleanly and reorderTimelineTracks respects Premiere visual/audio groups', async () => {
  const {
    serializeMediaBinDragPayload,
    parseMediaBinDragPayload,
    reorderTimelineTracks,
  } = await import('./videoEditorTimelineActions');

  const raw = serializeMediaBinDragPayload({
    id: 'pic-1',
    name: 'Title Card.png',
    mediaKind: 'picture',
    sourceKind: 'upload',
    fileIndex: 0,
    durationSec: 4.5,
    previewUrl: 'blob:demo',
  });
  const parsed = parseMediaBinDragPayload(raw);
  assert.ok(parsed);
  assert.equal(parsed.name, 'Title Card.png');
  assert.equal(parsed.mediaKind, 'picture');
  assert.equal(parsed.durationSec, 4.5);
  assert.equal(parseMediaBinDragPayload('not-json'), null);

  const tracks = [
    { id: 'v3', kind: 'video' },
    { id: 'v2', kind: 'video' },
    { id: 'v1', kind: 'video' },
    { id: 't1', kind: 'title' },
    { id: 'a1', kind: 'audio' },
    { id: 'a2', kind: 'audio' },
    { id: 'a3', kind: 'audio' },
  ];

  // Reorder visual track v3 below v2
  const reorderedVisual = reorderTimelineTracks(tracks, 'v3', 'v2');
  assert.deepEqual(reorderedVisual.map((t) => t.id), ['v2', 'v3', 'v1', 't1', 'a1', 'a2', 'a3']);

  // Reorder audio track a3 above a2
  const reorderedAudio = reorderTimelineTracks(tracks, 'a3', 'a2');
  assert.deepEqual(reorderedAudio.map((t) => t.id), ['v3', 'v2', 'v1', 't1', 'a1', 'a3', 'a2']);

  // Prevent mixing audio into visual group
  const crossGroup = reorderTimelineTracks(tracks, 'a2', 'v2');
  assert.deepEqual(crossGroup.map((t) => t.id), tracks.map((t) => t.id));
});


