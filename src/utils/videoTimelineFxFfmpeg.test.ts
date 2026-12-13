import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  buildColorWheelsFfmpegFilter,
  buildFfmpegTimelineFxCompositeGraph,
  buildV1FreeTransformFilterSteps,
  hasActiveTimelineFxOrOverlays,
  sanitizeExportableBrollClips,
  sanitizeExportableColorWheels,
  sanitizeExportableVisualTracks,
} from './videoTimelineFxFfmpeg';
import {
  createGaussianBlurClip,
  DEFAULT_TIMELINE_TRACKS,
  type BrollOverlayClip,
} from './videoTimelinePro';
import { createVideoClip } from './videoEditorPro200';
import { DEFAULT_COLOR_WHEELS } from './videoNleProSuite';

test('buildColorWheelsFfmpegFilter skips default wheels and emits valid colorbalance + eq for modified wheels', () => {
  assert.equal(buildColorWheelsFfmpegFilter(DEFAULT_COLOR_WHEELS), null);
  assert.equal(buildColorWheelsFfmpegFilter(undefined), null);

  const filter = buildColorWheelsFfmpegFilter({
    shadows: { x: -0.4, y: 0.1, luma: -10 },
    midtones: { x: 0.3, y: 0, luma: 5 },
    highlights: { x: 0.5, y: -0.2, luma: 12 },
    vibrance: 20,
    fadedFilm: 15,
  });
  assert.ok(filter);
  assert.ok(filter.includes('colorbalance='));
  assert.ok(filter.includes('eq=brightness='));
});

test('buildV1FreeTransformFilterSteps handles default full-frame, shrunk PiP, and off-canvas negative coordinates', () => {
  const normal = createVideoClip({
    id: 'v1-normal',
    name: 'Main.mp4',
    sourceKind: 'upload',
    fileIndex: 0,
    durationSec: 10,
  });
  const noOp = buildV1FreeTransformFilterSteps(normal, 1920, 1080, '[v1]');
  assert.equal(noOp.filterSteps.length, 0);
  assert.equal(noOp.outLabel, '[v1]');

  const moved = {
    ...normal,
    frameXPct: -10,
    frameYPct: 12,
    frameWidthPct: 60,
    frameHeightPct: 60,
  };
  const transformed = buildV1FreeTransformFilterSteps(moved, 1280, 720, '[v1_in]', 'clip0');
  assert.equal(transformed.filterSteps.length, 4);
  assert.equal(transformed.outLabel, '[clip0_out]');
  assert.ok(transformed.filterSteps[1].includes('drawbox=x=0:y=0:w=iw:h=ih:color=black@1:t=fill'));
  assert.ok(transformed.filterSteps[3].includes('overlay=-128:86:eof_action=pass'));
});

test('hasActiveTimelineFxOrOverlays detects Gaussian blurs, visible V2/V3 overlays, V1 free transform, and color wheels', () => {
  const baseClip = createVideoClip({
    id: 'c1',
    name: 'Clip.mp4',
    sourceKind: 'upload',
    fileIndex: 0,
    durationSec: 10,
  });
  const defaultTracks = sanitizeExportableVisualTracks(DEFAULT_TIMELINE_TRACKS);

  assert.equal(
    hasActiveTimelineFxOrOverlays({
      clips: [baseClip],
      brollClips: [],
      gaussianBlurs: [],
      tracks: defaultTracks,
      colorWheels: DEFAULT_COLOR_WHEELS,
    }),
    false
  );

  // Enabled V2-targeted Gaussian blur must still trigger FX compositor (never skipped!)
  const v2Blur = createGaussianBlurClip('gb-v2', {
    startSec: 1,
    durationSec: 4,
    targetLayer: 'v2',
    blurriness: 30,
  });
  assert.equal(
    hasActiveTimelineFxOrOverlays({
      clips: [baseClip],
      brollClips: [],
      gaussianBlurs: [v2Blur],
      tracks: defaultTracks,
    }),
    true
  );

  // Hidden V3 overlay does NOT trigger; visible V3 overlay DOES trigger
  const v3Overlay: BrollOverlayClip = {
    id: 'ov-v3',
    trackId: 'v3',
    mediaKind: 'video',
    name: 'Camera C.mp4',
    sourceKind: 'upload',
    fileIndex: 1,
    startSec: 1,
    durationSec: 4,
    layout: 'pip-tr',
    opacityPct: 90,
    scalePct: 35,
    colorTag: '#a855f7',
  };
  assert.equal(
    hasActiveTimelineFxOrOverlays({
      clips: [baseClip],
      brollClips: [v3Overlay],
      gaussianBlurs: [],
      tracks: defaultTracks.map((t) => (t.id === 'v3' ? { ...t, visible: false } : t)),
    }),
    false
  );
  assert.equal(
    hasActiveTimelineFxOrOverlays({
      clips: [baseClip],
      brollClips: [v3Overlay],
      gaussianBlurs: [],
      tracks: defaultTracks,
    }),
    true
  );

  // Custom V1 free transform triggers FX compositor
  assert.equal(
    hasActiveTimelineFxOrOverlays({
      clips: [{ ...baseClip, frameXPct: 15, frameYPct: 15, frameWidthPct: 70, frameHeightPct: 70 }],
      brollClips: [],
      gaussianBlurs: [],
      tracks: defaultTracks,
    }),
    true
  );
});

