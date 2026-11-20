import test from 'node:test';
import assert from 'node:assert/strict';
import type { LyricCue } from '../types';
import {
  addLyricCueAtTime,
  addTimelineMarker,
  buildTimelineBeatGrid,
  generateTimelineBeatMarkers,
  generateTimelineRulerTicks,
  moveLyricCue,
  resizeLyricCueEdge,
  sanitizeTimelineMarkers,
  snapTimeToTimelineTargets,
  splitLyricCueAtTime,
  stepBeatTime,
  stepFrameTime,
} from './timelineEditor';
import { getWaveformWindow } from './waveformZoom';

test('generateTimelineRulerTicks adapts tick density to zoom window', () => {
  const fullWindow = getWaveformWindow(20, 0, 1);
  const fullTicks = generateTimelineRulerTicks(fullWindow);
  const fullMajors = fullTicks.filter((t) => t.major);
  assert.ok(fullMajors.length >= 4);
  assert.equal(fullMajors[0].timeSec, 0);

  const zoomedWindow = getWaveformWindow(20, 10, 8); // 2.5s span
  const zoomedTicks = generateTimelineRulerTicks(zoomedWindow);
  const zoomedMajors = zoomedTicks.filter((t) => t.major);
  assert.ok(zoomedMajors.some((t) => t.timeSec === 9 || t.timeSec === 9.5));
});

test('generateTimelineBeatMarkers marks 4-beat downbeats with phase offset', () => {
  const win = getWaveformWindow(20, 4, 4); // 1.5s .. 6.5s
  const beats = generateTimelineBeatMarkers(win, 120, 0); // 0.5s per beat
  assert.ok(beats.length >= 9);
  const downbeats = beats.filter((b) => b.isDownbeat);
  assert.deepEqual(
    downbeats.map((b) => b.timeSec),
    [2, 4, 6]
  );
  assert.equal(downbeats[0].beatNumber, 1);
  assert.equal(downbeats[0].barNumber, 2);
});

test('buildTimelineBeatGrid dynamically updates with BPM, phase offset, subdivisions, and long tracks', () => {
  const full20s = getWaveformWindow(20, 0, 1);

  // Changing BPM changes beat spacing and count dynamically
  const grid120 = buildTimelineBeatGrid(full20s, 120, 0);
  const grid150 = buildTimelineBeatGrid(full20s, 150, 0);
  assert.equal(grid120.strideBeats, 1);
  assert.equal(grid120.markers.length, 41); // 0.0, 0.5, ..., 20.0
  assert.equal(grid150.markers.length, 51); // 0.0, 0.4, ..., 20.0

  // Phase offset shifts every vertical beat line cleanly
  const shiftedPlus100 = buildTimelineBeatGrid(full20s, 120, 100);
  assert.equal(shiftedPlus100.markers[0].timeSec, 0.1);
  assert.equal(shiftedPlus100.markers[1].timeSec, 0.6);
  assert.ok(Math.abs(shiftedPlus100.markers[0].pct - 0.5) < 1e-6);

  // Subdivision modes: 'bar' emits downbeats only; 'half-beat' includes faint sub-beats
  const barOnly = buildTimelineBeatGrid(full20s, 120, 0, 160, 'bar');
  assert.equal(barOnly.strideBeats, 4);
  assert.ok(barOnly.markers.every((m) => m.isDownbeat));
  assert.deepEqual(
    barOnly.markers.slice(0, 4).map((m) => m.timeSec),
    [0, 2, 4, 6]
  );

  const halfBeat = buildTimelineBeatGrid(full20s, 120, 0, 160, 'half-beat');
  assert.equal(halfBeat.strideBeats, 0.5);
  assert.equal(halfBeat.markers.length, 81);
  assert.equal(halfBeat.markers[1].isSubBeat, true);
  assert.equal(halfBeat.markers[1].timeSec, 0.25);

  // Long 4-minute song (240s @ 128 BPM = 512 beats) adapts stride to bar level instead of returning []
  const longTrack = getWaveformWindow(240, 0, 1);
  const longGrid = buildTimelineBeatGrid(longTrack, 128, 0, 160, 'beat');
  assert.ok(longGrid.markers.length > 0 && longGrid.markers.length <= 160);
  assert.equal(longGrid.strideBeats, 4);
  assert.ok(longGrid.markers.every((m) => m.isDownbeat));
});

