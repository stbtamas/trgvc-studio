import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHevcFfmpegArgs,
  buildHevcMjpegFfmpegArgs,
  buildMp4DownloadFilename,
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

test('buildHevcMjpegFfmpegArgs supports 60fps, GPU NVENC encoder, and original lossless ALAC audio', () => {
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
  });

  assert.equal(getEncoderNameForBackend('nvenc'), 'hevc_nvenc');
  assert.ok(args.includes('-hwaccel'));
  assert.ok(args.includes('mjpeg'));
  assert.ok(args.includes('-ss'));
  assert.ok(args.includes('4.500'));
  assert.ok(args.includes('-t'));
  assert.ok(args.includes('3.000'));
  assert.ok(args.includes('1:a:0?'));
  assert.ok(args.includes('hevc_nvenc'));
  assert.ok(args.includes('hvc1'));
  assert.ok(args.includes('alac'));
  assert.ok(args.includes('60'));
  assert.ok(args.includes('-shortest'));
  assert.equal(args[args.length - 1], '/tmp/out.mp4');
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

test('formatExportFileSize formats KB and MB cleanly', () => {
  assert.equal(formatExportFileSize(512_000), '500 KB');
  assert.equal(formatExportFileSize(2_621_440), '2.5 MB');
  assert.equal(formatExportFileSize(0), '0 KB');
});
