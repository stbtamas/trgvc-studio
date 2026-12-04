import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBitstreamRemuxFfmpegArgs,
  buildBitstreamVideoWrapArgs,
  buildContainerAudioMuxArgs,
  buildHevcFfmpegArgs,
  buildHevcMjpegFfmpegArgs,
  buildMp4DownloadFilename,
  evaluateExportedMediaHealth,
  EXPORT_MAX_UPLOAD_BYTES,
  EXPORT_MAX_UPLOAD_GB,
  EXPORT_MAX_UPLOAD_MB,
  formatExportFileSize,
  getEncoderNameForBackend,
  HEVC_EXPORT_SPEC,
  normalizeEvenDimension,
  normalizeExportAudioQuality,
  normalizeExportFps,
  pickCaptureMimeType,
  resolveMp4AudioEncodeArgs,
} from './hevcExport';

test('buildMp4DownloadFilename sanitizes track titles and appends .mp4 extension', () => {
  assert.equal(buildMp4DownloadFilename("When the Lights Don't Lie"), 'when-the-lights-don-t-lie.mp4');
  assert.equal(buildMp4DownloadFilename('   '), 'trgvc-clip.mp4');
  assert.equal(buildMp4DownloadFilename('TRGVC // Nocturne 01!'), 'trgvc-nocturne-01.mp4');
});

test('normalizeEvenDimension enforces even pixel dimensions for H.265 yuv420p encoding', () => {
  assert.equal(normalizeEvenDimension(1920, 1280), 1920);
  assert.equal(normalizeEvenDimension(1081, 1080), 1080);
  assert.equal(normalizeEvenDimension(20, 720), 64);
  assert.equal(normalizeEvenDimension(5000, 1080), 4096);
  assert.equal(normalizeEvenDimension('invalid', 1440), 1440);
});

test('normalizeExportFps supports 30 and 60 FPS choices cleanly', () => {
  assert.equal(normalizeExportFps(60), 60);
  assert.equal(normalizeExportFps('60'), 60);
  assert.equal(normalizeExportFps(30), 30);
  assert.equal(normalizeExportFps(45), 30);
  assert.equal(normalizeExportFps(undefined), 30);
});

test('normalizeExportAudioQuality and resolveMp4AudioEncodeArgs preserve original audio quality', () => {
  assert.equal(normalizeExportAudioQuality('original'), 'original');
  assert.equal(normalizeExportAudioQuality('aac-320'), 'aac-320');
  assert.equal(normalizeExportAudioQuality('invalid'), 'original');

  // MP3 / AAC / ALAC stream copy without re-encoding
  assert.deepEqual(resolveMp4AudioEncodeArgs('original', 'mp3'), {
    args: ['-c:a', 'copy'],
    modeLabel: 'stream-copy',
  });
  assert.deepEqual(resolveMp4AudioEncodeArgs('original', 'aac'), {
    args: ['-c:a', 'copy'],
    modeLabel: 'stream-copy',
  });
  assert.deepEqual(resolveMp4AudioEncodeArgs('original', 'flac'), {
    args: ['-c:a', 'copy', '-strict', '-2'],
    modeLabel: 'stream-copy',
  });

  // Uncompressed WAV / PCM uses bit-exact lossless ALAC inside MP4
  assert.deepEqual(resolveMp4AudioEncodeArgs('original', 'pcm_s16le'), {
    args: ['-c:a', 'alac'],
    modeLabel: 'lossless-alac',
  });

  // High-compatibility AAC 320 kbps mode
  assert.deepEqual(resolveMp4AudioEncodeArgs('aac-320', 'pcm_s16le'), {
    args: ['-c:a', 'aac', '-b:a', '320k'],
    modeLabel: 'aac-320',
  });
});

