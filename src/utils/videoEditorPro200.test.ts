import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChainedAtempoFilters,
  buildFfmpegAudioFilterChain,
  buildFfmpegCfrArgs,
  buildFfmpegVideoFilterChain,
  buildLiveCanvasFilterString,
  buildTimelineLayout,
  buildVideoEditorCliPreview,
  buildVideoEditorFfmpegArgs,
  computeClipEffectiveDurationSec,
  computeSmpteFromSec,
  computeTimelineTotalDurationSec,
  createVideoClip,
  DEFAULT_VIDEO_COLOR_GRADE,
  DEFAULT_VIDEO_EXPORT_OPTIONS,
  DEFAULT_VIDEO_TRANSFORM,
  deleteVideoClip,
  duplicateVideoClip,
  estimateTranscodeOutputSizeMb,
  exportVideoTimelineAsEdl,
  exportVideoTimelineAsFcpxml,
  getVideoEditorFormatSpec,
  getVideoEditorMaxSegmentConcurrency,
  planParallelVideoClipSlices,
  PRO_VIDEO_200_FEATURES,
  reorderVideoClip,
  resolveActiveClipAtTimelineTime,
  resolveFfmpegCfrFlag,
  splitVideoClipAtTimelineTime,
  VIDEO_COLOR_GRADE_PRESETS,
  VIDEO_CROP_PRESETS,
  VIDEO_EDITOR_FORMATS,
  VIDEO_NLE_TOOLS,
  VIDEO_SPEED_PRESETS,
  VIDEO_TITLE_TEMPLATES,
  VIDEO_TRANSCODE_RECIPES,
  VIDEO_TRANSITION_PRESETS,
  VIDEO_VFX_PRESETS,
} from './videoEditorPro200';

test('PRO_VIDEO_200_FEATURES contains 212 distinct, numbered, categorized features including 36 Studio Optical VFX presets', () => {
  assert.equal(PRO_VIDEO_200_FEATURES.length, 212);
  const uniqueIds = new Set(PRO_VIDEO_200_FEATURES.map((f) => f.id));
  assert.equal(uniqueIds.size, 212);
  assert.equal(PRO_VIDEO_200_FEATURES[0].number, 1);
  assert.equal(PRO_VIDEO_200_FEATURES[211].number, 212);

  assert.equal(VIDEO_COLOR_GRADE_PRESETS.length, 40);
  assert.equal(VIDEO_TRANSITION_PRESETS.length, 24);
  assert.equal(VIDEO_SPEED_PRESETS.length, 24);
  assert.equal(VIDEO_CROP_PRESETS.length, 24);
  assert.equal(VIDEO_VFX_PRESETS.length, 36);
  assert.equal(VIDEO_TITLE_TEMPLATES.length, 24);
  assert.equal(VIDEO_TRANSCODE_RECIPES.length, 20);
  assert.equal(VIDEO_NLE_TOOLS.length, 20);
  assert.equal(VIDEO_EDITOR_FORMATS.length, 12);

  // Verify Studio Optical VFX + Film Grain slider flow cleanly into FFmpeg filter chain
  const aeChain = buildFfmpegVideoFilterChain({
    grade: { ...DEFAULT_VIDEO_COLOR_GRADE, grainAmount: 0.5 },
    transform: DEFAULT_VIDEO_TRANSFORM,
    vfxIds: ['vfx-ae-optical-glow', 'vfx-ae-teal-orange'],
    width: 1920,
    height: 1080,
    fps: 30,
  });
  assert.match(aeChain, /noise=alls=12:allf=t\+u/);
  assert.match(aeChain, /colorbalance=/);
});

