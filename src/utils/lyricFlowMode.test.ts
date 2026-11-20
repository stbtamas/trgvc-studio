import assert from 'node:assert/strict';
import test from 'node:test';
import type { LyricCue } from '../types';
import {
  computeCardDragDeltaSec,
  computeFlowGroupBounds,
  computeFlowGroupGaps,
  computeTrackDragDeltaSec,
  formatFlowDeltaSec,
  selectFlowCuesFrom,
  shiftSelectedCuesPreservingGaps,
  toggleFlowCueSelection,
} from './lyricFlowMode';

const SAMPLE_CUES: LyricCue[] = [
  { id: 'c1', startTime: 0.4, endTime: 3.8, text: 'Static clears across the midnight dial' },
  { id: 'c2', startTime: 4.0, endTime: 7.8, text: 'Every kickdrum shakes the studio glass' },
  { id: 'c3', startTime: 8.5, endTime: 11.8, text: 'Hold the frequency until the morning breaks' },
  { id: 'c4', startTime: 12.0, endTime: 15.8, text: 'Neon horizons rising in the bassline' },
  { id: 'c5', startTime: 16.0, endTime: 19.6, text: 'Fade out slow into the open signal' },
];

test('toggleFlowCueSelection and selectFlowCuesFrom support single toggles, Shift+Click ranges, and ripple selection', () => {
  const ordered = SAMPLE_CUES.map((c) => c.id);

  const s1 = toggleFlowCueSelection([], 'c2', ordered);
  assert.deepEqual(s1, ['c2']);

  const s2 = toggleFlowCueSelection(s1, 'c4', ordered, { shiftKey: true, anchorId: 'c2' });
  assert.deepEqual(s2, ['c2', 'c3', 'c4']);

  const s3 = toggleFlowCueSelection(s2, 'c3', ordered);
  assert.deepEqual(s3, ['c2', 'c4']);

  assert.deepEqual(selectFlowCuesFrom(SAMPLE_CUES, 'c3'), ['c3', 'c4', 'c5']);
});

test('shiftSelectedCuesPreservingGaps shifts selected cues together while preserving exact relative gaps and leaving unselected cues untouched', () => {
  const origGaps = computeFlowGroupGaps(SAMPLE_CUES, ['c2', 'c3', 'c4']);
  assert.deepEqual(origGaps, [
    { fromId: 'c2', toId: 'c3', gapSec: 0.7 },
    { fromId: 'c3', toId: 'c4', gapSec: 0.2 },
  ]);

  const result = shiftSelectedCuesPreservingGaps({
    cues: SAMPLE_CUES,
    selectedIds: ['c2', 'c3', 'c4'],
    rawDeltaSec: 2.25,
    duration: 25,
    snapEnabled: false,
  });

  assert.equal(result.appliedDeltaSec, 2.25);
  assert.equal(result.shiftedCount, 3);
  assert.equal(result.wasClamped, false);

  const byId = new Map(result.cues.map((c) => [c.id, c]));
  // Unselected untouched
  assert.equal(byId.get('c1')?.startTime, 0.4);
  assert.equal(byId.get('c5')?.startTime, 16.0);

  // Selected shifted rigidly
  assert.equal(byId.get('c2')?.startTime, 6.25);
  assert.equal(byId.get('c2')?.endTime, 10.05);
  assert.equal(byId.get('c3')?.startTime, 10.75);
  assert.equal(byId.get('c3')?.endTime, 14.05);
  assert.equal(byId.get('c4')?.startTime, 14.25);
  assert.equal(byId.get('c4')?.endTime, 18.05);

  // Gaps remain strictly identical
  const nextGaps = computeFlowGroupGaps(result.cues, ['c2', 'c3', 'c4']);
  assert.deepEqual(nextGaps, origGaps);
});

test('shiftSelectedCuesPreservingGaps clamps rigidly at 0s and track duration without compressing inter-cue gaps', () => {
  const leftClamp = shiftSelectedCuesPreservingGaps({
    cues: SAMPLE_CUES,
    selectedIds: ['c1', 'c2'],
    rawDeltaSec: -5.0,
    duration: 20,
  });

  assert.equal(leftClamp.wasClamped, true);
  assert.equal(leftClamp.appliedDeltaSec, -0.4);
  assert.equal(leftClamp.cues[0].startTime, 0);
  assert.equal(leftClamp.cues[0].endTime, 3.4);
  assert.equal(leftClamp.cues[1].startTime, 3.6);
  assert.equal(leftClamp.cues[1].endTime, 7.4);
  assert.deepEqual(computeFlowGroupGaps(leftClamp.cues, ['c1', 'c2']), [
    { fromId: 'c1', toId: 'c2', gapSec: 0.2 },
  ]);

  const rightClamp = shiftSelectedCuesPreservingGaps({
    cues: SAMPLE_CUES,
    selectedIds: ['c4', 'c5'],
    rawDeltaSec: 10.0,
    duration: 20,
  });

  assert.equal(rightClamp.wasClamped, true);
  assert.equal(rightClamp.appliedDeltaSec, 0.4);
  assert.equal(rightClamp.cues[3].startTime, 12.4);
  assert.equal(rightClamp.cues[4].endTime, 20.0);
  assert.deepEqual(computeFlowGroupGaps(rightClamp.cues, ['c4', 'c5']), [
    { fromId: 'c4', toId: 'c5', gapSec: 0.2 },
  ]);
});

test('shiftSelectedCuesPreservingGaps with snapEnabled snaps anchor to beat grid while locking all relative gaps', () => {
  const result = shiftSelectedCuesPreservingGaps({
    cues: SAMPLE_CUES,
    selectedIds: ['c1', 'c2'],
    rawDeltaSec: 1.18,
    anchorCueId: 'c1',
    duration: 20,
    grid: { bpm: 120, beatOriginSec: 0, beatPhaseOffsetMs: 0, division: 'beat', duration: 20 },
    snapEnabled: true,
  });

  assert.equal(result.snappedAnchorSec, 1.5);
  assert.equal(result.appliedDeltaSec, 1.1);
  assert.equal(result.cues[0].startTime, 1.5);
  assert.equal(result.cues[0].endTime, 4.9);
  assert.equal(result.cues[1].startTime, 5.1);
  assert.equal(result.cues[1].endTime, 8.9);
  assert.deepEqual(computeFlowGroupGaps(result.cues, ['c1', 'c2']), [
    { fromId: 'c1', toId: 'c2', gapSec: 0.2 },
  ]);
});

test('computeFlowGroupBounds, drag delta helpers, and formatFlowDeltaSec return accurate values', () => {
  const bounds = computeFlowGroupBounds(SAMPLE_CUES, ['c2', 'c3'], 20)!;
  assert.equal(bounds.minStart, 4.0);
  assert.equal(bounds.maxEnd, 11.8);
  assert.equal(bounds.minDeltaSec, -4.0);
  assert.equal(bounds.maxDeltaSec, 8.2);
  assert.deepEqual(bounds.preservedGapsSec, [0.7]);

  assert.equal(computeTrackDragDeltaSec(80, 320, 20), 5);
  assert.equal(computeCardDragDeltaSec(64, 10, 32), 2);
  assert.equal(computeCardDragDeltaSec(10, -48, 32), -1.5);
  assert.equal(formatFlowDeltaSec(1.5), '+1.50s');
  assert.equal(formatFlowDeltaSec(-0.25), '-0.25s');
});