test('buildHevcFfmpegArgs builds valid libx265 hvc1 MP4 args with optional audio mapping', () => {
  const args = buildHevcFfmpegArgs({
    inputPath: '/tmp/in.webm',
    outputPath: '/tmp/out.mp4',
    width: 1920,
    height: 1080,
    fps: 60,
    audioQuality: 'aac-320',
  });

  assert.equal(HEVC_EXPORT_SPEC.codecTag, 'hvc1');
  assert.ok(args.includes('libx265'));
  assert.ok(args.includes('hvc1'));
  assert.ok(args.includes('yuv420p'));
  assert.ok(args.includes('aac'));
  assert.ok(args.includes('320k'));
  assert.ok(args.includes('60'));
  assert.ok(args.includes('+faststart'));
  assert.ok(args.includes('0:a?'));
  assert.ok(args.includes('scale=1920:1080:flags=lanczos'));
  assert.equal(args[args.length - 1], '/tmp/out.mp4');
});

test('buildHevcMjpegFfmpegArgs supports 60fps, GPU NVENC encoder without invalid -hwaccel MJPEG flags, and original lossless ALAC audio', () => {
  const args = buildHevcMjpegFfmpegArgs({
    framesPath: '/tmp/frames.mjpeg',
    audioPath: '/tmp/song.wav',
    outputPath: '/tmp/out.mp4',
    width: 1920,
    height: 1080,
    fps: 60,
    clipStartSec: 4.5,
    clipDurationSec: 3,
    audioQuality: 'original',
    sourceAudioCodec: 'pcm_s16le',
    gpuBackend: 'nvenc',
    skipScale: true,
  });

  assert.equal(getEncoderNameForBackend('nvenc'), 'hevc_nvenc');
  assert.equal(args.includes('-hwaccel'), false);
  assert.equal(args.includes('-vf'), false);
  assert.ok(args.includes('mjpeg'));
  assert.ok(args.includes('-ss'));
  assert.ok(args.includes('4.500'));
  assert.ok(args.includes('-t'));
  assert.ok(args.includes('3.000'));
  assert.ok(args.includes('-threads'));
  assert.ok(args.includes('1:a:0'));
  assert.equal(args.includes('1:a:0?'), false);
  assert.ok(args.includes('hevc_nvenc'));
  assert.ok(args.includes('hvc1'));
  assert.ok(args.includes('alac'));
  assert.ok(args.includes('60'));
  assert.ok(args.includes('-shortest'));
  assert.equal(args[args.length - 1], '/tmp/out.mp4');
});

test('buildHevcMjpegFfmpegArgs supports legacy nvenc fast preset fallback', () => {
  const args = buildHevcMjpegFfmpegArgs({
    framesPath: '/tmp/frames.mjpeg',
    outputPath: '/tmp/out.mp4',
    width: 1920,
    height: 1080,
    gpuBackend: 'nvenc',
    nvencPreset: 'fast',
  });

  assert.ok(args.includes('fast'));
  assert.equal(args.includes('-tune'), false);
});