test('NLE clip split, duplicate, reorder, delete, and timeline playhead resolution work deterministically', () => {
  const c1 = createVideoClip({
    id: 'clip-1',
    name: 'Studio Take',
    sourceKind: 'demo',
    fileIndex: 0,
    durationSec: 12,
  });
  assert.equal(computeClipEffectiveDurationSec(c1), 12);
  assert.equal(computeTimelineTotalDurationSec([c1]), 12);

  // Split at 5.0s
  const splitRes = splitVideoClipAtTimelineTime([c1], 5.0, 'clip-2');
  assert.equal(splitRes.clips.length, 2);
  assert.equal(splitRes.createdClipId, 'clip-2');
  assert.equal(splitRes.clips[0].trimEndSec, 5);
  assert.equal(splitRes.clips[1].trimStartSec, 5);
  assert.equal(computeTimelineTotalDurationSec(splitRes.clips), 12);

  // Speed up second clip 2x -> total duration drops from 12s to 8.5s
  const sped = splitRes.clips.map((c) => (c.id === 'clip-2' ? { ...c, speed: 2 } : c));
  assert.equal(computeTimelineTotalDurationSec(sped), 8.5);
  const layout = buildTimelineLayout(sped);
  assert.equal(layout[1].timelineStartSec, 5);
  assert.equal(layout[1].timelineEndSec, 8.5);

  // Resolve timeline time 6.0s -> 1s into clip-2 at 2x speed -> sourceTime 7.0s
  const active = resolveActiveClipAtTimelineTime(sped, 6.0);
  assert.ok(active);
  assert.equal(active.slot.clip.id, 'clip-2');
  assert.equal(active.sourceTimeSec, 7);

  // Duplicate, reorder, and delete
  const duped = duplicateVideoClip(sped, 'clip-1', 'clip-3');
  assert.equal(duped.length, 3);
  const reordered = reorderVideoClip(duped, 'clip-3', 1);
  assert.equal(reordered[2].id, 'clip-3');
  const trimmed = deleteVideoClip(reordered, 'clip-3');
  assert.equal(trimmed.length, 2);
  // Cannot delete final clip
  assert.equal(deleteVideoClip([c1], 'clip-1').length, 1);
});

test('buildVideoEditorFfmpegArgs generates valid FFmpeg arguments across all 12 video formats', () => {
  const clip = {
    ...createVideoClip({
      id: 'c1',
      name: 'concert.mov',
      sourceKind: 'upload',
      fileIndex: 0,
      durationSec: 20,
    }),
    trimStartSec: 2,
    trimEndSec: 14,
    speed: 1.5,
    fadeInSec: 0.5,
    fadeOutSec: 0.5,
    vfxId: 'vfx-grain-16mm',
  };

  for (const fmt of VIDEO_EDITOR_FORMATS) {
    const args = buildVideoEditorFfmpegArgs({
      inputPath: '/tmp/in.mov',
      outputPath: `/tmp/out.${fmt.extension}`,
      clip,
      grade: { ...DEFAULT_VIDEO_COLOR_GRADE, contrast: 1.2, saturation: 1.15, vignette: 0.3 },
      transform: { ...DEFAULT_VIDEO_TRANSFORM, zoomPct: 110, flipHorizontal: true },
      exportOptions: {
        ...DEFAULT_VIDEO_EXPORT_OPTIONS,
        formatId: fmt.id,
        width: 1920,
        height: 1080,
        fps: 30,
      },
    });
    assert.equal(args[0], '-y');
    assert.ok(args.includes('-vf'), `Missing -vf for ${fmt.id}`);
    assert.equal(args[args.length - 1], `/tmp/out.${fmt.extension}`);
    if (fmt.id === 'gif-hq') {
      const vf = args[args.indexOf('-vf') + 1];
      assert.match(vf, /palettegen/);
      assert.ok(args.includes('-an'));
    }
    if (fmt.id === 'mov-prores') {
      assert.ok(args.includes('prores_ks'));
      assert.ok(args.includes('pcm_s24le'));
    }
    if (fmt.id === 'mkv-hevc') {
      assert.ok(args.includes('libx265'));
      assert.ok(args.includes('flac'));
    }
    if (fmt.id === 'ts-mpeg') {
      assert.ok(args.includes('mpegts'));
    }
    if (fmt.id === 'avi-mjpeg') {
      assert.ok(args.includes('mjpeg'));
    }
    if (fmt.id === 'webp-anim') {
      assert.ok(args.includes('libwebp'));
    }
  }
  assert.equal(getVideoEditorFormatSpec('unknown').id, 'mp4-h264');
});

