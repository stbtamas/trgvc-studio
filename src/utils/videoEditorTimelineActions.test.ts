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
