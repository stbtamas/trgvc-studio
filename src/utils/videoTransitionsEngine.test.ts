import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  buildFfmpegVideoFilterChain,
  buildLiveCanvasFilterString,
  buildTimelineLayout,
  createVideoClip,
  DEFAULT_VIDEO_COLOR_GRADE,
  DEFAULT_VIDEO_TRANSFORM,
  getClipActiveVfxIds,
  toggleClipVfxId,
} from './videoEditorPro200';
import {
  buildFfmpegXfadeFilterGraph,
  findStudioTransition,
  getTransitionShortLabel,
  parseTransitionDragPayload,
  resolveActiveTransitionAtTime,
  serializeTransitionDragPayload,
  STUDIO_VIDEO_TRANSITIONS,
} from './videoTransitionsEngine';

test('STUDIO_VIDEO_TRANSITIONS highlights feathered Wave and Dip to Black with rich variety', () => {
  assert.ok(STUDIO_VIDEO_TRANSITIONS.length >= 16);
  const wave = findStudioTransition('tr-wave');
  const dipBlack = findStudioTransition('tr-dip-black');
  assert.ok(wave);
  assert.equal(wave.name, 'Wave');
  assert.equal(wave.featured, true);
  assert.equal(wave.ffmpegXfade, 'custom');
  // Feathered optical blend expression (uses clip + sin, not harsh binary if)
  assert.ok(wave.ffmpegCustomExpr && wave.ffmpegCustomExpr.includes('sin('));
  assert.ok(wave.ffmpegCustomExpr && wave.ffmpegCustomExpr.includes('clip('));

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

test('supports Wave between Intro & Main Video AND Dip to Black at the end of the same video', () => {
  const intro = {
    ...createVideoClip({
      id: 'intro',
      name: 'Intro',
      sourceKind: 'demo',
      fileIndex: 0,
      durationSec: 5,
      colorIndex: 0,
    }),
    transitionInId: 'tr-dip-black',
    transitionDurationSec: 0.6,
  };
  const mainVideo = {
    ...createVideoClip({
      id: 'main',
      name: 'Main Video',
      sourceKind: 'demo',
      fileIndex: 1,
      durationSec: 8,
      colorIndex: 1,
    }),
    // Beginning of Main Video (between Intro -> Main Video): Wave
    transitionInId: 'tr-wave',
    transitionDurationSec: 1.0,
    // End of Main Video (Outro): Dip to Black
    transitionOutId: 'tr-dip-black',
    transitionOutDurationSec: 1.0,
  };

  const slots = buildTimelineLayout([intro, mainVideo]);

  // Opening Intro fade-in on Clip 1 at 0.3s
  const atIntro = resolveActiveTransitionAtTime(slots, 0.3);
  assert.ok(atIntro);
  assert.equal(atIntro.edge, 'intro');
  assert.equal(atIntro.outgoingSlot, null);
  assert.equal(atIntro.incomingSlot?.clip.id, 'intro');
  assert.equal(atIntro.transition.id, 'tr-dip-black');
  assert.ok(Math.abs(atIntro.progress - 0.5) < 0.02);

  // Middle of Intro (2.5s): no active transition
  assert.equal(resolveActiveTransitionAtTime(slots, 2.5), null);

  // Cut 1 midpoint (5.0s): Wave transition between Intro -> Main Video
  const atCut = resolveActiveTransitionAtTime(slots, 5.0);
  assert.ok(atCut);
  assert.equal(atCut.edge, 'cut');
  assert.equal(atCut.transition.id, 'tr-wave');
  assert.equal(atCut.outgoingSlot?.clip.id, 'intro');
  assert.equal(atCut.incomingSlot?.clip.id, 'main');
  assert.ok(Math.abs(atCut.progress - 0.5) < 0.01);

  // Middle of Main Video (9.0s): no active transition
  assert.equal(resolveActiveTransitionAtTime(slots, 9.0), null);

  // End of Main Video (12.5s inside 12.0..13.0s window): Dip to Black Outro!
  const atOutro = resolveActiveTransitionAtTime(slots, 12.5);
  assert.ok(atOutro);
  assert.equal(atOutro.edge, 'outro');
  assert.equal(atOutro.transition.id, 'tr-dip-black');
  assert.equal(atOutro.outgoingSlot?.clip.id, 'main');
  assert.equal(atOutro.incomingSlot, null);
  assert.ok(Math.abs(atOutro.progress - 0.5) < 0.02);
});

test('multi-VFX stacking lets users combine multiple visual effects on the same clip', () => {
  let clip = createVideoClip({
    id: 'c-fx',
    name: 'Scene A',
    sourceKind: 'demo',
    fileIndex: 0,
    durationSec: 6,
  });
  assert.deepEqual(getClipActiveVfxIds(clip), []);

  clip = toggleClipVfxId(clip, 'vfx-grain');
  clip = toggleClipVfxId(clip, 'vfx-letterbox');
  clip = toggleClipVfxId(clip, 'vfx-chromatic');
  assert.deepEqual(getClipActiveVfxIds(clip), ['vfx-grain', 'vfx-letterbox', 'vfx-chromatic']);
  assert.equal(clip.vfxId, 'vfx-grain');

  // Toggle one off without removing the others
  clip = toggleClipVfxId(clip, 'vfx-letterbox');
  assert.deepEqual(getClipActiveVfxIds(clip), ['vfx-grain', 'vfx-chromatic']);

  const cssFilter = buildLiveCanvasFilterString(DEFAULT_VIDEO_COLOR_GRADE, clip.vfxIds);
  assert.equal(typeof cssFilter, 'string');

  const ffmpegVf = buildFfmpegVideoFilterChain({
    grade: DEFAULT_VIDEO_COLOR_GRADE,
    transform: DEFAULT_VIDEO_TRANSFORM,
    vfxId: clip.vfxId,
    vfxIds: clip.vfxIds,
    width: 1280,
    height: 720,
    fps: 30,
  });
  assert.ok(ffmpegVf.includes('fps=30'));
});

test('buildFfmpegXfadeFilterGraph executes feathered Wave + Dip-to-Black Outro in real FFmpeg', () => {
  const graph = buildFfmpegXfadeFilterGraph(
    [
      { durationSec: 2.0, transitionInId: 'tr-cut', transitionDurationSec: 0 },
      {
        durationSec: 2.5,
        transitionInId: 'tr-wave',
        transitionDurationSec: 0.7,
        transitionOutId: 'tr-dip-black',
        transitionOutDurationSec: 0.7,
      },
    ],
    true,
    { width: 160, height: 90, fps: 15 }
  );

  assert.equal(graph.hasTransitions, true);
  assert.ok(graph.filterComplex.includes('xfade=transition=custom'));
  assert.ok(graph.filterComplex.includes('fade=t=out:'));
  assert.ok(graph.filterComplex.includes('color=black'));
  assert.ok(graph.filterComplex.includes('acrossfade=d=0.7'));
  assert.ok(graph.filterComplex.includes('afade=t=out:'));
  assert.equal(graph.videoOutLabel, '[vout]');
  assert.equal(graph.audioOutLabel, '[aout]');

  // Smoke-test the exact Wave (feathered) + Dip-to-Black Outro graph in real FFmpeg!
  const videoOnlyGraph = buildFfmpegXfadeFilterGraph(
    [
      { durationSec: 2.0, transitionInId: 'tr-cut', transitionDurationSec: 0 },
      {
        durationSec: 2.5,
        transitionInId: 'tr-wave',
        transitionDurationSec: 0.7,
        transitionOutId: 'tr-dip-black',
        transitionOutDurationSec: 0.7,
      },
    ],
    false,
    { width: 160, height: 90, fps: 15 }
  );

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
      'color=c=blue:s=160x90:r=15:d=2.5',
      '-filter_complex',
      videoOnlyGraph.filterComplex,
      '-map',
      '[vout]',
      '-f',
      'null',
      '-',
    ],
    { timeout: 15000 }
  );

  // Also smoke-test single-clip stylized Wave Outro + Wave Vertical + Ripple in real FFmpeg!
  const waveVariantsGraph = buildFfmpegXfadeFilterGraph(
    [
      { durationSec: 2.0, transitionInId: 'tr-dip-black', transitionDurationSec: 0.5 },
      { durationSec: 2.0, transitionInId: 'tr-wave-vertical', transitionDurationSec: 0.6 },
      {
        durationSec: 2.0,
        transitionInId: 'tr-wave-ripple',
        transitionDurationSec: 0.6,
        transitionOutId: 'tr-wave',
        transitionOutDurationSec: 0.6,
      },
    ],
    false,
    { width: 160, height: 90, fps: 15 }
  );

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
      'color=c=green:s=160x90:r=15:d=2',
      '-f',
      'lavfi',
      '-i',
      'color=c=blue:s=160x90:r=15:d=2',
      '-filter_complex',
      waveVariantsGraph.filterComplex,
      '-map',
      '[vout]',
      '-f',
      'null',
      '-',
    ],
    { timeout: 15000 }
  );
});