test('chained atempo, live CSS filter, SMPTE timecode, EDL, FCPXML, and CLI preview work cleanly', () => {
  assert.deepEqual(buildChainedAtempoFilters(0.25), ['atempo=0.5', 'atempo=0.500']);
  assert.deepEqual(buildChainedAtempoFilters(4.0), ['atempo=2.0', 'atempo=2.000']);
  assert.deepEqual(buildChainedAtempoFilters(1.0), []);

  const css = buildLiveCanvasFilterString(
    { ...DEFAULT_VIDEO_COLOR_GRADE, contrast: 1.25, grayscale: true, blurPx: 2 },
    'vfx-vhs-scanlines'
  );
  assert.match(css, /contrast\(1\.25\)/);
  assert.match(css, /grayscale\(1\)/);
  assert.match(css, /blur\(2\.0px\)/);

  const vf = buildFfmpegVideoFilterChain({
    grade: { ...DEFAULT_VIDEO_COLOR_GRADE, invert: true, sharpen: 0.5 },
    transform: { ...DEFAULT_VIDEO_TRANSFORM, rotateDeg: 90 },
    width: 1280,
    height: 720,
    fps: 60,
    deinterlace: true,
    denoise: true,
  });
  assert.match(vf, /yadif=0:-1:0/);
  assert.match(vf, /hqdn3d=3:2:4:3/);
  assert.match(vf, /transpose=1/);
  assert.match(vf, /negate/);
  assert.match(vf, /fps=60/);

  assert.equal(computeSmpteFromSec(65.5, 30), '00:01:05:15');
  assert.ok(estimateTranscodeOutputSizeMb(10, 16, true) > 20);

  const clip = createVideoClip({
    id: 'c1',
    name: 'Intro Scene',
    sourceKind: 'demo',
    fileIndex: 0,
    durationSec: 10,
  });
  const edl = exportVideoTimelineAsEdl([clip], 'My Cut', 30);
  assert.match(edl, /TITLE: MY CUT/);
  assert.match(edl, /FROM CLIP NAME: Intro Scene/);

  const xml = exportVideoTimelineAsFcpxml([clip], 'My Cut', 1920, 1080, 30);
  assert.match(xml, /<fcpxml version="1\.9">/);
  assert.match(xml, /Intro Scene/);

  const cli = buildVideoEditorCliPreview({
    clip,
    grade: DEFAULT_VIDEO_COLOR_GRADE,
    transform: DEFAULT_VIDEO_TRANSFORM,
    exportOptions: DEFAULT_VIDEO_EXPORT_OPTIONS,
  });
  assert.match(cli, /^ffmpeg -y/);
});

test('buildVideoEditorFfmpegArgs enables hardware decode and GPU encoding for NVENC, AMF, QSV, and VideoToolbox', () => {
  const clip = createVideoClip({
    id: 'gpu-clip-1',
    name: '4k-master.mp4',
    sourceKind: 'upload',
    fileIndex: 0,
    durationSec: 15,
  });

  // NVIDIA NVENC HEVC with Max GPU Turbo
  const nvencHevcArgs = buildVideoEditorFfmpegArgs({
    inputPath: '/tmp/master.mp4',
    outputPath: '/tmp/out.mp4',
    clip,
    grade: DEFAULT_VIDEO_COLOR_GRADE,
    transform: DEFAULT_VIDEO_TRANSFORM,
    exportOptions: {
      ...DEFAULT_VIDEO_EXPORT_OPTIONS,
      formatId: 'mp4-hevc',
      width: 3840,
      height: 2160,
      fps: 60,
      bitrateMbps: 35,
    },
    gpuBackend: 'nvenc',
    gpuUtilizationMode: 'max-gpu',
  });
  assert.ok(nvencHevcArgs.includes('-hwaccel'));
  assert.ok(nvencHevcArgs.includes('hevc_nvenc'));
  assert.equal(nvencHevcArgs[nvencHevcArgs.indexOf('-surfaces') + 1], '32');
  assert.equal(nvencHevcArgs[nvencHevcArgs.indexOf('-rc-lookahead') + 1], '16');

  // AMD AMF H.264
  const amfH264Args = buildVideoEditorFfmpegArgs({
    inputPath: '/tmp/master.mp4',
    outputPath: '/tmp/out.mp4',
    clip,
    grade: DEFAULT_VIDEO_COLOR_GRADE,
    transform: DEFAULT_VIDEO_TRANSFORM,
    exportOptions: { ...DEFAULT_VIDEO_EXPORT_OPTIONS, formatId: 'mp4-h264' },
    gpuBackend: 'amf',
    gpuUtilizationMode: 'max-gpu',
  });
  assert.ok(amfH264Args.includes('h264_amf'));

  // Intel QSV H.264
  const qsvArgs = buildVideoEditorFfmpegArgs({
    inputPath: '/tmp/master.mp4',
    outputPath: '/tmp/out.mp4',
    clip,
    grade: DEFAULT_VIDEO_COLOR_GRADE,
    transform: DEFAULT_VIDEO_TRANSFORM,
    exportOptions: { ...DEFAULT_VIDEO_EXPORT_OPTIONS, formatId: 'mp4-h264' },
    gpuBackend: 'qsv',
    gpuUtilizationMode: 'balanced',
  });
  assert.ok(qsvArgs.includes('h264_qsv'));

  // Apple VideoToolbox HEVC
  const vtArgs = buildVideoEditorFfmpegArgs({
    inputPath: '/tmp/master.mp4',
    outputPath: '/tmp/out.mp4',
    clip,
    grade: DEFAULT_VIDEO_COLOR_GRADE,
    transform: DEFAULT_VIDEO_TRANSFORM,
    exportOptions: { ...DEFAULT_VIDEO_EXPORT_OPTIONS, formatId: 'mp4-hevc' },
    gpuBackend: 'videotoolbox',
    gpuUtilizationMode: 'max-gpu',
  });
  assert.ok(vtArgs.includes('hevc_videotoolbox'));
  assert.equal(nvencHevcArgs[nvencHevcArgs.indexOf('-extra_hw_frames') + 1], '16');
  assert.equal(nvencHevcArgs[nvencHevcArgs.indexOf('-filter_threads') + 1], '0');
});