test('buildBitstreamRemuxFfmpegArgs uses cross-version -r +genpts + extract_extradata=remove=1 (no setts) for HEVC and H.264', () => {
  const hevcArgs = buildBitstreamRemuxFfmpegArgs({
    bitstreamPath: '/tmp/video.h265',
    codec: 'hevc',
    audioPath: '/tmp/song.mp3',
    outputPath: '/tmp/out.mp4',
    fps: 60,
    clipStartSec: 12,
    clipDurationSec: 8,
    audioQuality: 'original',
    sourceAudioCodec: 'mp3',
  });

  assert.ok(hevcArgs.includes('-fflags'));
  assert.ok(hevcArgs.includes('+genpts'));
  assert.ok(hevcArgs.includes('-r'));
  assert.ok(hevcArgs.includes('60'));
  assert.ok(hevcArgs.includes('hevc'));
  assert.ok(hevcArgs.includes('copy'));
  assert.ok(hevcArgs.includes('extract_extradata=remove=1'));
  assert.ok(hevcArgs.includes('hvc1'));
  assert.ok(hevcArgs.includes('-video_track_timescale'));
  assert.ok(hevcArgs.includes('90000'));
  // Never emit hardcoded-tick setts (breaks by 13.3x on FFmpeg 6/7/8 1/1,200,000 raw demuxer TB)
  assert.equal(hevcArgs.some((arg) => arg.includes('setts=')), false);
  assert.ok(hevcArgs.includes('1:a:0'));
  assert.equal(hevcArgs.includes('1:a:0?'), false);
  // Explicit clipDurationSec avoids FFmpeg 6/7/8 -shortest audio truncation on raw streams
  assert.equal(hevcArgs.includes('-shortest'), false);
  assert.ok(hevcArgs.includes('-ss'));
  assert.ok(hevcArgs.includes('12.000'));
  assert.ok(hevcArgs.includes('+faststart'));

  // When stripInBandHeaders is disabled on HEVC fallback, emit spec-compliant hev1 tag
  const hevcKeepHeaders = buildBitstreamRemuxFfmpegArgs({
    bitstreamPath: '/tmp/video.h265',
    codec: 'hevc',
    outputPath: '/tmp/out-hev1.mp4',
    fps: 30,
    stripInBandHeaders: false,
  });
  assert.equal(hevcKeepHeaders.includes('extract_extradata=remove=1'), false);
  assert.ok(hevcKeepHeaders.includes('hev1'));
  assert.equal(hevcKeepHeaders.includes('hvc1'), false);

  const h264Args = buildBitstreamRemuxFfmpegArgs({
    bitstreamPath: '/tmp/video.h264',
    codec: 'h264',
    audioPath: '/tmp/song.wav',
    outputPath: '/tmp/out2.mp4',
    fps: 30,
    audioQuality: 'original',
    sourceAudioCodec: 'pcm_s16le',
  });

  assert.ok(h264Args.includes('h264'));
  assert.ok(h264Args.includes('copy'));
  assert.ok(h264Args.includes('extract_extradata=remove=1'));
  assert.equal(h264Args.some((arg) => arg.includes('setts=')), false);
  assert.equal(h264Args.includes('hvc1'), false);
  assert.ok(h264Args.includes('alac'));
  assert.ok(h264Args.includes('-shortest'));

  const wrapArgs = buildBitstreamVideoWrapArgs({
    bitstreamPath: '/tmp/video.h265',
    codec: 'hevc',
    outputPath: '/tmp/wrap.mp4',
    fps: 60,
  });
  assert.ok(wrapArgs.includes('-r'));
  assert.ok(wrapArgs.includes('extract_extradata=remove=1'));
  assert.ok(wrapArgs.includes('hvc1'));
  assert.ok(wrapArgs.includes('90000'));
  assert.ok(wrapArgs.includes('-an'));

  const wrapKeepHeaders = buildBitstreamVideoWrapArgs({
    bitstreamPath: '/tmp/video.h265',
    codec: 'hevc',
    outputPath: '/tmp/wrap-hev1.mp4',
    fps: 30,
    stripInBandHeaders: false,
  });
  assert.equal(wrapKeepHeaders.includes('extract_extradata=remove=1'), false);
  assert.ok(wrapKeepHeaders.includes('hev1'));

  const muxArgs = buildContainerAudioMuxArgs({
    videoContainerPath: '/tmp/wrap.mp4',
    codec: 'hevc',
    audioPath: '/tmp/song.wav',
    outputPath: '/tmp/final.mp4',
    clipStartSec: 2,
    clipDurationSec: 5,
    forceUniversalAac: true,
    hevcTag: 'hev1',
  });
  assert.ok(muxArgs.includes('1:a:0'));
  assert.ok(muxArgs.includes('hev1'));
  assert.ok(muxArgs.includes('aac'));
  assert.ok(muxArgs.includes('48000'));
  assert.ok(muxArgs.includes('+faststart'));

  const mkvArgs = buildBitstreamRemuxFfmpegArgs({
    bitstreamPath: '/tmp/video.h265',
    codec: 'hevc',
    outputPath: '/tmp/out.mkv',
    fps: 60,
    videoFormat: 'mkv-hevc',
    includeAudio: false,
  });
  assert.ok(mkvArgs.includes('copy'));
  assert.ok(mkvArgs.includes('extract_extradata=remove=1'));
  assert.equal(mkvArgs.includes('-tag:v'), false, 'MKV container must not set MP4 hvc1 tag');
  assert.equal(mkvArgs.includes('-movflags'), false, 'MKV container must not pass -movflags');
  assert.equal(mkvArgs.includes('-video_track_timescale'), false);

  const tsArgs = buildBitstreamRemuxFfmpegArgs({
    bitstreamPath: '/tmp/video.h264',
    codec: 'h264',
    outputPath: '/tmp/out.ts',
    fps: 60,
    videoFormat: 'ts-mpeg',
    includeAudio: false,
  });
  assert.ok(tsArgs.includes('copy'));
  assert.equal(tsArgs.includes('extract_extradata=remove=1'), false, 'MPEG-TS requires in-band parameter sets');
  assert.equal(tsArgs.includes('-movflags'), false);
  const tsFmtIdx = tsArgs.lastIndexOf('-f');
  assert.ok(tsFmtIdx >= 0 && tsArgs[tsFmtIdx + 1] === 'mpegts');
});

