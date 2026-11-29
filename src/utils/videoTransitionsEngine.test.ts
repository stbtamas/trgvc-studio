import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { buildTimelineLayout, createVideoClip } from './videoEditorPro200';
import {
  buildFfmpegXfadeFilterGraph,
  findStudioTransition,
  getTransitionShortLabel,
  parseTransitionDragPayload,
  resolveActiveTransitionAtTime,
  serializeTransitionDragPayload,
  STUDIO_VIDEO_TRANSITIONS,
} from './videoTransitionsEngine';

test('STUDIO_VIDEO_TRANSITIONS highlights Wave and Dip to Black with rich variety', () => {
  assert.ok(STUDIO_VIDEO_TRANSITIONS.length >= 16);
  const wave = findStudioTransition('tr-wave');
  const dipBlack = findStudioTransition('tr-dip-black');
  assert.ok(wave);
  assert.equal(wave.name, 'Wave');
  assert.equal(wave.featured, true);
  assert.equal(wave.ffmpegXfade, 'custom');
  assert.ok(wave.ffmpegCustomExpr && wave.ffmpegCustomExpr.includes('sin('));

  assert.ok(dipBlack);
  assert.equal(dipBlack.name, 'Dip to Black');
  assert.equal(dipBlack.featured, true);
  assert.equal(dipBlack.ffmpegXfade, 'fadeblack');

  // Legacy alias support
  assert.equal(findStudioTransition('tr-cross-dissolve')?.id, 'tr-dissolve');
  assert.equal(findStudioTransition('tr-cut'), null);
  assert.equal(getTransitionShortLabel('tr-wave'), 'Wave');
  assert.equal(getTransitionShortLabel('tr-dip-black'), 'Dip Black');
  assert.equal(getTransitionShortLabel('tr-cut'), 'Cut');
});

test('transition drag-and-drop payload serialization round-trips safely', () => {
  const payload = serializeTransitionDragPayload('tr-wave');
  assert.equal(parseTransitionDragPayload(payload), 'tr-wave');
  assert.equal(parseTransitionDragPayload('tr-dip-black'), 'tr-dip-black');
  assert.equal(parseTransitionDragPayload('tr-cut'), 'tr-cut');
  assert.equal(parseTransitionDragPayload('invalid-id'), null);
});

test('resolveActiveTransitionAtTime centers Wave and Dip to Black across adjacent clips', () => {
  const c1 = createVideoClip({
    id: 'c1',
    name: 'Clip 1',
    sourceKind: 'demo',
    fileIndex: 0,
    durationSec: 6,
    colorIndex: 0,
  });
  const c2 = {
    ...createVideoClip({
      id: 'c2',
      name: 'Clip 2',
      sourceKind: 'demo',
      fileIndex: 0,
      durationSec: 6,
      colorIndex: 1,
    }),
    transitionInId: 'tr-wave',
    transitionDurationSec: 1.0,
  };
  const c3 = {
    ...createVideoClip({
      id: 'c3',
      name: 'Clip 3',
      sourceKind: 'demo',
      fileIndex: 0,
      durationSec: 6,
      colorIndex: 2,
    }),
    transitionInId: 'tr-dip-black',
    transitionDurationSec: 0.8,
  };

  const slots = buildTimelineLayout([c1, c2, c3]);

  // Well before cut 1 (at 2.0s): no active transition
  assert.equal(resolveActiveTransitionAtTime(slots, 2.0), null);

  // Right at cut 1 midpoint (6.0s): Wave transition at progress 0.5
  const atWaveMid = resolveActiveTransitionAtTime(slots, 6.0);
  assert.ok(atWaveMid);
  assert.equal(atWaveMid.transition.id, 'tr-wave');
  assert.equal(atWaveMid.outgoingSlot.clip.id, 'c1');
  assert.equal(atWaveMid.incomingSlot.clip.id, 'c2');
  assert.ok(Math.abs(atWaveMid.progress - 0.5) < 0.01);

  // Right at cut 2 midpoint (12.0s): Dip to Black transition at progress 0.5
  const atDipMid = resolveActiveTransitionAtTime(slots, 12.0);
  assert.ok(atDipMid);
  assert.equal(atDipMid.transition.id, 'tr-dip-black');
  assert.equal(atDipMid.outgoingSlot.clip.id, 'c2');
  assert.equal(atDipMid.incomingSlot.clip.id, 'c3');
  assert.ok(Math.abs(atDipMid.progress - 0.5) < 0.01);
});

test('buildFfmpegXfadeFilterGraph builds valid Wave & Dip-to-Black xfade graph and executes in FFmpeg', () => {
  const graph = buildFfmpegXfadeFilterGraph(
    [
      { durationSec: 2.0, transitionInId: 'tr-cut', transitionDurationSec: 0 },
      { durationSec: 2.0, transitionInId: 'tr-wave', transitionDurationSec: 0.6 },
      { durationSec: 2.0, transitionInId: 'tr-dip-black', transitionDurationSec: 0.6 },
    ],
    true
  );

  assert.equal(graph.hasTransitions, true);
  assert.ok(graph.filterComplex.includes('xfade=transition=custom'));
  assert.ok(graph.filterComplex.includes('xfade=transition=fadeblack'));
  assert.ok(graph.filterComplex.includes('acrossfade=d=0.6'));
  assert.equal(graph.videoOutLabel, '[vout]');
  assert.equal(graph.audioOutLabel, '[aout]');

  // Smoke-test the exact filter_complex against the real installed FFmpeg binary using null output!
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=c=red:s=160x90:r=15:d=2',
      '-f',
      'lavfi',
      '-i',
      'color=c=blue:s=160x90:r=15:d=2',
      '-f',
      'lavfi',
      '-i',
      'color=c=green:s=160x90:r=15:d=2',
      '-filter_complex',
      buildFfmpegXfadeFilterGraph(
        [
          { durationSec: 2.0, transitionInId: 'tr-cut', transitionDurationSec: 0 },
          { durationSec: 2.0, transitionInId: 'tr-wave', transitionDurationSec: 0.6 },
          { durationSec: 2.0, transitionInId: 'tr-dip-black', transitionDurationSec: 0.6 },
        ],
        false
      ).filterComplex,
      '-map',
      '[vout]',
      '-f',
      'null',
      '-',
    ],
    { timeout: 15000 }
  );
});