test('max-gpu unlocks up to 4 parallel GPU sessions and contiguous single-clip time-slices for long videos', () => {
  assert.equal(getVideoEditorMaxSegmentConcurrency('nvenc', 6, 'max-gpu'), 4);
  assert.equal(getVideoEditorMaxSegmentConcurrency('amf', 6, 'max-gpu'), 3);
  assert.equal(getVideoEditorMaxSegmentConcurrency('nvenc', 6, 'balanced'), 1);
  assert.equal(getVideoEditorMaxSegmentConcurrency('cpu', 6, 'max-gpu'), 1);

  const slices = planParallelVideoClipSlices({
    trimStartSec: 0,
    trimEndSec: 60,
    formatId: 'mp4-hevc',
    gpuBackend: 'nvenc',
    gpuUtilizationMode: 'max-gpu',
    deinterlace: false,
  });
  assert.equal(slices.length, 4);
  assert.equal(slices[0].trimStartSec, 0);
  assert.equal(slices[slices.length - 1].trimEndSec, 60);
  for (let i = 1; i < slices.length; i++) {
    assert.equal(slices[i].trimStartSec, slices[i - 1].trimEndSec);
  }

  // Reversed or short clips stay single-pass (no parallel slicing)
  assert.equal(
    planParallelVideoClipSlices({
      trimStartSec: 0,
      trimEndSec: 60,
      reversed: true,
      formatId: 'mp4-hevc',
      gpuBackend: 'nvenc',
      gpuUtilizationMode: 'max-gpu',
    }).length,
    0
  );
  assert.equal(
    planParallelVideoClipSlices({
      trimStartSec: 0,
      trimEndSec: 8,
      formatId: 'mp4-hevc',
      gpuBackend: 'nvenc',
      gpuUtilizationMode: 'max-gpu',
    }).length,
    0
  );
});

