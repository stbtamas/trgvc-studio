import test from 'node:test';
import assert from 'node:assert/strict';
import { createVideoClip } from './videoEditorPro200';
import {
  buildDeterministicWaveformBars,
  collectTimelineSnapTargets,
  computeOverlayRect,
  computeSequenceTotalDurationSec,
  computeTimelineRulerTicks,
  createNextTimelineTrack,
  DEFAULT_TIMELINE_TRACKS,
  exportMarkersAsChaptersText,
  moveAudioClip,
  moveOverlayClip,
  removeTimelineTrack,
  reorderClipById,
  resolveActiveOverlayAtTime,
  resolveActiveVisualLayersAtTime,
  snapTimeToTargets,
  trimClipEdge,
  trimOverlayClip,
  type AudioTrackClip,
  type BrollOverlayClip,
  type TimelineMarker,
} from './videoTimelinePro';

test('computeTimelineRulerTicks adapts tick density smoothly to zoom and duration', () => {
  const ticksZoom100 = computeTimelineRulerTicks(20, 100);
  const ticksZoom300 = computeTimelineRulerTicks(20, 300);
  assert.ok(ticksZoom100.length >= 4);
  assert.ok(ticksZoom300.length > ticksZoom100.length);
  assert.equal(ticksZoom100[0].timeSec, 0);
  assert.equal(ticksZoom100[0].label, '00:00');
});

test('magnetic snapping locks onto clip cuts, markers, and In/Out points', () => {
  const c1 = createVideoClip({ id: 'c1', name: 'Clip 1', sourceKind: 'demo', fileIndex: 0, durationSec: 6, colorIndex: 0 });
  const c2 = createVideoClip({ id: 'c2', name: 'Clip 2', sourceKind: 'demo', fileIndex: 0, durationSec: 4, colorIndex: 1 });
  const markers: TimelineMarker[] = [{ id: 'm1', timeSec: 8.5, label: 'Drop', color: '#f59e0b' }];
  const targets = collectTimelineSnapTargets([c1, c2], markers, { inSec: 2, outSec: 9 });
  assert.ok(targets.includes(6));
  assert.ok(targets.includes(8.5));
  assert.equal(snapTimeToTargets(6.12, targets, true, 0.25), 6);
  assert.equal(snapTimeToTargets(6.12, targets, false, 0.25), 6.12);
});

test('trimClipEdge safely trims in/out handles and preserves minimum 0.25s span', () => {
  const c1 = createVideoClip({ id: 'c1', name: 'Clip 1', sourceKind: 'demo', fileIndex: 0, durationSec: 10, colorIndex: 0 });
  const trimmedIn = trimClipEdge([c1], 'c1', 'in', 2);
  assert.equal(trimmedIn[0].trimStartSec, 2);
  const trimmedExtreme = trimClipEdge(trimmedIn, 'c1', 'in', 50);
  assert.ok(trimmedExtreme[0].trimEndSec - trimmedExtreme[0].trimStartSec >= 0.25);

  const trimmedOut = trimClipEdge([c1], 'c1', 'out', -3);
  assert.equal(trimmedOut[0].trimEndSec, 7);
});

test('reorderClipById reorders multiple clips accurately', () => {
  const clips = [
    createVideoClip({ id: 'a', name: 'A', sourceKind: 'demo', fileIndex: 0, durationSec: 4, colorIndex: 0 }),
    createVideoClip({ id: 'b', name: 'B', sourceKind: 'demo', fileIndex: 0, durationSec: 4, colorIndex: 1 }),
    createVideoClip({ id: 'c', name: 'C', sourceKind: 'demo', fileIndex: 0, durationSec: 4, colorIndex: 2 }),
  ];
  const reordered = reorderClipById(clips, 'c', 'a');
  assert.deepEqual(
    reordered.map((c) => c.id),
    ['c', 'a', 'b']
  );
});