test('evaluateExportedMediaHealth catches 2-second frozen vertical videos, stretched timestamps, dropped frames, and audio truncation', () => {
  // Healthy 60-second vertical clip @ 30fps
  const healthy = evaluateExportedMediaHealth(
    {
      probeAvailable: true,
      hasVideo: true,
      videoDurationSec: 60.0,
      videoFrames: 1800,
      hasAudio: true,
      audioCodec: 'aac',
      audioDurationSec: 60.02,
      audioFrames: 2813,
    },
    { clipDurationSec: 60, fps: 30, includeAudio: true }
  );
  assert.equal(healthy.ok, true);
  assert.equal(healthy.videoOk, true);
  assert.equal(healthy.audioOk, true);

  // Exact reported bug: video stops at 2.25s while 60s audio keeps playing
  const truncated2s = evaluateExportedMediaHealth(
    {
      probeAvailable: true,
      hasVideo: true,
      videoDurationSec: 2.25,
      videoFrames: 68,
      hasAudio: true,
      audioCodec: 'aac',
      audioDurationSec: 60.0,
      audioFrames: 2812,
    },
    { clipDurationSec: 60, fps: 30, includeAudio: true }
  );
  assert.equal(truncated2s.ok, false);
  assert.equal(truncated2s.videoOk, false);
  assert.equal(truncated2s.audioOk, true);
  assert.ok(truncated2s.reason?.includes('video-duration-truncated'));

  // Timestamp-scale bug: 6s clip stretched to 79.6s (13.3x)
  const stretched = evaluateExportedMediaHealth(
    {
      probeAvailable: true,
      hasVideo: true,
      videoDurationSec: 79.6,
      videoFrames: 180,
      hasAudio: true,
      audioCodec: 'aac',
      audioDurationSec: 6.0,
      audioFrames: 281,
    },
    { clipDurationSec: 6, fps: 30, includeAudio: true }
  );
  assert.equal(stretched.ok, false);
  assert.equal(stretched.videoOk, false);
  assert.ok(stretched.reason?.includes('video-duration-stretched'));

  // Frame-count drop despite valid container duration (e.g. only 60 frames in a 60s clip)
  const droppedFrames = evaluateExportedMediaHealth(
    {
      probeAvailable: true,
      hasVideo: true,
      videoDurationSec: 60.0,
      videoFrames: 60,
      hasAudio: true,
      audioCodec: 'aac',
      audioDurationSec: 60.0,
      audioFrames: 2812,
    },
    { clipDurationSec: 60, fps: 30, includeAudio: true }
  );
  assert.equal(droppedFrames.ok, false);
  assert.equal(droppedFrames.videoOk, false);
  assert.ok(droppedFrames.reason?.includes('video-frames-truncated'));

  // Truncated audio when audio requested
  const shortAudio = evaluateExportedMediaHealth(
    {
      probeAvailable: true,
      hasVideo: true,
      videoDurationSec: 60.0,
      videoFrames: 1800,
      hasAudio: true,
      audioCodec: 'aac',
      audioDurationSec: 10.0,
      audioFrames: 468,
    },
    { clipDurationSec: 60, fps: 30, includeAudio: true }
  );
  assert.equal(shortAudio.ok, false);
  assert.equal(shortAudio.videoOk, true);
  assert.equal(shortAudio.audioOk, false);
  assert.ok(shortAudio.reason?.includes('audio-duration-truncated'));

  // Video-only mode passes cleanly without audio
  const videoOnly = evaluateExportedMediaHealth(
    {
      probeAvailable: true,
      hasVideo: true,
      videoDurationSec: 30.0,
      videoFrames: 900,
      hasAudio: false,
      audioCodec: null,
      audioDurationSec: 0,
      audioFrames: 0,
    },
    { clipDurationSec: 30, fps: 30, includeAudio: false }
  );
  assert.equal(videoOnly.ok, true);
});

