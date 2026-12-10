import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  buildFfmpegPlainConcatFilterGraph,
  buildFfmpegXfadeFilterGraph,
  findStudioTransition,
  getTransitionShortLabel,
  parseTransitionDragPayload,
  resolveActiveTransitionAtTime,
  resolveFfmpegAudioCrossfadeCurve,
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

test('buildFfmpegXfadeFilterGraph executes feathered Wave + Constant-Power audio + Dip-to-Black Outro in real FFmpeg', () => {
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
    { width: 160, height: 90, fps: 30 }
  );

  assert.equal(graph.hasTransitions, true);
  assert.ok(graph.filterComplex.includes('xfade=transition=custom'));
  assert.ok(graph.filterComplex.includes('fade=t=out:'));
  assert.ok(graph.filterComplex.includes('color=black'));
  assert.ok(
    graph.filterComplex.includes(
      'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad,atrim=0:2.0000'
    )
  );
  assert.ok(graph.filterComplex.includes('acrossfade=d=0.7:o=1:c1=qsin:c2=qsin'));
  assert.ok(graph.filterComplex.includes('afade=t=out:') && graph.filterComplex.includes(':curve=qsin'));
  assert.ok(graph.filterComplex.includes('alimiter=limit=0.97'));
  assert.equal(graph.videoOutLabel, '[vout]');
  assert.equal(graph.audioOutLabel, '[aout]');

  // End-to-end real FFmpeg A+V render test (only when ffmpeg & ffprobe binaries are available on PATH)
  const hasFfmpeg =
    spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0 &&
    spawnSync('ffprobe', ['-version'], { stdio: 'ignore' }).status === 0;
  if (!hasFfmpeg) {
    return;
  }

  const stamp = `${process.pid}-${Date.now()}`;
  const seg1 = join(tmpdir(), `trgvc-wave-seg1-${stamp}.mkv`);
  const seg2 = join(tmpdir(), `trgvc-wave-seg2-${stamp}.mkv`);
  const outMp4 = join(tmpdir(), `trgvc-wave-out-${stamp}.mp4`);

  try {
    // Generate two realistic dual-stream segments with lossless 48kHz stereo PCM audio (zero AAC priming delay)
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
        'color=c=red:s=160x90:r=30:d=2',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=220:sample_rate=48000:duration=2',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-c:a',
        'pcm_s16le',
        '-ar',
        '48000',
        '-ac',
        '2',
        '-shortest',
        seg1,
      ],
      { timeout: 15000 }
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
        'color=c=blue:s=160x90:r=30:d=2.5',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=330:sample_rate=48000:duration=2.5',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-c:a',
        'pcm_s16le',
        '-ar',
        '48000',
        '-ac',
        '2',
        '-shortest',
        seg2,
      ],
      { timeout: 15000 }
    );

    // Run our exact production xfade + Constant-Power acrossfade + alimiter filtergraph
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        seg1,
        '-i',
        seg2,
        '-filter_complex',
        graph.filterComplex,
        '-map',
        '[vout]',
        '-map',
        '[aout]',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        outMp4,
      ],
      { timeout: 20000 }
    );

    // Verify A/V durations match expected 3.80s (2.0 + 2.5 - 0.7 overlap) with zero drift
    const probeJson = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_streams', '-of', 'json', outMp4],
      { encoding: 'utf8', timeout: 10000 }
    );
    const parsed = JSON.parse(probeJson) as {
      streams: Array<{ codec_type: string; duration: string }>;
    };
    const vStream = parsed.streams.find((s) => s.codec_type === 'video');
    const aStream = parsed.streams.find((s) => s.codec_type === 'audio');
    assert.ok(vStream && aStream, 'Output MP4 must contain both video and audio streams');
    const vDur = Number(vStream.duration);
    const aDur = Number(aStream.duration);
    assert.ok(Math.abs(vDur - 3.8) < 0.12, `Expected ~3.8s video, got ${vDur}s`);
    assert.ok(Math.abs(aDur - vDur) < 0.1, `Expected tight A/V sync, got video=${vDur}s audio=${aDur}s`);

    // Measure Clip 1 baseline RMS (0.2s..1.0s) vs Wave crossfade midpoint (1.3s..2.0s)
    // Constant-Power qsin crossfade must hold flat loudness within 2.5 dB of baseline (no -6 dB dip, no silence hole, no clipping)
    const measureVolume = (startSec: string, durSec: string) => {
      const res = spawnSync(
        'ffmpeg',
        [
          '-hide_banner',
          '-ss',
          startSec,
          '-t',
          durSec,
          '-i',
          outMp4,
          '-af',
          'volumedetect',
          '-f',
          'null',
          '-',
        ],
        { encoding: 'utf8', timeout: 10000 }
      );
      const out = `${res.stdout || ''}\n${res.stderr || ''}`;
      const meanMatch = out.match(/mean_volume:\s*(-?[0-9.]+)\s*dB/);
      const maxMatch = out.match(/max_volume:\s*(-?[0-9.]+)\s*dB/);
      assert.ok(meanMatch && maxMatch, `Expected volumedetect metrics, got: ${out}`);
      return { meanDb: Number(meanMatch[1]), maxDb: Number(maxMatch[1]) };
    };
    const baseline = measureVolume('0.2', '0.8');
    const crossfade = measureVolume('1.3', '0.7');
    assert.ok(
      crossfade.maxDb <= 0.05,
      `Peak limiter should prevent clipping, got max_volume=${crossfade.maxDb} dB`
    );
    assert.ok(
      Math.abs(crossfade.meanDb - baseline.meanDb) < 2.5,
      `Constant-Power Wave crossfade should preserve smooth loudness vs baseline (${baseline.meanDb} dB), got ${crossfade.meanDb} dB`
    );
  } finally {
    for (const f of [seg1, seg2, outMp4]) {
      try {
        unlinkSync(f);
      } catch {
        // ignore cleanup
      }
    }
  }

  // Also smoke-test Wave Vertical + Ripple + Wave Outro in real FFmpeg!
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