test('buildFfmpegTimelineFxCompositeGraph composites V1 -> V1 Gauss -> V2 (+V2 Gauss) -> V3 (+V3 Gauss) -> All Gauss in strict Z-order', () => {
  const tracks = sanitizeExportableVisualTracks(DEFAULT_TIMELINE_TRACKS);
  const v2Clip: BrollOverlayClip = {
    id: 'ov-v2',
    trackId: 'v2',
    mediaKind: 'video',
    name: 'B-Roll V2.mp4',
    sourceKind: 'upload',
    fileIndex: 1,
    startSec: 0.2,
    durationSec: 1.4,
    sourceOffsetSec: 0,
    layout: 'pip-br',
    opacityPct: 85,
    scalePct: 35,
    colorTag: '#a855f7',
  };
  const v3Clip: BrollOverlayClip = {
    id: 'ov-v3',
    trackId: 'v3',
    mediaKind: 'video',
    name: 'Overlay V3.mp4',
    sourceKind: 'upload',
    fileIndex: 2,
    startSec: 0.4,
    durationSec: 1.0,
    sourceOffsetSec: 0,
    layout: 'free',
    xPct: 6,
    yPct: 8,
    widthPct: 34,
    heightPct: 34,
    opacityPct: 100,
    scalePct: 34,
    colorTag: '#ec4899',
  };

  const blurs = [
    createGaussianBlurClip('gb-v1', {
      startSec: 0.1,
      durationSec: 1.2,
      targetLayer: 'v1',
      timeScope: 'portion',
      maskShape: 'ellipse',
      blurriness: 32,
      totalDurationSec: 2,
    }),
    createGaussianBlurClip('gb-v2', {
      startSec: 0,
      durationSec: 2,
      targetLayer: 'v2',
      timeScope: 'full',
      dimensions: 'horizontal',
      blurriness: 22,
      totalDurationSec: 2,
    }),
    createGaussianBlurClip('gb-v3', {
      startSec: 0.4,
      durationSec: 0.8,
      targetLayer: 'v3',
      timeScope: 'portion',
      maskShape: 'rect',
      invertMask: true,
      blurriness: 28,
      totalDurationSec: 2,
    }),
    createGaussianBlurClip('gb-all', {
      startSec: 1.2,
      durationSec: 0.6,
      targetLayer: 'all',
      timeScope: 'portion',
      maskShape: 'full-frame',
      blurriness: 40,
      totalDurationSec: 2,
    }),
  ];

  // Pass V3 before V2 intentionally to verify strict bottom-to-top Z-order sorting (V2 first, then V3)
  const result = buildFfmpegTimelineFxCompositeGraph({
    baseVideoLabel: '[0:v]',
    width: 640,
    height: 360,
    fps: 25,
    totalDurationSec: 2,
    tracks,
    overlays: [
      { clip: v3Clip, inputIndex: 2 },
      { clip: v2Clip, inputIndex: 1 },
    ],
    gaussianBlurs: blurs,
    colorWheels: {
      shadows: { x: 0.1, y: 0, luma: 0 },
      midtones: { x: 0, y: 0, luma: 4 },
      highlights: { x: 0, y: 0, luma: 0 },
      vibrance: 10,
      fadedFilm: 0,
    },
  });

  assert.equal(result.appliedColorWheels, true);
  assert.equal(result.appliedV1BlurCount, 1);
  assert.equal(result.appliedOverlayCount, 2);
  assert.equal(result.appliedOverlayBlurCount, 2);
  assert.equal(result.appliedAllBlurCount, 1);
  assert.equal(result.outLabel, '[fx_yuv420p]');

  const fc = result.filterSteps.join(';');
  // Verify ordering: wheels -> gbv1 -> [1:v] (V2) -> [2:v] (V3) -> gball -> yuv420p
  assert.ok(fc.indexOf('[fx_wheels]') < fc.indexOf('[gbv1_out_0]'));
  assert.ok(fc.indexOf('[gbv1_out_0]') < fc.indexOf('[1:v]'));
  assert.ok(fc.indexOf('[1:v]') < fc.indexOf('[2:v]'));
  assert.ok(fc.indexOf('[2:v]') < fc.indexOf('[gball_out_0]'));
  assert.ok(fc.includes('geq=lum='));

  // End-to-end real FFmpeg syntax & execution verification (skips gracefully if ffmpeg unavailable)
  let hasFfmpeg = false;
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    hasFfmpeg = true;
  } catch {
    hasFfmpeg = false;
  }
  if (hasFfmpeg) {
    execFileSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc=duration=2:size=640x360:rate=25',
        '-f',
        'lavfi',
        '-i',
        'smptebars=duration=2:size=640x360:rate=25',
        '-f',
        'lavfi',
        '-i',
        'rgbtestsrc=duration=2:size=640x360:rate=25',
        '-filter_complex',
        fc,
        '-map',
        result.outLabel,
        '-f',
        'null',
        '-',
      ],
      { stdio: 'pipe' }
    );
  }
});