test('pickCaptureMimeType prefers high-quality supported WebM/MP4 recorder formats', () => {
  assert.equal(
    pickCaptureMimeType((m) => m === 'video/webm;codecs=vp8,opus'),
    'video/webm;codecs=vp8,opus'
  );
  assert.equal(
    pickCaptureMimeType(() => false),
    ''
  );
});

test('buildHevcMjpegFfmpegArgs supports RTX NVENC p4-hq with 32 surfaces and CUDA AQ lookahead', () => {
  const args = buildHevcMjpegFfmpegArgs({
    framesPath: '/tmp/frames.mjpeg',
    outputPath: '/tmp/out.mp4',
    width: 3840,
    height: 2160,
    fps: 60,
    gpuBackend: 'nvenc',
    nvencPreset: 'p4-hq',
  });

  assert.ok(args.includes('hevc_nvenc'));
  assert.ok(args.includes('p4'));
  assert.ok(args.includes('-surfaces'));
  assert.ok(args.includes('32'));
  assert.ok(args.includes('-rc-lookahead'));
  assert.ok(args.includes('16'));
  assert.ok(args.includes('-spatial-aq'));
  assert.ok(args.includes('-temporal-aq'));
});

test('export media upload limit is configured for 1 TB (1,048,576 MB)', () => {
  assert.equal(EXPORT_MAX_UPLOAD_GB, 1024);
  assert.equal(EXPORT_MAX_UPLOAD_MB, 1_048_576);
  assert.equal(EXPORT_MAX_UPLOAD_BYTES, 1_099_511_627_776);
});

test('formatExportFileSize formats KB, MB, and GB cleanly', () => {
  assert.equal(formatExportFileSize(512_000), '500 KB');
  assert.equal(formatExportFileSize(2_621_440), '2.5 MB');
  assert.equal(formatExportFileSize(2_684_354_560), '2.50 GB');
  assert.equal(formatExportFileSize(107_374_182_400), '100.0 GB');
  assert.equal(formatExportFileSize(0), '0 KB');
});