test('hard-cut + outro, stylized Wave intro, and plain concat preserve full video & audio duration in real FFmpeg', () => {
  // Hard cut between Clip 1 and Clip 2 with Dip-to-Black outro must use `concat=n=2`, NEVER a tiny xfade
  const cutOutroGraph = buildFfmpegXfadeFilterGraph(
    [
      { durationSec: 2.0, transitionInId: 'tr-cut', transitionDurationSec: 0 },
      {
        durationSec: 2.0,
        transitionInId: 'tr-cut',
        transitionDurationSec: 0,
        transitionOutId: 'tr-dip-black',
        transitionOutDurationSec: 0.5,
      },
    ],
    true,
    { width: 160, height: 90, fps: 30 }
  );
  assert.equal(cutOutroGraph.hasTransitions, true);
  assert.ok(cutOutroGraph.filterComplex.includes('concat=n=2:v=1:a=0'));
  assert.ok(cutOutroGraph.filterComplex.includes('concat=n=2:v=0:a=1'));
  assert.ok(cutOutroGraph.filterComplex.includes('settb=AVTB'));
  assert.equal(cutOutroGraph.expectedDurationSec, 4);

  // Stylized Wave intro must align [intro_blk] timebase with AVTB
  const waveIntroGraph = buildFfmpegXfadeFilterGraph(
    [{ durationSec: 2.0, transitionInId: 'tr-wave', transitionDurationSec: 0.5 }],
    true,
    { width: 160, height: 90, fps: 30 }
  );
  assert.ok(waveIntroGraph.filterComplex.includes('settb=AVTB,setpts=PTS-STARTPTS,format=yuv420p[intro_blk]'));

  // Plain concat graph for multi-clip timelines without transitions
  const plainGraph = buildFfmpegPlainConcatFilterGraph([2.0, 2.0], true, { fps: 30 });
  assert.ok(plainGraph.filterComplex.includes('concat=n=2:v=1:a=1'));
  assert.equal(plainGraph.expectedDurationSec, 4);

  const hasFfmpeg =
    spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0 &&
    spawnSync('ffprobe', ['-version'], { stdio: 'ignore' }).status === 0;
  if (!hasFfmpeg) {
    return;
  }

  const stamp = `${process.pid}-${Date.now()}`;
  const seg1 = join(tmpdir(), `trgvc-cut-seg1-${stamp}.mkv`);
  const seg2 = join(tmpdir(), `trgvc-cut-seg2-${stamp}.mkv`);
  const outCutOutro = join(tmpdir(), `trgvc-cut-outro-${stamp}.mp4`);
  const outWaveIntro = join(tmpdir(), `trgvc-wave-intro-${stamp}.mp4`);
  const outPlainConcat = join(tmpdir(), `trgvc-plain-concat-${stamp}.mp4`);

  const probeDurations = (file: string) => {
    const raw = execFileSync(
      'ffprobe',
      ['-v', 'error', '-count_packets', '-show_streams', '-of', 'json', file],
      { encoding: 'utf8', timeout: 10000 }
    );
    const parsed = JSON.parse(raw) as {
      streams: Array<{ codec_type: string; duration?: string; nb_read_packets?: string }>;
    };
    const v = parsed.streams.find((s) => s.codec_type === 'video');
    const a = parsed.streams.find((s) => s.codec_type === 'audio');
    return {
      vDur: Number(v?.duration || 0),
      aDur: Number(a?.duration || 0),
      vPackets: Number(v?.nb_read_packets || 0),
    };
  };

  try {
    for (const [seg, color, freq] of [
      [seg1, 'red', 330],
      [seg2, 'blue', 440],
    ] as const) {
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
          `color=c=${color}:s=160x90:r=30:d=2`,
          '-f',
          'lavfi',
          '-i',
          `sine=frequency=${freq}:sample_rate=48000:duration=2`,
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-bf',
          '0',
          '-g',
          '30',
          '-c:a',
          'pcm_s16le',
          '-ar',
          '48000',
          '-ac',
          '2',
          '-shortest',
          seg,
        ],
        { timeout: 15000 }
      );
    }

    // 1. Hard-cut + Outro (previously dropped Clip 2 completely and produced 2.0s video + 4.0s audio!)
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        seg1,
        '-i',
        seg2,
        '-filter_complex',
        cutOutroGraph.filterComplex,
        '-map',
        '[vout]',
        '-map',
        '[aout]',
        '-r',
        '30',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-video_track_timescale',
        '90000',
        outCutOutro,
      ],
      { timeout: 20000 }
    );
    const cutRes = probeDurations(outCutOutro);
    assert.ok(Math.abs(cutRes.vDur - 4.0) < 0.15, `Expected full ~4.0s video, got ${cutRes.vDur}s`);
    assert.ok(Math.abs(cutRes.aDur - cutRes.vDur) < 0.15, `Expected full A/V parity, got v=${cutRes.vDur}s a=${cutRes.aDur}s`);
    assert.ok(cutRes.vPackets >= 115, `Expected ~120 video frames, got ${cutRes.vPackets}`);

    // 2. Stylized Wave intro on MKV input (previously crashed with timebase 1/30 vs 1/1000 mismatch!)
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        seg1,
        '-filter_complex',
        waveIntroGraph.filterComplex,
        '-map',
        '[vout]',
        '-map',
        '[aout]',
        '-r',
        '30',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        outWaveIntro,
      ],
      { timeout: 20000 }
    );
    const introRes = probeDurations(outWaveIntro);
    assert.ok(Math.abs(introRes.vDur - 2.04) < 0.15, `Expected ~2.04s Wave intro video, got ${introRes.vDur}s`);
    assert.ok(Math.abs(introRes.aDur - introRes.vDur) < 0.15, `Expected tight Wave intro A/V parity, got v=${introRes.vDur}s a=${introRes.aDur}s`);

    // 3. Plain multi-clip concat filtergraph
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        seg1,
        '-i',
        seg2,
        '-filter_complex',
        plainGraph.filterComplex,
        '-map',
        '[vout]',
        '-map',
        '[aout]',
        '-r',
        '30',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        outPlainConcat,
      ],
      { timeout: 20000 }
    );
    const plainRes = probeDurations(outPlainConcat);
    assert.ok(Math.abs(plainRes.vDur - 4.0) < 0.15, `Expected full ~4.0s plain concat video, got ${plainRes.vDur}s`);
    assert.ok(Math.abs(plainRes.aDur - plainRes.vDur) < 0.15, `Expected tight plain concat A/V parity, got v=${plainRes.vDur}s a=${plainRes.aDur}s`);
  } finally {
    for (const f of [seg1, seg2, outCutOutro, outWaveIntro, outPlainConcat]) {
      try {
        unlinkSync(f);
      } catch {
        // ignore cleanup
      }
    }
  }
});