test('sanitizeExportableBrollClips and sanitizeExportableColorWheels normalize valid payloads safely', () => {
  const brolls = sanitizeExportableBrollClips([
    {
      id: 'ov-1',
      trackId: 'V3',
      name: 'Cam 3',
      sourceKind: 'upload',
      fileIndex: 2,
      startSec: 1.5,
      durationSec: 5,
      layout: 'free',
      xPct: 10,
      yPct: 15,
      widthPct: 45,
      heightPct: 45,
      opacityPct: 90,
      scalePct: 45,
    },
  ]);
  assert.equal(brolls.length, 1);
  assert.equal(brolls[0].trackId, 'v3');
  assert.equal(brolls[0].layout, 'free');

  assert.equal(sanitizeExportableColorWheels(DEFAULT_COLOR_WHEELS), undefined);
  const wheels = sanitizeExportableColorWheels({
    shadows: { x: 2.5, y: 0, luma: 100 },
    midtones: { x: 0, y: 0, luma: 0 },
    highlights: { x: 0, y: 0, luma: 0 },
    vibrance: 15,
    fadedFilm: 0,
  });
  assert.ok(wheels);
  assert.equal(wheels.shadows.x, 1);
  assert.equal(wheels.shadows.luma, 50);
});

test('buildFfmpegTimelineFxCompositeGraph exports Picture overlays, Tone Curves, Horizon Tilt, Chroma Key, Cinema Matte, T1 Titles, Captions, and Watermark (real FFmpeg verified)', () => {
  const tracks = sanitizeExportableVisualTracks(DEFAULT_TIMELINE_TRACKS);
  const picOverlay = {
    id: 'pic-1',
    trackId: 'p1',
    mediaKind: 'picture' as const,
    name: 'Logo.png',
    sourceKind: 'upload' as const,
    fileIndex: 0,
    imageFileIndex: 0,
    startSec: 0.2,
    durationSec: 1.5,
    layout: 'pip-tr' as const,
    opacityPct: 90,
    scalePct: 25,
    colorTag: '#8b5cf6',
  };

  const result = buildFfmpegTimelineFxCompositeGraph({
    baseVideoLabel: '[0:v]',
    width: 640,
    height: 360,
    fps: 25,
    totalDurationSec: 2,
    tracks,
    overlays: [{ clip: picOverlay, inputIndex: 1 }],
    gaussianBlurs: [],
    toneCurves: {
      rgb: { blacks: -10, mids: 6, whites: 12 },
      red: { blacks: 0, mids: 4, whites: 0 },
      green: { blacks: 0, mids: 0, whites: 0 },
      blue: { blacks: 5, mids: -2, whites: -4 },
      skinWarmth: 8,
      shadowTint: -6,
      clarity: 12,
    },
    stabilizeLens: {
      stabilizeStrengthPct: 0,
      stabilizeMode: 'smooth-motion',
      horizonTiltDeg: 2.5,
      lensProfile: 'none',
      lensVignetteFix: 0,
      chromaticCleanPct: 0,
    },
    chromaKey: {
      enabled: true,
      keyColorHex: '#00b140',
      tolerance: 35,
      softness: 10,
      spillSuppression: 40,
      bgMode: 'solid',
      bgColorHex: '#101828',
    },
    frameMask: {
      shape: 'cinema-239',
      cornerRadiusPct: 0,
      featherPx: 0,
      blendMode: 'source-over',
      opacityPct: 100,
    },
    cinemaFrameOverlay: {
      matteRatio: '2.39:1',
      guide: 'none',
      watermarkEnabled: true,
      watermarkText: 'TRGVC: STUDIO 100%',
      watermarkCorner: 'top-right',
      watermarkOpacityPct: 70,
    },
    titleClips: [
      {
        id: 't-1',
        trackId: 't1',
        headline: "DON'T STOP: LIVE",
        subtitle: 'TRACK 01',
        position: 'lower-center',
        accentColor: '#31a8ff',
        fontSize: 44,
        startSec: 0.1,
        durationSec: 1.5,
      },
    ],
    captions: [{ id: 'c-1', startSec: 0.3, endSec: 1.8, text: 'Hello world: 100% synced!' }],
    captionsBurnIn: true,
    fontFilePath: '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  });

  assert.equal(result.appliedPictureOverlayCount, 1);
  assert.equal(result.appliedToneCurves, true);
  assert.equal(result.appliedHorizonTilt, true);
  assert.equal(result.appliedChromaKey, true);
  assert.equal(result.appliedFrameMask, true);
  assert.equal(result.appliedCinemaMatte, true);
  assert.equal(result.appliedTitleCount, 1);
  assert.equal(result.appliedCaptionCount, 1);
  assert.equal(result.appliedWatermark, true);

  const fc = result.filterSteps.join(';');
  assert.ok(fc.includes('rotate='));
  assert.ok(fc.includes('curves='));
  assert.ok(fc.includes('colorkey='));
  assert.ok(fc.includes('drawtext='));
  assert.ok(fc.includes('drawbox='));

  let hasFfmpeg = false;
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    hasFfmpeg = true;
  } catch {
    hasFfmpeg = false;
  }
  if (hasFfmpeg) {
    execFileSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc=duration=2:size=640x360:rate=25',
        '-f',
        'lavfi',
        '-i',
        'color=c=red:s=200x200:d=2',
        '-filter_complex',
        fc,
        '-map',
        result.outLabel,
        '-f',
        'null',
        '-',
      ],
      { stdio: 'pipe' }
    );
  }
});

test('hasActiveTimelineFxOrOverlays and buildFfmpegTimelineFxCompositeGraph honor hidden V1 track', () => {
  const tracks = sanitizeExportableVisualTracks(
    DEFAULT_TIMELINE_TRACKS.map((t) => (t.id === 'v1' ? { ...t, visible: false } : t))
  );
  assert.equal(
    hasActiveTimelineFxOrOverlays({
      clips: [],
      brollClips: [],
      gaussianBlurs: [],
      tracks,
    }),
    true
  );

  const res = buildFfmpegTimelineFxCompositeGraph({
    baseVideoLabel: '[0:v]',
    width: 640,
    height: 360,
    fps: 30,
    totalDurationSec: 2,
    tracks,
    overlays: [],
    gaussianBlurs: [],
  });
  assert.ok(res.filterSteps.some((s) => s.includes('drawbox=x=0:y=0:w=iw:h=ih:color=black@1:t=fill[v1_hidden_bg]')));
});