test('anti-stutter CFR pipeline normalizes PTS, locks audio drift, aligns GPU slice boundaries to frames, and uses closed GOP for concat', () => {
  const vfNormal = buildFfmpegVideoFilterChain({
    grade: DEFAULT_VIDEO_COLOR_GRADE,
    transform: DEFAULT_VIDEO_TRANSFORM,
    width: 1920,
    height: 1080,
    fps: 30,
  });
  assert.match(vfNormal, /setpts=PTS-STARTPTS/);
  assert.match(vfNormal, /fps=30:round=near/);

  const vfFast = buildFfmpegVideoFilterChain({
    grade: DEFAULT_VIDEO_COLOR_GRADE,
    transform: DEFAULT_VIDEO_TRANSFORM,
    speed: 2,
    width: 1920,
    height: 1080,
    fps: 60,
  });
  assert.match(vfFast, /setpts=\(PTS-STARTPTS\)\*0\.5000/);
  assert.match(vfFast, /fps=60:round=near/);

  const af = buildFfmpegAudioFilterChain({ speed: 1, volumePct: 100 });
  assert.match(af, /^asetpts=PTS-STARTPTS/);
  assert.match(af, /aresample=async=1:first_pts=0$/);

  const clip = createVideoClip({
    id: 'cfr-clip',
    name: 'vfr-phone.mp4',
    sourceKind: 'upload',
    fileIndex: 0,
    durationSec: 25,
  });
  const concatSliceArgs = buildVideoEditorFfmpegArgs({
    inputPath: '/tmp/in.mp4',
    outputPath: '/tmp/slice.mkv',
    clip,
    grade: DEFAULT_VIDEO_COLOR_GRADE,
    transform: DEFAULT_VIDEO_TRANSFORM,
    exportOptions: { ...DEFAULT_VIDEO_EXPORT_OPTIONS, formatId: 'mp4-h264', fps: 30 },
    gpuBackend: 'nvenc',
    gpuUtilizationMode: 'max-gpu',
    closedGopForConcat: true,
  });
  assert.equal(concatSliceArgs[concatSliceArgs.indexOf('-fflags') + 1], '+genpts');
  assert.equal(concatSliceArgs[concatSliceArgs.indexOf('-fps_mode') + 1], 'cfr');
  assert.equal(concatSliceArgs.includes('-vsync'), false);
  assert.equal(concatSliceArgs[concatSliceArgs.indexOf('-avoid_negative_ts') + 1], 'make_zero');
  assert.equal(concatSliceArgs[concatSliceArgs.indexOf('-bf') + 1], '0');
  assert.equal(concatSliceArgs[concatSliceArgs.indexOf('-g') + 1], '30');
  assert.equal(concatSliceArgs[concatSliceArgs.indexOf('-video_track_timescale') + 1], '90000');

  // Legacy FFmpeg 4.x override emits -vsync cfr while FFmpeg 5.1/6/7/8+ emits -fps_mode cfr
  assert.equal(resolveFfmpegCfrFlag('  -fps_mode           set framerate mode\n  -vsync'), '-fps_mode');
  assert.equal(resolveFfmpegCfrFlag('  -vsync              video sync method'), '-vsync');
  assert.equal(resolveFfmpegCfrFlag('ffmpeg version 8.0-full_build-www.gyan.dev'), '-fps_mode');
  assert.equal(resolveFfmpegCfrFlag('ffmpeg version 7.1.1 Copyright (c) 2000-2025'), '-fps_mode');
  assert.equal(resolveFfmpegCfrFlag('ffmpeg version 5.1.2 Copyright (c) 2000-2022'), '-fps_mode');
  assert.equal(resolveFfmpegCfrFlag('ffmpeg version N-118200-gabcdef-20260101'), '-fps_mode');
  assert.equal(resolveFfmpegCfrFlag('ffmpeg version 5.0.3 Copyright (c) 2000-2022'), '-vsync');
  assert.equal(resolveFfmpegCfrFlag('ffmpeg version 4.4.2-0ubuntu0.22.04.1'), '-vsync');
  assert.deepEqual(buildFfmpegCfrArgs('-fps_mode'), ['-fps_mode', 'cfr', '-avoid_negative_ts', 'make_zero']);
  assert.deepEqual(buildFfmpegCfrArgs('-vsync'), ['-vsync', 'cfr', '-avoid_negative_ts', 'make_zero']);

  const legacySliceArgs = buildVideoEditorFfmpegArgs({
    inputPath: '/tmp/in.mp4',
    outputPath: '/tmp/slice.mkv',
    clip,
    grade: DEFAULT_VIDEO_COLOR_GRADE,
    transform: DEFAULT_VIDEO_TRANSFORM,
    exportOptions: { ...DEFAULT_VIDEO_EXPORT_OPTIONS, formatId: 'mp4-h264', fps: 30 },
    cfrFlag: '-vsync',
  });
  assert.equal(legacySliceArgs[legacySliceArgs.indexOf('-vsync') + 1], 'cfr');

  // Frame-aligned slice seams at 30fps on an odd 17-second clip
  const frameSlices = planParallelVideoClipSlices({
    trimStartSec: 0,
    trimEndSec: 17,
    fps: 30,
    formatId: 'mp4-h264',
    gpuBackend: 'nvenc',
    gpuUtilizationMode: 'max-gpu',
  });
  assert.equal(frameSlices.length, 3);
  for (let i = 1; i < frameSlices.length; i++) {
    assert.equal(frameSlices[i].trimStartSec, frameSlices[i - 1].trimEndSec);
    const frameIndex = frameSlices[i].trimStartSec * 30;
    assert.ok(
      Math.abs(frameIndex - Math.round(frameIndex)) < 0.01,
      `Expected frame-aligned seam at 30fps, got ${frameSlices[i].trimStartSec}s`
    );
  }
});



