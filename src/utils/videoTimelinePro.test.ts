import test from 'node:test';
import assert from 'node:assert/strict';
import { createVideoClip } from './videoEditorPro200';
import {
  applyAudioCrossfadeToAllCuts,
  applyAudioCrossfadeToClip,
  buildDeterministicWaveformBars,
  collectTimelineSnapTargets,
  computeCursorAnchoredZoom,
  computeOverlayRect,
  computeSequenceTotalDurationSec,
  computeTimelineRulerTicks,
  createFreezeFrameAtPlayhead,
  createNextTimelineTrack,
  DEFAULT_TIMELINE_TRACKS,
  exportMarkersAsChaptersText,
  getDefaultTrackRowHeightPx,
  magneticCloseTrackGaps,
  magneticExtractRange,
  magneticSnapPositionedStart,
  moveAudioClip,
  moveOverlayClip,
  removePositionedWithMagneticRipple,
  removeTimelineTrack,
  reorderClipById,
  resolveActiveOverlayAtTime,
  resolveActiveVisualLayersAtTime,
  rippleTrimClipToPlayhead,
  snapTimeToTargets,
  TIMELINE_MAX_ZOOM_PCT,
  TIMELINE_MIN_ZOOM_PCT,
  trimClipEdge,
  trimOverlayClip,
  updateClipColorTag,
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

test('computeCursorAnchoredZoom preserves the exact timeline ratio under the cursor and respects 50%-800% bounds', () => {
  assert.equal(TIMELINE_MIN_ZOOM_PCT, 50);
  assert.equal(TIMELINE_MAX_ZOOM_PCT, 800);

  // Zoom in (negative deltaY) at cursorX=400 in an 800px lane at scrollLeft=200, zoom=200% (contentW=1600)
  const zoomedIn = computeCursorAnchoredZoom({
    currentZoomPct: 200,
    wheelDeltaY: -120,
    cursorXInLanePx: 400,
    scrollLeftPx: 200,
    laneViewportWidthPx: 800,
  });
  assert.equal(zoomedIn.changed, true);
  assert.ok(zoomedIn.nextZoomPct > 200 && zoomedIn.nextZoomPct <= 800);

  const oldRatio = (200 + 400) / (800 * 2);
  const newContentW = 800 * (zoomedIn.nextZoomPct / 100);
  const newRatio = (zoomedIn.nextScrollLeftPx + 400) / newContentW;
  assert.ok(Math.abs(newRatio - oldRatio) < 0.005, `Expected anchor ratio ${oldRatio}, got ${newRatio}`);

  // Clamp at max 800% and min 50%
  const atMax = computeCursorAnchoredZoom({
    currentZoomPct: 800,
    wheelDeltaY: -120,
    cursorXInLanePx: 300,
    scrollLeftPx: 100,
    laneViewportWidthPx: 800,
  });
  assert.equal(atMax.changed, false);
  assert.equal(atMax.nextZoomPct, 800);

  const atMin = computeCursorAnchoredZoom({
    currentZoomPct: 50,
    wheelDeltaY: 120,
    cursorXInLanePx: 300,
    scrollLeftPx: 0,
    laneViewportWidthPx: 800,
  });
  assert.equal(atMin.changed, false);
  assert.equal(atMin.nextZoomPct, 50);

  // High zoom ruler ticks (500% / 800%) produce sub-second ticks
  const ticks800 = computeTimelineRulerTicks(10, 800);
  const ticks100 = computeTimelineRulerTicks(10, 100);
  assert.ok(ticks800.length > ticks100.length);

  // Track density scales row heights progressively (compact < normal < tall)
  const v1 = DEFAULT_TIMELINE_TRACKS.find((t) => t.id === 'v1')!;
  const a1 = DEFAULT_TIMELINE_TRACKS.find((t) => t.id === 'a1')!;
  assert.ok(
    getDefaultTrackRowHeightPx(v1, 'compact') < getDefaultTrackRowHeightPx(v1, 'normal') &&
      getDefaultTrackRowHeightPx(v1, 'normal') < getDefaultTrackRowHeightPx(v1, 'tall')
  );
  assert.ok(
    getDefaultTrackRowHeightPx(a1, 'compact') < getDefaultTrackRowHeightPx(a1, 'normal') &&
      getDefaultTrackRowHeightPx(a1, 'normal') < getDefaultTrackRowHeightPx(a1, 'tall')
  );
});

test('Easy Cut Q/W magnetic ripple trims clip and automatically attaches flush to adjacent clips', () => {
  const c1 = createVideoClip({ id: 'c1', name: 'Clip 1', sourceKind: 'demo', fileIndex: 0, durationSec: 6, colorIndex: 0 });
  const c2 = createVideoClip({ id: 'c2', name: 'Clip 2', sourceKind: 'demo', fileIndex: 1, durationSec: 8, colorIndex: 1 });
  const c3 = createVideoClip({ id: 'c3', name: 'Clip 3', sourceKind: 'demo', fileIndex: 2, durationSec: 4, colorIndex: 2 });

  // Q (Cut Left) at playhead=8.5s (2.5s into Clip 2): trims 2.5s off Clip 2 head and attaches flush to Clip 1 end (6.0s)
  const cutLeft = rippleTrimClipToPlayhead([c1, c2, c3], 8.5, 'left');
  assert.equal(cutLeft.trimmedClipId, 'c2');
  assert.equal(cutLeft.removedSec, 2.5);
  assert.equal(cutLeft.newPlayheadSec, 6);
  assert.equal(cutLeft.clips[1].trimStartSec, 2.5);
  assert.equal(computeSequenceTotalDurationSec(cutLeft.clips, []), 15.5);

  // W (Cut Right) at playhead=9.0s (3.0s into the trimmed Clip 2): trims tail and pulls Clip 3 left flush
  const cutRight = rippleTrimClipToPlayhead(cutLeft.clips, 9.0, 'right');
  assert.equal(cutRight.trimmedClipId, 'c2');
  assert.equal(cutRight.removedSec, 2.5);
  assert.equal(cutRight.newPlayheadSec, 9);
  assert.equal(cutRight.clips[1].trimEndSec, 5.5);
  assert.equal(computeSequenceTotalDurationSec(cutRight.clips, []), 13);
});

test('magneticExtractRange, magneticCloseTrackGaps, removePositionedWithMagneticRipple, and magneticSnapPositionedStart eliminate gaps cleanly', () => {
  const c1 = createVideoClip({ id: 'c1', name: 'A', sourceKind: 'demo', fileIndex: 0, durationSec: 10 });
  let seq = 1;
  const extracted = magneticExtractRange([c1], 3, 7, () => `split-${seq++}`);
  assert.equal(extracted.extractedSec, 4);
  assert.equal(extracted.clips.length, 2);
  assert.equal(extracted.clips[0].trimEndSec, 3);
  assert.equal(extracted.clips[1].trimStartSec, 7);
  assert.equal(computeSequenceTotalDurationSec(extracted.clips, []), 6);

  // Close gaps on positioned overlays
  const overlays: BrollOverlayClip[] = [
    { id: 'o1', trackId: 'v2', name: 'O1', sourceKind: 'demo', fileIndex: 0, startSec: 1, durationSec: 3, layout: 'pip-br', opacityPct: 100, scalePct: 35, colorTag: '#a855f7' },
    { id: 'o2', trackId: 'v2', name: 'O2', sourceKind: 'demo', fileIndex: 0, startSec: 7, durationSec: 2, layout: 'pip-br', opacityPct: 100, scalePct: 35, colorTag: '#a855f7' },
    { id: 'o3', trackId: 'v2', name: 'O3', sourceKind: 'demo', fileIndex: 0, startSec: 12, durationSec: 2, layout: 'pip-br', opacityPct: 100, scalePct: 35, colorTag: '#a855f7' },
  ];
  const packed = magneticCloseTrackGaps(overlays, 'v2', false);
  assert.deepEqual(
    packed.map((o) => o.startSec),
    [1, 4, 6]
  );

  // Magnetic ripple delete shifts subsequent items left by deleted clip duration
  const rippled = removePositionedWithMagneticRipple(packed, 'o1', true);
  assert.equal(rippled.length, 2);
  assert.deepEqual(
    rippled.map((o) => o.startSec),
    [1, 3]
  );

  // Magnetic snap attaches moving overlay flush to preceding clip end
  const snapped = magneticSnapPositionedStart(packed, 'o2', 4.12, 2, 'v2', [0, 6], true, 0.25);
  assert.equal(snapped.snappedSec, 4);
  assert.equal(snapped.snapGuideSec, 4);
});

test('createFreezeFrameAtPlayhead, applyAudioCrossfade helpers, and updateClipColorTag mutate timeline state cleanly', () => {
  const c1 = createVideoClip({ id: 'c1', name: 'Intro', sourceKind: 'demo', fileIndex: 0, durationSec: 6 });
  const c2 = createVideoClip({ id: 'c2', name: 'Main', sourceKind: 'demo', fileIndex: 1, durationSec: 6 });

  const held = createFreezeFrameAtPlayhead([c1, c2], 3.0, 'hold-1', 'tail-1', 2.0);
  assert.equal(held.createdClipId, 'hold-1');
  assert.equal(held.clips.length, 4);
  assert.equal(held.clips[1].id, 'hold-1');
  assert.equal(held.clips[1].speed, 0.25);
  assert.equal(held.clips[1].muted, true);

  // Audio Crossfade helpers never touch clip 0, update clip 1+ cleanly
  const single = applyAudioCrossfadeToClip([c1, c2], 'c2', 'exponential', 0.9);
  assert.equal(single[0].audioCrossfadeId, undefined);
  assert.equal(single[1].audioCrossfadeId, 'exponential');
  assert.equal(single[1].audioCrossfadeDurationSec, 0.9);

  const allCuts = applyAudioCrossfadeToAllCuts(held.clips, 'constant-power', 0.55);
  assert.equal(allCuts[0].audioCrossfadeId, undefined);
  assert.ok(allCuts.slice(1).every((c) => c.audioCrossfadeId === 'constant-power' && c.audioCrossfadeDurationSec === 0.55));

  const recolored = updateClipColorTag([c1, c2], 'c1', '#ec4899');
  assert.equal(recolored[0].colorTag, '#ec4899');
  assert.equal(recolored[1].colorTag, c2.colorTag);
});