test('buildHevcMjpegFfmpegArgs emits BT.709 color tags, full-to-TV normalization, video-only -an, and multi-format codecs', () => {
  const mjpegNormalized = buildHevcMjpegFfmpegArgs({
    framesPath: '/tmp/frames.mjpeg',
    audioPath: '/tmp/song.mp3',
    outputPath: '/tmp/out.mp4',
    width: 1920,
    height: 1080,
    gpuBackend: 'nvenc',
    skipScale: true,
    normalizeColorRange: true,
    videoFormat: 'mp4-h264',
    audioFilter: 'volume=3.00dB',
    sourceAudioCodec: 'mp3',
  });

  assert.ok(mjpegNormalized.includes('-colorspace'));
  assert.ok(mjpegNormalized.includes('bt709'));
  assert.ok(
    mjpegNormalized.includes(
      'scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=fast_bilinear'
    )
  );
  assert.ok(mjpegNormalized.includes('h264_nvenc'));
  assert.ok(mjpegNormalized.includes('-af'));
  assert.ok(mjpegNormalized.includes('volume=3.00dB'));
  // Active audio mastering filter disables -c:a copy and uses ALAC lossless
  assert.equal(mjpegNormalized.includes('copy'), false);
  assert.ok(mjpegNormalized.includes('alac'));

  const videoOnly = buildHevcMjpegFfmpegArgs({
    framesPath: '/tmp/frames.mjpeg',
    audioPath: '/tmp/song.mp3',
    outputPath: '/tmp/video-only.webm',
    width: 1280,
    height: 720,
    videoFormat: 'webm-vp9',
    includeAudio: false,
  });

  assert.ok(videoOnly.includes('libvpx-vp9'));
  assert.ok(videoOnly.includes('-an'));
  assert.equal(videoOnly.includes('+faststart'), false);

  const movStudio = buildHevcMjpegFfmpegArgs({
    framesPath: '/tmp/frames.mjpeg',
    audioPath: '/tmp/song.wav',
    outputPath: '/tmp/master.mov',
    width: 1920,
    height: 1080,
    videoFormat: 'mov-studio',
    gpuBackend: 'cpu',
  });
  assert.ok(movStudio.includes('libx264'));
  assert.ok(movStudio.includes('pcm_s24le'));
  assert.ok(movStudio.includes('30000k'));
  assert.ok(movStudio.includes('nal-hrd=cbr'));
});

test('buildHevcMjpegFfmpegArgs enforces strict CBR target bitrates (30M FHD / 40M 2K / 50M 4K) identically for horizontal and vertical', () => {
  // Full HD 9:16 vertical -> 30000k CBR NVENC
  const verticalFhdNvenc = buildHevcMjpegFfmpegArgs({
    framesPath: '/tmp/frames.mjpeg',
    outputPath: '/tmp/fhd-9x16.mp4',
    width: 1080,
    height: 1920,
    gpuBackend: 'nvenc',
  });
  assert.ok(verticalFhdNvenc.includes('-rc'));
  assert.ok(verticalFhdNvenc.includes('cbr'));
  assert.ok(verticalFhdNvenc.includes('-b:v'));
  assert.ok(verticalFhdNvenc.includes('30000k'));
  assert.ok(verticalFhdNvenc.includes('-minrate'));
  assert.ok(verticalFhdNvenc.includes('-maxrate'));
  assert.ok(verticalFhdNvenc.includes('-bufsize'));
  assert.equal(verticalFhdNvenc.includes('-cq'), false);

  // 2K 9:16 vertical -> 40000k CBR libx265
  const vertical2kCpu = buildHevcMjpegFfmpegArgs({
    framesPath: '/tmp/frames.mjpeg',
    outputPath: '/tmp/2k-9x16.mp4',
    width: 1440,
    height: 2560,
    gpuBackend: 'cpu',
  });
  assert.ok(vertical2kCpu.includes('40000k'));
  assert.ok(
    vertical2kCpu.some((arg) => arg.includes('vbv-maxrate=40000:vbv-bufsize=40000:strict-cbr=1'))
  );

  // 4K 16:9 horizontal & 4K 9:16 vertical -> identical 50000k CBR
  const landscape4k = buildHevcMjpegFfmpegArgs({
    framesPath: '/tmp/frames.mjpeg',
    outputPath: '/tmp/4k-16x9.mp4',
    width: 3840,
    height: 2160,
    gpuBackend: 'nvenc',
    nvencPreset: 'p4-hq',
  });
  const vertical4k = buildHevcMjpegFfmpegArgs({
    framesPath: '/tmp/frames.mjpeg',
    outputPath: '/tmp/4k-9x16.mp4',
    width: 2160,
    height: 3840,
    gpuBackend: 'nvenc',
    nvencPreset: 'p4-hq',
  });
  assert.ok(landscape4k.includes('50000k'));
  assert.ok(vertical4k.includes('50000k'));
  assert.ok(landscape4k.includes('cbr'));
  assert.ok(vertical4k.includes('cbr'));
});