test('independent hard-cut Audio Crossfade (Constant Power / Constant Gain / Exponential) preserves exact video+audio duration in real FFmpeg', () => {
  assert.equal(resolveFfmpegAudioCrossfadeCurve('constant-power'), 'qsin');
  assert.equal(resolveFfmpegAudioCrossfadeCurve('constant-gain'), 'tri');
  assert.equal(resolveFfmpegAudioCrossfadeCurve('exponential'), 'exp');
  assert.equal(resolveFfmpegAudioCrossfadeCurve('none'), null);

  // Hard video cut (`tr-cut`) + Constant Power audio crossfade: triggers graph, uses non-overlapping o=0 acrossfade
  const hardCutAudioXfade = buildFfmpegXfadeFilterGraph(
    [
      { durationSec: 2.0, transitionInId: 'tr-cut', transitionDurationSec: 0 },
      {
        durationSec: 2.0,
        transitionInId: 'tr-cut',
        transitionDurationSec: 0,
        audioCrossfadeId: 'constant-power',
        audioCrossfadeDurationSec: 0.6,
      },
    ],
    true,
    { width: 160, height: 90, fps: 30 }
  );
  assert.equal(hardCutAudioXfade.hasTransitions, true);
  assert.equal(hardCutAudioXfade.expectedDurationSec, 4);
  assert.ok(hardCutAudioXfade.filterComplex.includes('concat=n=2:v=1:a=0'));
  assert.ok(hardCutAudioXfade.filterComplex.includes('acrossfade=d=0.6:o=0:c1=qsin:c2=qsin'));

  // Video transition + Exponential audio crossfade curve
  const expGraph = buildFfmpegXfadeFilterGraph(
    [
      { durationSec: 2.0, transitionInId: 'tr-cut', transitionDurationSec: 0 },
      {
        durationSec: 2.0,
        transitionInId: 'tr-dissolve',
        transitionDurationSec: 0.5,
        audioCrossfadeId: 'exponential',
        audioCrossfadeDurationSec: 0.5,
      },
    ],
    true,
    { width: 160, height: 90, fps: 30 }
  );
  assert.ok(expGraph.filterComplex.includes('acrossfade=d=0.5:o=1:c1=exp:c2=exp'));

  // Video transition + None (hard audio cut synced to offset)
  const hardAudioGraph = buildFfmpegXfadeFilterGraph(
    [
      { durationSec: 2.0, transitionInId: 'tr-cut', transitionDurationSec: 0 },
      {
        durationSec: 2.0,
        transitionInId: 'tr-dissolve',
        transitionDurationSec: 0.5,
        audioCrossfadeId: 'none',
        audioCrossfadeDurationSec: 0,
      },
    ],
    true,
    { width: 160, height: 90, fps: 30 }
  );
  assert.ok(hardAudioGraph.filterComplex.includes('concat=n=2:v=0:a=1'));
  assert.ok(!hardAudioGraph.filterComplex.includes('acrossfade='));

  const hasFfmpeg =
    spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0 &&
    spawnSync('ffprobe', ['-version'], { stdio: 'ignore' }).status === 0;
  if (!hasFfmpeg) return;

  const stamp = `${process.pid}-${Date.now()}`;
  const seg1 = join(tmpdir(), `trgvc-axf-seg1-${stamp}.mkv`);
  const seg2 = join(tmpdir(), `trgvc-axf-seg2-${stamp}.mkv`);
  const outMp4 = join(tmpdir(), `trgvc-axf-out-${stamp}.mp4`);

  try {
    for (const [seg, color, freq] of [
      [seg1, 'green', 260],
      [seg2, 'purple', 390],
    ] as const) {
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
          `color=c=${color}:s=160x90:r=30:d=2`,
          '-f',
          'lavfi',
          '-i',
          `sine=frequency=${freq}:sample_rate=48000:duration=2`,
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-bf',
          '0',
          '-c:a',
          'pcm_s16le',
          '-ar',
          '48000',
          '-ac',
          '2',
          '-shortest',
          seg,
        ],
        { timeout: 15000 }
      );
    }

    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        seg1,
        '-i',
        seg2,
        '-filter_complex',
        hardCutAudioXfade.filterComplex,
        '-map',
        '[vout]',
        '-map',
        '[aout]',
        '-r',
        '30',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        outMp4,
      ],
      { timeout: 20000 }
    );

    const raw = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_streams', '-of', 'json', outMp4],
      { encoding: 'utf8', timeout: 10000 }
    );
    const parsed = JSON.parse(raw) as {
      streams: Array<{ codec_type: string; duration?: string }>;
    };
    const vDur = Number(parsed.streams.find((s) => s.codec_type === 'video')?.duration || 0);
    const aDur = Number(parsed.streams.find((s) => s.codec_type === 'audio')?.duration || 0);
    assert.ok(Math.abs(vDur - 4.0) < 0.15, `Expected ~4.0s video, got ${vDur}s`);
    assert.ok(Math.abs(aDur - 4.0) < 0.15, `Expected ~4.0s audio (zero drift), got ${aDur}s`);
  } finally {
    for (const f of [seg1, seg2, outMp4]) {
      try {
        unlinkSync(f);
      } catch {
        // ignore cleanup
      }
    }
  }
});

