import test from 'node:test';
import assert from 'node:assert/strict';
import { createVideoClip } from './videoEditorPro200';
import {
  applyAudioCrossfadeToAllCuts,
  applyAudioCrossfadeToClip,
  applyInteractiveBoxDrag,
  buildDeterministicWaveformBars,
  buildFfmpegGaussianBlurFilterSteps,
  collectTimelineSnapTargets,
  computeClipFrameRectPct,
  computeCursorAnchoredZoom,
  computeGaussianBlurRadiusPx,
  computeOverlayRect,
  computeSequenceTotalDurationSec,
  computeTimelineRulerTicks,
  createFreezeFrameAtPlayhead,
  createGaussianBlurClip,
  createNextTimelineTrack,
  DEFAULT_TIMELINE_TRACKS,
  duplicateAudioClip,
  duplicateGaussianBlurClip,
  duplicateOverlayClip,
  duplicateTitleClip,
  exportMarkersAsChaptersText,
  getDefaultTrackRowHeightPx,
  isClipFrameCustomTransformed,
  magneticCloseTrackGaps,
  magneticExtractRange,
  magneticSnapPositionedStart,
  moveAudioClip,
  moveGaussianBlurClip,
  moveOverlayClip,
  moveTitleClip,
  removePositionedWithMagneticRipple,
  removeTimelineTrack,
  reorderClipById,
  resolveActiveGaussianBlursAtTime,
  resolveActiveOverlayAtTime,
  resolveActiveTitleClipAtTime,
  resolveActiveVisualLayersAtTime,
  resolveOverlayBoxPct,
  rippleTrimAudioClipToPlayhead,
  rippleTrimClipToPlayhead,
  rippleTrimOverlayClipToPlayhead,
  rippleTrimTitleClipToPlayhead,
  setGaussianBlurScope,
  snapTimeToTargets,
  splitAudioClipAtTime,
  splitGaussianBlurClipAtTime,
  splitOverlayClipAtTime,
  splitTitleClipAtTime,
  TIMELINE_MAX_ZOOM_PCT,
  TIMELINE_MIN_ZOOM_PCT,
  trimAudioClip,
  trimClipEdge,
  trimGaussianBlurClip,
  trimOverlayClip,
  trimTitleClip,
  updateAudioClipFade,
  updateAudioClipSourceRange,
  updateClipColorTag,
  type AudioTrackClip,
  type BrollOverlayClip,
  type TimelineMarker,
  type TitleTrackClip,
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
  // Default timeline starts with at least 3 video lanes (V3, V2, V1) and 3 audio lanes (A1, A2, A3)
  assert.deepEqual(
    tracks.filter((t) => t.kind === 'video').map((t) => t.id),
    ['v3', 'v2', 'v1']
  );
  assert.deepEqual(
    tracks.filter((t) => t.kind === 'audio').map((t) => t.id),
    ['a1', 'a2', 'a3']
  );

  const addedVideo = createNextTimelineTrack(tracks, 'video');
  assert.ok(addedVideo);
  assert.equal(addedVideo.created.id, 'v4');
  assert.equal(addedVideo.created.shortLabel, 'V4');
  tracks = addedVideo.tracks;

  const addedPic = createNextTimelineTrack(tracks, 'picture');
  assert.ok(addedPic);
  assert.equal(addedPic.created.id, 'p1');
  assert.equal(addedPic.created.shortLabel, 'P1');
  tracks = addedPic.tracks;

  const addedAudio = createNextTimelineTrack(tracks, 'audio');
  assert.ok(addedAudio);
  assert.equal(addedAudio.created.id, 'a4');
  assert.equal(addedAudio.created.shortLabel, 'A4');
  tracks = addedAudio.tracks;

  // Protected core tracks cannot be removed, custom tracks can
  assert.equal(removeTimelineTrack(tracks, 'v1').length, tracks.length);
  assert.equal(removeTimelineTrack(tracks, 'a4').length, tracks.length - 1);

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

test('audio layer split, edge trim, Q/W ripple trim, source range cut, and duplicate preserve exact sourceOffsetSec', () => {
  const initial: AudioTrackClip[] = [
    {
      id: 'ac-song',
      trackId: 'a2',
      name: 'Background Music.mp3',
      sourceKind: 'upload',
      startSec: 1.0,
      durationSec: 12.0,
      sourceOffsetSec: 0,
      sourceDurationSec: 30.0,
      fadeInSec: 0.5,
      fadeOutSec: 0.6,
      volumePct: 90,
      muted: false,
      colorTag: '#10b981',
    },
  ];

  // Razor split at timeline 4.5s (3.5s into the clip)
  const splitRes = splitAudioClipAtTime(initial, 4.5, 'ac-song-p2', 'ac-song');
  assert.equal(splitRes.createdClipId, 'ac-song-p2');
  assert.equal(splitRes.audioClips.length, 2);
  assert.equal(splitRes.audioClips[0].startSec, 1.0);
  assert.equal(splitRes.audioClips[0].durationSec, 3.5);
  assert.equal(splitRes.audioClips[0].sourceOffsetSec, 0);
  assert.equal(splitRes.audioClips[1].startSec, 4.5);
  assert.equal(splitRes.audioClips[1].durationSec, 8.5);
  assert.equal(splitRes.audioClips[1].sourceOffsetSec, 3.5);

  // Left-edge trim advances sourceOffsetSec cleanly
  const trimmedHead = trimAudioClip(splitRes.audioClips, 'ac-song-p2', 'in', 2.0);
  assert.equal(trimmedHead[1].startSec, 6.5);
  assert.equal(trimmedHead[1].durationSec, 6.5);
  assert.equal(trimmedHead[1].sourceOffsetSec, 5.5);

  // Easy-cut Q (left) and W (right) on audio clip
  const qCut = rippleTrimAudioClipToPlayhead(trimmedHead, 'ac-song-p2', 8.0, 'left');
  assert.equal(qCut.trimmedClipId, 'ac-song-p2');
  assert.equal(qCut.audioClips[1].startSec, 8.0);
  assert.equal(qCut.audioClips[1].durationSec, 5.0);
  assert.equal(qCut.audioClips[1].sourceOffsetSec, 7.0);

  const wCut = rippleTrimAudioClipToPlayhead(qCut.audioClips, 'ac-song-p2', 11.0, 'right');
  assert.equal(wCut.trimmedClipId, 'ac-song-p2');
  assert.equal(wCut.audioClips[1].durationSec, 3.0);

  // Explicit source range picker cuts exact [14.0s .. 18.5s] piece of the song
  const ranged = updateAudioClipSourceRange(initial, 'ac-song', 14.0, 18.5);
  assert.equal(ranged[0].sourceOffsetSec, 14.0);
  assert.equal(ranged[0].durationSec, 4.5);

  // Duplicate places copy flush right after original
  const duped = duplicateAudioClip(ranged, 'ac-song', 'ac-song-copy');
  assert.equal(duped.createdClipId, 'ac-song-copy');
  assert.equal(duped.audioClips.length, 2);
  assert.equal(duped.audioClips[1].startSec, 5.5);
  assert.equal(duped.audioClips[1].sourceOffsetSec, 14.0);
});

test('overlay layer split, Q/W ripple trim, and duplicate work on V2/V3/P1 tracks', () => {
  const overlays: BrollOverlayClip[] = [
    {
      id: 'ov-1',
      trackId: 'v2',
      mediaKind: 'video',
      name: 'B-Roll.mp4',
      sourceKind: 'upload',
      fileIndex: 0,
      startSec: 2.0,
      durationSec: 8.0,
      sourceOffsetSec: 1.0,
      sourceDurationSec: 20.0,
      layout: 'pip-br',
      opacityPct: 90,
      scalePct: 40,
      colorTag: '#a855f7',
    },
  ];

  const splitOv = splitOverlayClipAtTime(overlays, 5.0, 'ov-2', 'ov-1');
  assert.equal(splitOv.createdClipId, 'ov-2');
  assert.equal(splitOv.overlays.length, 2);
  assert.equal(splitOv.overlays[0].durationSec, 3.0);
  assert.equal(splitOv.overlays[1].startSec, 5.0);
  assert.equal(splitOv.overlays[1].durationSec, 5.0);
  assert.equal(splitOv.overlays[1].sourceOffsetSec, 4.0);

  const qOv = rippleTrimOverlayClipToPlayhead(splitOv.overlays, 'ov-2', 6.5, 'left');
  assert.equal(qOv.overlays[1].startSec, 6.5);
  assert.equal(qOv.overlays[1].durationSec, 3.5);
  assert.equal(qOv.overlays[1].sourceOffsetSec, 5.5);

  const dupOv = duplicateOverlayClip(qOv.overlays, 'ov-2', 'ov-3');
  assert.equal(dupOv.createdClipId, 'ov-3');
  assert.equal(dupOv.overlays[2].startSec, 10.0);
});

test('T1 title clips move, trim, split, Q/W cut, duplicate, resolve active title, and contribute snap targets', () => {
  const initial: TitleTrackClip[] = [
    {
      id: 't-1',
      trackId: 't1',
      headline: 'Opening Title',
      subtitle: 'Chapter 1',
      position: 'lower-left',
      accentColor: '#38bdf8',
      fontSize: 44,
      startSec: 1.0,
      durationSec: 6.0,
    },
  ];

  const moved = moveTitleClip(initial, 't-1', 2.0);
  assert.equal(moved[0].startSec, 2.0);

  const trimmedIn = trimTitleClip(moved, 't-1', 'in', 1.0);
  assert.equal(trimmedIn[0].startSec, 3.0);
  assert.equal(trimmedIn[0].durationSec, 5.0);

  const splitRes = splitTitleClipAtTime(trimmedIn, 5.5, 't-2', 't-1');
  assert.equal(splitRes.createdClipId, 't-2');
  assert.equal(splitRes.titleClips.length, 2);
  assert.equal(splitRes.titleClips[0].durationSec, 2.5);
  assert.equal(splitRes.titleClips[1].startSec, 5.5);
  assert.equal(splitRes.titleClips[1].durationSec, 2.5);
  assert.equal(splitRes.titleClips[1].headline, 'Opening Title (Part 2)');

  const qTitle = rippleTrimTitleClipToPlayhead(splitRes.titleClips, 't-2', 6.5, 'left');
  assert.equal(qTitle.trimmedClipId, 't-2');
  assert.equal(qTitle.titleClips[1].startSec, 6.5);
  assert.equal(qTitle.titleClips[1].durationSec, 1.5);

  const dupTitle = duplicateTitleClip(qTitle.titleClips, 't-2', 't-3');
  assert.equal(dupTitle.createdClipId, 't-3');
  assert.equal(dupTitle.titleClips[2].startSec, 8.0);

  assert.equal(resolveActiveTitleClipAtTime(dupTitle.titleClips, 4.0)?.id, 't-1');
  assert.equal(resolveActiveTitleClipAtTime(dupTitle.titleClips, 7.0)?.id, 't-2');
  assert.equal(resolveActiveTitleClipAtTime(dupTitle.titleClips, 0.5), null);

  const snapTargets = collectTimelineSnapTargets([], [], { inSec: null, outSec: null }, [], [], dupTitle.titleClips);
  assert.ok(snapTargets.includes(3));
  assert.ok(snapTargets.includes(5.5));
  assert.ok(snapTargets.includes(9.5));

  const audio: AudioTrackClip[] = [
    {
      id: 'ac-fade',
      trackId: 'a2',
      name: 'SFX.wav',
      sourceKind: 'upload',
      startSec: 0,
      durationSec: 4.0,
      volumePct: 100,
      muted: false,
      colorTag: '#10b981',
    },
  ];
  const faded = updateAudioClipFade(updateAudioClipFade(audio, 'ac-fade', 'in', 3.0), 'ac-fade', 'out', 0.8);
  assert.equal(faded[0].fadeInSec, 1.8);
  assert.equal(faded[0].fadeOutSec, 0.8);
});

test('Gaussian blur clips support Full Length vs Portion, multi-layer targeting (V1/V2/All), split/trim, and FFmpeg filters', () => {
  const b1 = createGaussianBlurClip('gb-1', {
    timeScope: 'portion',
    startSec: 1.5,
    durationSec: 4.0,
    blurriness: 40,
    dimensions: 'both',
    targetLayer: 'v1',
    totalDurationSec: 12,
  });

  // Portion only active between 1.5s and 5.5s on V1
  assert.equal(resolveActiveGaussianBlursAtTime([b1], 1.0, 12, 'v1').length, 0);
  assert.equal(resolveActiveGaussianBlursAtTime([b1], 3.0, 12, 'v1').length, 1);
  assert.equal(resolveActiveGaussianBlursAtTime([b1], 3.0, 12, 'v2').length, 0);
  assert.equal(resolveActiveGaussianBlursAtTime([b1], 6.0, 12, 'v1').length, 0);

  // Switch to Full Length -> active everywhere across timeline
  const fullBlurs = setGaussianBlurScope([b1], 'gb-1', 'full', 12, 3.0);
  assert.equal(fullBlurs[0].timeScope, 'full');
  assert.equal(fullBlurs[0].startSec, 0);
  assert.equal(fullBlurs[0].durationSec, 12);
  assert.equal(resolveActiveGaussianBlursAtTime(fullBlurs, 10.5, 12, 'v1').length, 1);

  // Split full-length blur into 2 editable portion segments
  const splitRes = splitGaussianBlurClipAtTime(fullBlurs, 5.0, 'gb-2', 'gb-1', 12);
  assert.equal(splitRes.createdBlurId, 'gb-2');
  assert.equal(splitRes.blurs.length, 2);
  assert.equal(splitRes.blurs[0].durationSec, 5.0);
  assert.equal(splitRes.blurs[1].startSec, 5.0);
  assert.equal(splitRes.blurs[1].durationSec, 7.0);

  // Move, trim, and duplicate
  const moved = moveGaussianBlurClip(splitRes.blurs, 'gb-1', 0.5);
  assert.equal(moved[0].startSec, 0.5);
  const trimmed = trimGaussianBlurClip(moved, 'gb-1', 'out', 3.5);
  assert.equal(trimmed[0].durationSec, 3.0);
  const duped = duplicateGaussianBlurClip(trimmed, 'gb-1', 'gb-3');
  assert.equal(duped.createdBlurId, 'gb-3');
  assert.equal(duped.blurs.length, 3);

  // Radius & FFmpeg filter builder (full frame portion + masked portion)
  assert.equal(computeGaussianBlurRadiusPx(50), 16);
  const ffFull = buildFfmpegGaussianBlurFilterSteps([trimmed[0]], 1920, 1080, 12, '[v0]');
  assert.equal(ffFull.filterSteps.length, 1);
  assert.ok(ffFull.filterSteps[0].includes('gblur=sigma='));
  assert.ok(ffFull.filterSteps[0].includes("enable='between(t,0.500,3.500)'"));

  const maskedBlur = createGaussianBlurClip('gb-mask', {
    timeScope: 'full',
    blurriness: 35,
    dimensions: 'horizontal',
    maskShape: 'rect',
    maskXPct: 20,
    maskYPct: 25,
    maskWidthPct: 40,
    maskHeightPct: 30,
    invertMask: false,
    totalDurationSec: 12,
  });
  const ffMask = buildFfmpegGaussianBlurFilterSteps([maskedBlur], 1920, 1080, 12, '[v0]');
  assert.equal(ffMask.filterSteps.length, 3);
  assert.ok(ffMask.filterSteps[1].includes('sigmaV=0.01'));
  assert.ok(ffMask.filterSteps[2].includes('overlay='));

  const ellipseV3Blur = createGaussianBlurClip('gb-v3', {
    startSec: 1,
    durationSec: 3,
    targetLayer: 'v3',
    maskShape: 'ellipse',
    blurriness: 30,
    totalDurationSec: 12,
  });
  assert.equal(resolveActiveGaussianBlursAtTime([ellipseV3Blur], 2, 12, 'v3').length, 1);
  assert.equal(resolveActiveGaussianBlursAtTime([ellipseV3Blur], 2, 12, 'v2').length, 0);
  const ffEllipse = buildFfmpegGaussianBlurFilterSteps([ellipseV3Blur], 1920, 1080, 12, '[v3]', 'gbv3');
  assert.ok(ffEllipse.filterSteps[1].includes('format=yuva420p,geq=lum='));
  assert.equal(ffEllipse.outLabel, '[gbv3_out_0]');
});

test('Free interactive video transform supports moving, 8-handle resizing, center snapping, and V1/V2 rect resolution', () => {
  const startBox = { xPct: 20, yPct: 20, wPct: 40, hPct: 40 };

  // Move near center -> snaps cleanly to xPct=30, yPct=30 (center at 50/50)
  const moved = applyInteractiveBoxDrag(startBox, 'move', 9.5, 10.2);
  assert.equal(moved.snappedCenterX, true);
  assert.equal(moved.snappedCenterY, true);
  assert.equal(moved.box.xPct, 30);
  assert.equal(moved.box.yPct, 30);

  // Resize from SE corner freely
  const resizedSE = applyInteractiveBoxDrag(startBox, 'se', 15, -10);
  assert.equal(resizedSE.box.wPct, 55);
  assert.equal(resizedSE.box.hPct, 30);
  assert.equal(resizedSE.box.xPct, 20);
  assert.equal(resizedSE.box.yPct, 20);

  // Resize from NW corner with aspect lock
  const resizedNW = applyInteractiveBoxDrag(startBox, 'nw', -10, -4, { lockAspect: true });
  assert.equal(resizedNW.box.wPct, 50);
  assert.equal(resizedNW.box.hPct, 50);
  assert.equal(resizedNW.box.xPct, 10);
  assert.equal(resizedNW.box.yPct, 10);

  // Free overlay rect resolution
  const freeRect = computeOverlayRect('free', 1000, 500, 34, {
    xPct: 10,
    yPct: 20,
    widthPct: 50,
    heightPct: 60,
  });
  assert.deepEqual(freeRect, { x: 100, y: 100, w: 500, h: 300 });

  const resolvedPct = resolveOverlayBoxPct({
    layout: 'free',
    scalePct: 34,
    xPct: 12,
    yPct: 18,
    widthPct: 48,
    heightPct: 44,
  });
  assert.deepEqual(resolvedPct, { xPct: 12, yPct: 18, wPct: 48, hPct: 44 });

  // V1 per-clip free frame transform defaults and detection
  const v1Clip = createVideoClip({ id: 'v1-a', name: 'Clip A', sourceKind: 'demo', fileIndex: 0, durationSec: 5 });
  assert.equal(isClipFrameCustomTransformed(v1Clip), false);
  assert.deepEqual(computeClipFrameRectPct(v1Clip), { xPct: 0, yPct: 0, wPct: 100, hPct: 100 });
  const shrunkV1 = { ...v1Clip, frameXPct: 15, frameYPct: 10, frameWidthPct: 60, frameHeightPct: 60 };
  assert.equal(isClipFrameCustomTransformed(shrunkV1), true);
  assert.deepEqual(computeClipFrameRectPct(shrunkV1), { xPct: 15, yPct: 10, wPct: 60, hPct: 60 });
});




