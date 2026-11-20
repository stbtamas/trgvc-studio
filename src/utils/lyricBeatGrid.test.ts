import test from 'node:test';
import assert from 'node:assert/strict';
import type { LyricCue } from '../types';
import {
  addLyricCueWithBeatGrid,
  applyLyricTimestampEdit,
  formatBeatGridSnapLabel,
  formatCueTimecode,
  moveLyricCueWithBeatGrid,
  resizeLyricCueWithBeatGrid,
  resolveCombinedBeatPhaseMs,
  resolveEffectiveBeatGrid,
  snapAllLyricCuesToBeatGrid,
  snapTimestampToBeatGrid,
  splitLyricCueWithBeatGrid,
  stampLyricCueToPlayhead,
  stepAllLyricCuesByGrid,
} from './lyricBeatGrid';

test('resolveEffectiveBeatGrid normalizes zero-jitter origin and applies manual phase offset', () => {
  // 120 BPM => 0.5s beat period; 0.015s FFT window jitter normalizes cleanly to 0
  const zeroJitter = resolveEffectiveBeatGrid({
    bpm: 120,
    beatOriginSec: 0.015,
    beatPhaseOffsetMs: 0,
    division: 'beat',
    duration: 20,
  });
  assert.equal(zeroJitter.beatPeriodSec, 0.5);
  assert.equal(zeroJitter.stepSec, 0.5);
  assert.equal(zeroJitter.originSec, 0);

  // Genuine 0.22s beat origin plus +30ms manual offset => 0.25s grid origin
  const shifted = resolveEffectiveBeatGrid({
    bpm: 120,
    beatOriginSec: 0.22,
    beatPhaseOffsetMs: 30,
    division: 'beat',
    duration: 20,
  });
  assert.ok(Math.abs(shifted.originSec - 0.25) < 1e-6);

  // Half-beat and bar subdivisions scale stepSec accurately
  const halfBeat = resolveEffectiveBeatGrid({ bpm: 120, division: 'half-beat', duration: 20 });
  assert.equal(halfBeat.stepSec, 0.25);

  const bar = resolveEffectiveBeatGrid({ bpm: 120, division: 'bar', duration: 20 });
  assert.equal(bar.stepSec, 2.0);

  assert.equal(resolveCombinedBeatPhaseMs(120, 0.01, 20), 20);
  assert.equal(resolveCombinedBeatPhaseMs(120, 0.2, 25), 225);
});

test('snapTimestampToBeatGrid aligns arbitrary timestamps to nearest estimated beat', () => {
  const grid = { bpm: 120, beatOriginSec: 0, duration: 20, division: 'beat' as const };

  // 1.23s -> Beat #3 at 1.0s; 1.32s -> Beat #4 at 1.5s
  const snapDown = snapTimestampToBeatGrid(1.23, grid);
  assert.equal(snapDown.snapped, true);
  assert.equal(snapDown.timeSec, 1.0);
  assert.equal(snapDown.gridIndex, 3);
  assert.equal(snapDown.deltaMs, -230);

  const snapUp = snapTimestampToBeatGrid(1.32, grid);
  assert.equal(snapUp.timeSec, 1.5);
  assert.equal(snapUp.gridIndex, 4);
  assert.equal(snapUp.deltaMs, 180);

  // Off-zero audio beat origin (0.18s at 120 BPM => beats at 0.18, 0.68, 1.18, 1.68...)
  const shiftedGrid = { bpm: 120, beatOriginSec: 0.18, duration: 20, division: 'beat' as const };
  const snapShifted = snapTimestampToBeatGrid(1.31, shiftedGrid);
  assert.equal(snapShifted.timeSec, 1.18);

  // Clamps to nearest in-bounds beat near track end
  const shortTrack = { bpm: 120, beatOriginSec: 0.2, duration: 10.1, division: 'beat' as const };
  const nearEnd = snapTimestampToBeatGrid(10.05, shortTrack);
  assert.ok(nearEnd.timeSec <= 10.1);
  assert.equal(nearEnd.timeSec, 9.7);
});

test('applyLyricTimestampEdit snaps manual start/end edits when enabled and preserves exact value when disabled', () => {
  const cues: LyricCue[] = [
    { id: 'c1', startTime: 0.4, endTime: 3.8, text: 'Line 1' },
    { id: 'c2', startTime: 4.0, endTime: 7.8, text: 'Line 2' },
  ];
  const grid = { bpm: 120, beatOriginSec: 0, duration: 20, division: 'beat' as const };

  // Enabled: 1.32s snaps cleanly to 1.5s
  const snappedEdit = applyLyricTimestampEdit({
    cues,
    cueId: 'c1',
    field: 'startTime',
    rawTimeSec: 1.32,
    grid,
    snapEnabled: true,
  });
  assert.equal(snappedEdit.cues[0].startTime, 1.5);
  assert.equal(snappedEdit.snap?.deltaMs, 180);
  assert.equal(formatBeatGridSnapLabel(snappedEdit.snap!, 'beat'), 'Snapped to Beat #4 (+180ms)');

  // Disabled: 1.32s stays exact
  const freeEdit = applyLyricTimestampEdit({
    cues,
    cueId: 'c1',
    field: 'startTime',
    rawTimeSec: 1.32,
    grid,
    snapEnabled: false,
  });
  assert.equal(freeEdit.cues[0].startTime, 1.32);
  assert.equal(freeEdit.snap, null);

  // End time edit snaps while preserving minimum 0.3s duration
  const tightEndEdit = applyLyricTimestampEdit({
    cues: [{ id: 'c1', startTime: 2.0, endTime: 4.0, text: 'Line 1' }],
    cueId: 'c1',
    field: 'endTime',
    rawTimeSec: 2.1,
    grid,
    snapEnabled: true,
  });
  assert.equal(tightEndEdit.cues[0].endTime, 2.5);
});

