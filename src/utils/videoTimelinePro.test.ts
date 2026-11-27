import test from 'node:test';
import assert from 'node:assert/strict';
import { createVideoClip } from './videoEditorPro200';
import {
  buildDeterministicWaveformBars,
  collectTimelineSnapTargets,
  computeOverlayRect,
  computeSequenceTotalDurationSec,
  computeTimelineRulerTicks,
  exportMarkersAsChaptersText,
  reorderClipById,
  resolveActiveOverlayAtTime,
  snapTimeToTargets,
  trimClipEdge,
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
