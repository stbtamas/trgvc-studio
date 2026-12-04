import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStreamConcatMuxFfmpegArgs,
  buildStreamSegmentFfmpegArgs,
  escapeFfmpegConcatPath,
  getMaxConcurrentLiveServerEncoders,
  getRecommendedStreamingWorkerCount,
  getStreamChunkFrameCount,
  isValidStreamSessionId,
} from './streamingExport';

test('isValidStreamSessionId accepts strict UUIDs and rejects path traversal or arbitrary strings', () => {
  assert.equal(isValidStreamSessionId('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isValidStreamSessionId('A1B2C3D4-E5F6-4789-ABCD-0123456789EF'), true);
  assert.equal(isValidStreamSessionId('../etc/passwd'), false);
  assert.equal(isValidStreamSessionId('not-a-uuid'), false);
  assert.equal(isValidStreamSessionId('550e8400-e29b-41d4-a716-446655440000/../../x'), false);
  assert.equal(isValidStreamSessionId(''), false);
  assert.equal(isValidStreamSessionId(null), false);
});

test('getStreamChunkFrameCount keeps per-worker chunk RAM bounded across 4K, 2K, FHD, and WebCodecs', () => {
  assert.equal(getStreamChunkFrameCount(3840, 2160, 'mjpeg'), 10);
  assert.equal(getStreamChunkFrameCount(2160, 3840, 'mjpeg'), 10);
  assert.equal(getStreamChunkFrameCount(2560, 1440, 'mjpeg'), 16);
  assert.equal(getStreamChunkFrameCount(1920, 1080, 'mjpeg'), 24);
  assert.equal(getStreamChunkFrameCount(1280, 720, 'mjpeg'), 24);
  assert.equal(getStreamChunkFrameCount(3840, 2160, 'webcodecs'), 45);
});

test('getRecommendedStreamingWorkerCount enforces VRAM-safe caps at 4K, 2K, 1080p, and WebCodecs', () => {
  assert.equal(getRecommendedStreamingWorkerCount(16, 3840, 2160, 'mjpeg'), 2);
  assert.equal(getRecommendedStreamingWorkerCount(12, 3840, 2160, 'mjpeg'), 2);
  assert.equal(getRecommendedStreamingWorkerCount(8, 3840, 2160, 'mjpeg'), 2);
  assert.equal(getRecommendedStreamingWorkerCount(16, 1920, 1080, 'mjpeg'), 3);
  assert.equal(getRecommendedStreamingWorkerCount(16, 3840, 2160, 'webcodecs'), 1);
  assert.equal(getRecommendedStreamingWorkerCount(16, 1920, 1080, 'webcodecs'), 2);
  assert.equal(getRecommendedStreamingWorkerCount(4, 3840, 2160, 'mjpeg'), 1);
});

test('getMaxConcurrentLiveServerEncoders caps parallel live server encoders safely per backend', () => {
  assert.equal(getMaxConcurrentLiveServerEncoders('nvenc', 6), 4);
  assert.equal(getMaxConcurrentLiveServerEncoders('nvenc', 2), 2);
  assert.equal(getMaxConcurrentLiveServerEncoders('amf', 6), 2);
  assert.equal(getMaxConcurrentLiveServerEncoders('qsv', 4), 2);
  assert.equal(getMaxConcurrentLiveServerEncoders('videotoolbox', 4), 2);
  assert.equal(getMaxConcurrentLiveServerEncoders('vaapi', 4), 2);
  assert.equal(getMaxConcurrentLiveServerEncoders('cpu', 6), 1);
});

test('escapeFfmpegConcatPath normalizes Windows backslashes and escapes single quotes safely', () => {
  assert.equal(
    escapeFfmpegConcatPath("C:\\Users\\O'Connor\\AppData\\Temp\\seg-0.mkv"),
    "C:/Users/O'\\''Connor/AppData/Temp/seg-0.mkv"
  );
});

test('buildStreamSegmentFfmpegArgs strips MP4 hvc1 tag for Matroska and trims VRAM surfaces in multi-session NVENC', () => {
  const args = buildStreamSegmentFfmpegArgs({
    inputPath: 'pipe:0',
    outputPath: '/tmp/seg-0.mkv',
    width: 3840,
    height: 2160,
    fps: 60,
    gpuBackend: 'nvenc',
    nvencPreset: 'p4-hq',
    videoFormat: 'mp4-hevc',
    multiSession: true,
  });

  assert.ok(args.includes('pipe:0'));
  assert.ok(args.includes('hevc_nvenc'));
  assert.ok(args.includes('matroska'));
  assert.ok(args.includes('-an'));
  assert.equal(args.includes('-tag:v'), false, 'Matroska intermediate should not set MP4 hvc1 tag');

  const surfacesIdx = args.indexOf('-surfaces');
  assert.ok(surfacesIdx >= 0 && args[surfacesIdx + 1] === '16', 'Multi-session NVENC should use 16 surfaces');
  const lookaheadIdx = args.indexOf('-rc-lookahead');
  assert.ok(lookaheadIdx >= 0 && args[lookaheadIdx + 1] === '8', 'Multi-session NVENC should use lookahead 8');
});

test('buildStreamConcatMuxFfmpegArgs uses lossless -c:v copy, applies hvc1 for mp4-hevc, and preserves audio mastering + faststart', () => {
  const args = buildStreamConcatMuxFfmpegArgs({
    concatListPath: '/tmp/concat.txt',
    audioPath: '/tmp/audio.wav',
    outputPath: '/tmp/out.mp4',
    clipStartSec: 10.5,
    clipDurationSec: 45,
    audioQuality: 'original',
    sourceAudioCodec: 'pcm_s16le',
    videoFormat: 'mp4-hevc',
    includeAudio: true,
    audioFilter: 'loudnorm=I=-14:TP=-1:LRA=11',
  });

  assert.ok(args.includes('concat'));
  const cvIdx = args.indexOf('-c:v');
  assert.ok(cvIdx >= 0 && args[cvIdx + 1] === 'copy');
  const tagIdx = args.indexOf('-tag:v');
  assert.ok(tagIdx >= 0 && args[tagIdx + 1] === 'hvc1');
  const afIdx = args.indexOf('-af');
  assert.ok(afIdx >= 0 && args[afIdx + 1] === 'loudnorm=I=-14:TP=-1:LRA=11');
  assert.ok(args.includes('-movflags'));
  assert.ok(args.includes('+faststart'));
  assert.ok(args.includes('-shortest'));

  const videoOnlyArgs = buildStreamConcatMuxFfmpegArgs({
    concatListPath: '/tmp/concat.txt',
    audioPath: null,
    outputPath: '/tmp/silent.mp4',
    videoFormat: 'mp4-h264',
    includeAudio: false,
  });
  assert.ok(videoOnlyArgs.includes('-an'));
  assert.equal(videoOnlyArgs.includes('-tag:v'), false);
});

test('buildStreamSegmentFfmpegArgs bounds NVENC surfaces/lookahead and CPU threads/x265 lookahead under Aggressive guard without lowering bitrate', () => {
  const nvencAgg = buildStreamSegmentFfmpegArgs({
    inputPath: 'pipe:0',
    outputPath: '/tmp/seg-agg.mkv',
    width: 3840,
    height: 2160,
    fps: 60,
    gpuBackend: 'nvenc',
    nvencPreset: 'p4-hq',
    videoFormat: 'mp4-hevc',
    guardSensitivity: 'aggressive',
  });
  assert.equal(nvencAgg[nvencAgg.indexOf('-surfaces') + 1], '12');
  assert.equal(nvencAgg[nvencAgg.indexOf('-rc-lookahead') + 1], '6');
  assert.equal(nvencAgg[nvencAgg.indexOf('-b:v') + 1], '50000k');
  assert.equal(nvencAgg[nvencAgg.indexOf('-max_muxing_queue_size') + 1], '256');

  const cpuAgg = buildStreamSegmentFfmpegArgs({
    inputPath: 'pipe:0',
    outputPath: '/tmp/seg-cpu-agg.mkv',
    width: 3840,
    height: 2160,
    fps: 60,
    gpuBackend: 'cpu',
    videoFormat: 'mp4-hevc',
    guardSensitivity: 'aggressive',
  });
  assert.equal(cpuAgg[cpuAgg.indexOf('-threads') + 1], '4');
  const x265Params = cpuAgg[cpuAgg.indexOf('-x265-params') + 1];
  assert.ok(x265Params.includes('rc-lookahead=8:frame-threads=2'));
  assert.equal(cpuAgg[cpuAgg.indexOf('-b:v') + 1], '50000k');
});

test('max-gpu utilization mode unlocks higher parallel GPU encoders, multi-threaded decode feeder, and deeper NVENC lookahead/surfaces', () => {
  assert.equal(getMaxConcurrentLiveServerEncoders('nvenc', 6, 'max-gpu'), 6);
  assert.equal(getMaxConcurrentLiveServerEncoders('nvenc', 8, 'max-gpu'), 8);
  assert.equal(getMaxConcurrentLiveServerEncoders('amf', 6, 'max-gpu'), 4);
  assert.equal(getMaxConcurrentLiveServerEncoders('qsv', 6, 'max-gpu'), 4);
  assert.equal(getMaxConcurrentLiveServerEncoders('cpu', 6, 'max-gpu'), 1);

  const nvencMax = buildStreamSegmentFfmpegArgs({
    inputPath: 'pipe:0',
    outputPath: '/tmp/seg-max.mkv',
    width: 3840,
    height: 2160,
    fps: 60,
    gpuBackend: 'nvenc',
    nvencPreset: 'p4-hq',
    videoFormat: 'mp4-hevc',
    guardSensitivity: 'standard',
    gpuUtilizationMode: 'max-gpu',
  });
  assert.equal(nvencMax[nvencMax.indexOf('-surfaces') + 1], '32');
  assert.equal(nvencMax[nvencMax.indexOf('-rc-lookahead') + 1], '16');
  assert.equal(nvencMax[nvencMax.indexOf('-filter_threads') + 1], '0');
  assert.equal(nvencMax[nvencMax.indexOf('-thread_queue_size') + 1], '1024');
  assert.equal(nvencMax[nvencMax.indexOf('-max_muxing_queue_size') + 1], '1024');
});

test('4K max-gpu live streaming unlocks up to 4 concurrent live NVENC pipes while balanced caps at 2 and bounds multi-session NVENC VRAM surfaces/lookahead', () => {
  // Max GPU unlocks up to 4 concurrent 4K NVENC pipes to saturate modern RTX dual-NVENC engines
  assert.equal(
    getMaxConcurrentLiveServerEncoders('nvenc', 4, 'max-gpu', { width: 3840, height: 2160 }),
    4
  );
  assert.equal(
    getMaxConcurrentLiveServerEncoders('nvenc', 6, 'max-gpu', { width: 3840, height: 2160 }),
    4
  );
  assert.equal(
    getMaxConcurrentLiveServerEncoders('nvenc', 4, 'balanced', { width: 3840, height: 2160 }),
    2
  );
  assert.equal(
    getMaxConcurrentLiveServerEncoders('nvenc', 1, 'max-gpu', { width: 3840, height: 2160 }),
    1
  );
  // 1080p still allows full parallel NVENC saturation
  assert.equal(
    getMaxConcurrentLiveServerEncoders('nvenc', 6, 'max-gpu', { width: 1920, height: 1080 }),
    6
  );
  assert.equal(
    getMaxConcurrentLiveServerEncoders('amf', 4, 'max-gpu', { width: 3840, height: 2160 }),
    2
  );
  assert.equal(
    getMaxConcurrentLiveServerEncoders('amf', 4, 'balanced', { width: 3840, height: 2160 }),
    1
  );

  // Multi-session 4K NVENC in max-gpu mode caps surfaces=16 & lookahead=8 to halve per-pipe VRAM
  const nvencMulti4k = buildStreamSegmentFfmpegArgs({
    inputPath: 'pipe:0',
    outputPath: '/tmp/seg-4k-multi.mkv',
    width: 3840,
    height: 2160,
    fps: 60,
    gpuBackend: 'nvenc',
    nvencPreset: 'p4-hq',
    videoFormat: 'mp4-hevc',
    guardSensitivity: 'standard',
    gpuUtilizationMode: 'max-gpu',
    multiSession: true,
  });
  assert.equal(nvencMulti4k[nvencMulti4k.indexOf('-surfaces') + 1], '16');
  assert.equal(nvencMulti4k[nvencMulti4k.indexOf('-rc-lookahead') + 1], '8');
});

test('buildStreamSegmentFfmpegArgs enables zero-copy CUDA mjpeg_cuvid + scale_cuda when probed on NVENC and falls back cleanly otherwise', () => {
  const cudaArgs = buildStreamSegmentFfmpegArgs({
    inputPath: 'pipe:0',
    outputPath: '/tmp/seg-cuda.mkv',
    width: 3840,
    height: 2160,
    fps: 60,
    gpuBackend: 'nvenc',
    nvencPreset: 'p4-hq',
    videoFormat: 'mp4-hevc',
    gpuUtilizationMode: 'max-gpu',
    cudaMjpegDecode: true,
  });

  assert.equal(cudaArgs[cudaArgs.indexOf('-hwaccel') + 1], 'cuda');
  assert.equal(cudaArgs[cudaArgs.indexOf('-hwaccel_output_format') + 1], 'cuda');
  assert.equal(cudaArgs[cudaArgs.indexOf('-vcodec') + 1], 'mjpeg_cuvid');
  assert.equal(cudaArgs[cudaArgs.indexOf('-vf') + 1], 'scale_cuda=format=nv12');
  assert.equal(cudaArgs.includes('-pix_fmt'), false, 'CUDA hwframe pipeline must not force CPU yuv420p download');
  assert.ok(cudaArgs.includes('hevc_nvenc'));

  const cpuArgs = buildStreamSegmentFfmpegArgs({
    inputPath: 'pipe:0',
    outputPath: '/tmp/seg-cpu.mkv',
    width: 3840,
    height: 2160,
    fps: 60,
    gpuBackend: 'cpu',
    videoFormat: 'mp4-hevc',
    cudaMjpegDecode: true,
  });
  assert.equal(cpuArgs.includes('mjpeg_cuvid'), false);
  assert.equal(cpuArgs[cpuArgs.indexOf('-vcodec') + 1], 'mjpeg');
});