test('moveLyricCueWithBeatGrid and resizeLyricCueWithBeatGrid snap timeline adjustments cleanly', () => {
  const cues: LyricCue[] = [{ id: 'c1', startTime: 2.0, endTime: 5.0, text: 'Chorus' }];
  const grid = { bpm: 120, beatOriginSec: 0, duration: 20, division: 'beat' as const };

  const moved = moveLyricCueWithBeatGrid({
    cues,
    cueId: 'c1',
    proposedStartSec: 4.21,
    grid,
    snapEnabled: true,
  });
  assert.equal(moved.cues[0].startTime, 4.0);
  assert.equal(moved.cues[0].endTime, 7.0);
  assert.equal(moved.snap?.gridIndex, 9);

  const resized = resizeLyricCueWithBeatGrid({
    cues,
    cueId: 'c1',
    edge: 'end',
    proposedTimeSec: 6.38,
    grid,
    snapEnabled: true,
  });
  assert.equal(resized.cues[0].endTime, 6.5);
});

test('stampLyricCueToPlayhead, addLyricCueWithBeatGrid, and splitLyricCueWithBeatGrid align to beats', () => {
  const cues: LyricCue[] = [{ id: 'c1', startTime: 1.0, endTime: 5.0, text: 'Hold the frequency high' }];
  const grid = { bpm: 120, beatOriginSec: 0, duration: 20, division: 'beat' as const };

  const stamped = stampLyricCueToPlayhead({
    cues,
    cueId: 'c1',
    playheadSec: 2.34,
    grid,
    snapEnabled: true,
  });
  assert.equal(stamped.cues[0].startTime, 2.5);
  assert.equal(stamped.cues[0].endTime, 6.5);

  const added = addLyricCueWithBeatGrid({
    cues: [],
    rawTimeSec: 6.18,
    grid,
    snapEnabled: true,
    id: 'new-1',
  });
  assert.equal(added.createdId, 'new-1');
  assert.equal(added.cues[0].startTime, 6.0);
  assert.equal(added.cues[0].endTime, 8.5);

  const split = splitLyricCueWithBeatGrid({
    cues,
    rawTimeSec: 2.88,
    grid,
    snapEnabled: true,
    newId: 'c1-b',
  });
  assert.equal(split.splitCueId, 'c1-b');
  assert.equal(split.cues[0].endTime, 3.0);
  assert.equal(split.cues[1].startTime, 3.0);
});

test('snapAllLyricCuesToBeatGrid and stepAllLyricCuesByGrid quantize cues without overlaps', () => {
  const cues: LyricCue[] = [
    { id: '1', startTime: 0.4, endTime: 3.8, text: 'Line 1' },
    { id: '2', startTime: 4.12, endTime: 7.82, text: 'Line 2' },
    { id: '3', startTime: 8.15, endTime: 11.72, text: 'Line 3' },
  ];
  const grid = { bpm: 120, beatOriginSec: 0, duration: 20, division: 'beat' as const };

  const quantized = snapAllLyricCuesToBeatGrid(cues, grid);
  assert.equal(quantized.adjustedCount, 3);
  assert.deepEqual(
    quantized.cues.map((c) => [c.startTime, c.endTime]),
    [
      [0.5, 4.0],
      [4.0, 8.0],
      [8.0, 11.5],
    ]
  );

  // Stepping forward by 1 beat moves every cue +0.5s locked to the grid
  const stepped = stepAllLyricCuesByGrid(quantized.cues, 1, grid);
  assert.deepEqual(
    stepped.cues.map((c) => [c.startTime, c.endTime]),
    [
      [1.0, 4.5],
      [4.5, 8.5],
      [8.5, 12.0],
    ]
  );
});

test('formatCueTimecode displays tenths cleanly and preserves hundredths for non-round beats', () => {
  assert.equal(formatCueTimecode(0), '00:00.0');
  assert.equal(formatCueTimecode(1.5), '00:01.5');
  assert.equal(formatCueTimecode(1.499), '00:01.5');
  assert.equal(formatCueTimecode(1.47), '00:01.47');
  assert.equal(formatCueTimecode(65.25), '01:05.25');
});