test('snapTimeToTimelineTargets snaps magnetically to nearest beat or trim boundary', () => {
  const snappedBeat = snapTimeToTimelineTargets({
    rawTime: 4.02,
    duration: 20,
    windowDuration: 20,
    bpm: 120,
    snapEnabled: true,
    trackWidthPx: 800,
    thresholdPx: 12,
  });
  assert.equal(snappedBeat.snapped, true);
  assert.equal(snappedBeat.timeSec, 4);
  assert.equal(snappedBeat.snappedKind, 'beat');

  const unsnapped = snapTimeToTimelineTargets({
    rawTime: 4.02,
    duration: 20,
    windowDuration: 20,
    bpm: 120,
    snapEnabled: false,
  });
  assert.equal(unsnapped.snapped, false);
  assert.equal(unsnapped.timeSec, 4.02);
});

test('splitLyricCueAtTime splits cue at playhead along word boundary', () => {
  const cues: LyricCue[] = [
    { id: 'c1', startTime: 2, endTime: 6, text: 'Static clears across the dial' },
  ];
  const result = splitLyricCueAtTime(cues, 4, 'c1-b');
  assert.equal(result.splitCueId, 'c1-b');
  assert.equal(result.cues.length, 2);
  assert.equal(result.cues[0].endTime, 4);
  assert.equal(result.cues[1].startTime, 4);
  assert.equal(result.cues[1].endTime, 6);
  assert.ok(result.cues[0].text.length > 0 && result.cues[1].text.length > 0);
});

test('moveLyricCue and resizeLyricCueEdge clamp cleanly within bounds and min duration', () => {
  const cues: LyricCue[] = [{ id: 'c1', startTime: 4, endTime: 7, text: 'Hello world' }];

  const moved = moveLyricCue(cues, 'c1', 18.5, 20);
  assert.equal(moved[0].startTime, 17);
  assert.equal(moved[0].endTime, 20);

  const resizedStart = resizeLyricCueEdge(cues, 'c1', 'start', 6.9, 20);
  assert.equal(resizedStart[0].startTime, 6.7);

  const resizedEnd = resizeLyricCueEdge(cues, 'c1', 'end', 4.1, 20);
  assert.equal(resizedEnd[0].endTime, 4.3);
});

test('addLyricCueAtTime inserts cue without overlapping immediately following cue', () => {
  const cues: LyricCue[] = [{ id: 'c2', startTime: 5, endTime: 8, text: 'Next' }];
  const added = addLyricCueAtTime(cues, 3.5, 20, 'c1');
  assert.equal(added.cues.length, 2);
  assert.equal(added.cues[0].id, 'c1');
  assert.equal(added.cues[0].startTime, 3.5);
  assert.equal(added.cues[0].endTime, 5);
});

test('stepFrameTime and stepBeatTime advance accurately and clamp to duration', () => {
  assert.equal(stepFrameTime(1.0, 1, 30, 20), 1.033);
  assert.equal(stepFrameTime(0.01, -1, 30, 20), 0);

  // 120 BPM = 0.5s per beat
  assert.equal(stepBeatTime(1.1, 1, 120, 0, 20), 1.5);
  assert.equal(stepBeatTime(1.0, 1, 120, 0, 20), 1.5);
  assert.equal(stepBeatTime(1.0, -1, 120, 0, 20), 0.5);
});

test('addTimelineMarker and sanitizeTimelineMarkers maintain sorted unique markers', () => {
  const first = addTimelineMarker([], 4.2, 20, 'Drop');
  const dup = addTimelineMarker(first, 4.23, 20, 'Dup');
  assert.equal(dup.length, 1);

  const second = addTimelineMarker(first, 1.5, 20, 'Intro');
  assert.deepEqual(
    second.map((m) => m.label),
    ['Intro', 'Drop']
  );

  const sanitized = sanitizeTimelineMarkers([
    { id: 'x', timeSec: 9.4, label: 'Bridge' },
    { bad: true },
  ]);
  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].timeSec, 9.4);

  const m1 = addTimelineMarker([], 2, 20);
  const m2 = addTimelineMarker(m1, 6, 20);
  const afterDelete = m2.slice(1); // Remove M1, keep M2
  const m3 = addTimelineMarker(afterDelete, 10, 20);
  assert.deepEqual(
    m3.map((m) => m.label),
    ['M2', 'M3']
  );
});