test('V2 overlay resolution, PiP/Split geometry, waveform bars, and chapters export work cleanly', () => {
  const overlays: BrollOverlayClip[] = [
    {
      id: 'ov-1',
      name: 'B-Roll City',
      sourceKind: 'demo',
      fileIndex: 0,
      startSec: 2,
      durationSec: 5,
      layout: 'pip-br',
      opacityPct: 95,
      scalePct: 35,
      colorTag: '#a855f7',
    },
  ];
  assert.equal(resolveActiveOverlayAtTime(overlays, 1.5), null);
  const active = resolveActiveOverlayAtTime(overlays, 4.5);
  assert.ok(active);
  assert.equal(active.clip.id, 'ov-1');
  assert.equal(active.localTimeSec, 2.5);

  const rectPip = computeOverlayRect('pip-br', 800, 450, 35);
  assert.ok(rectPip.x > 400 && rectPip.y > 200);
  const rectSplit = computeOverlayRect('split-left', 800, 450, 35);
  assert.equal(rectSplit.w, 400);
  assert.equal(rectSplit.h, 450);

  const bars = buildDeterministicWaveformBars('clip-a', 48);
  assert.equal(bars.length, 48);
  assert.ok(bars.every((v) => v >= 0.14 && v <= 1));

  const chapters = exportMarkersAsChaptersText([
    { id: 'm1', timeSec: 12, label: 'Chorus', color: '#38bdf8' },
  ]);
  assert.ok(chapters.includes('00:00 Intro'));
  assert.ok(chapters.includes('00:12 Chorus'));

  const total = computeSequenceTotalDurationSec([], overlays);
  assert.equal(total, 7);
});

test('Premiere-style dynamic multi-track creation, removal, Z-order compositing, and audio clip edits work cleanly', () => {
  let tracks = [...DEFAULT_TIMELINE_TRACKS];
  const addedVideo = createNextTimelineTrack(tracks, 'video');
  assert.ok(addedVideo);
  assert.equal(addedVideo.created.id, 'v3');
  assert.equal(addedVideo.created.shortLabel, 'V3');
  tracks = addedVideo.tracks;

  const addedPic = createNextTimelineTrack(tracks, 'picture');
  assert.ok(addedPic);
  assert.equal(addedPic.created.id, 'p1');
  assert.equal(addedPic.created.shortLabel, 'P1');
  tracks = addedPic.tracks;

  const addedAudio = createNextTimelineTrack(tracks, 'audio');
  assert.ok(addedAudio);
  assert.equal(addedAudio.created.id, 'a3');
  assert.equal(addedAudio.created.shortLabel, 'A3');
  tracks = addedAudio.tracks;

  // Protected core tracks cannot be removed, custom tracks can
  assert.equal(removeTimelineTrack(tracks, 'v1').length, tracks.length);
  assert.equal(removeTimelineTrack(tracks, 'a3').length, tracks.length - 1);

  // Z-order visual layer resolution: V2 below V3 below P1
  const overlays: BrollOverlayClip[] = [
    {
      id: 'ov-v2',
      trackId: 'v2',
      mediaKind: 'video',
      name: 'Stage B-Roll',
      sourceKind: 'demo',
      fileIndex: 0,
      startSec: 1,
      durationSec: 5,
      layout: 'pip-br',
      opacityPct: 95,
      scalePct: 35,
      colorTag: '#a855f7',
    },
    {
      id: 'ov-p1',
      trackId: 'p1',
      mediaKind: 'picture',
      name: 'Album Logo PNG',
      sourceKind: 'demo',
      fileIndex: 0,
      startSec: 2,
      durationSec: 4,
      layout: 'pip-tr',
      opacityPct: 100,
      scalePct: 30,
      colorTag: '#8b5cf6',
    },
  ];
  const activeLayers = resolveActiveVisualLayersAtTime(tracks, overlays, 3.0);
  assert.deepEqual(
    activeLayers.map((l) => l.track.id),
    ['v2', 'p1']
  );

  // Moving and trimming overlays & audio clips
  const movedOv = moveOverlayClip(overlays, 'ov-p1', 4.5, 'v3');
  assert.equal(movedOv[1].startSec, 4.5);
  assert.equal(movedOv[1].trackId, 'v3');
  const trimmedOv = trimOverlayClip(movedOv, 'ov-p1', 'out', 2.0);
  assert.equal(trimmedOv[1].durationSec, 6);

  const audioClips: AudioTrackClip[] = [
    {
      id: 'ac-1',
      trackId: 'a2',
      name: 'Synth Bed.wav',
      sourceKind: 'demo',
      startSec: 1,
      durationSec: 8,
      volumePct: 90,
      muted: false,
      colorTag: '#10b981',
    },
  ];
  const movedAudio = moveAudioClip(audioClips, 'ac-1', 3.5);
  assert.equal(movedAudio[0].startSec, 3.5);
  assert.equal(computeSequenceTotalDurationSec([], [], movedAudio), 11.5);
});

