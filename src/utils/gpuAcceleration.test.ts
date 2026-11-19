import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTargetVideoBitrate,
  extractGpuAdapterName,
  getExportMjpegQuality,
  getExportRingBufferSize,
  getRecommendedGpuWorkerCount,
  isLikelyHardwareWebGl,
  planParallelGpuExportSegments,
  probeClientWebCodecsEncoder,
  selectExportGpuPipelineMode,
} from './gpuAcceleration';

test('extractGpuAdapterName cleanly parses RTX 4060 Ti and ignores driver boilerplate', () => {
  const winRtx =
    'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Ti (0x00002803) Direct3D11 vs_5_0 ps_5_0, D3D11)';
  assert.equal(extractGpuAdapterName(winRtx), 'NVIDIA GeForce RTX 4060 Ti');
  assert.equal(isLikelyHardwareWebGl(winRtx), true);

  const swiftShader =
    'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)';
  assert.equal(isLikelyHardwareWebGl(swiftShader), false);
  assert.equal(isLikelyHardwareWebGl(null), false);
});

test('computeTargetVideoBitrate scales with resolution, fps, and codec', () => {
  const hd30 = computeTargetVideoBitrate(1280, 720, 30, 'hevc');
  const fhd60 = computeTargetVideoBitrate(1920, 1080, 60, 'hevc');
  const uhd60H264 = computeTargetVideoBitrate(3840, 2160, 60, 'h264');

  assert.ok(hd30 >= 4_000_000);
  assert.ok(fhd60 > hd30);
  assert.ok(uhd60H264 <= 55_000_000);
  assert.ok(uhd60H264 > fhd60);
});

test('probeClientWebCodecsEncoder prefers hardware HEVC first, then hardware H.264 Annex-B', async () => {
  const probedHevc = await probeClientWebCodecsEncoder({
    width: 1920,
    height: 1080,
    fps: 60,
    preferHevc: true,
    isHardwareGpu: true,
    checkSupported: async (cfg) => ({
      supported: typeof cfg.codec === 'string' && cfg.codec.startsWith('hev1.'),
    }),
  });
  assert.ok(probedHevc);
  assert.equal(probedHevc.codec, 'hevc');
  assert.equal(probedHevc.config.hardwareAcceleration, 'prefer-hardware');

  const probedH264Fallback = await probeClientWebCodecsEncoder({
    width: 1920,
    height: 1080,
    fps: 60,
    preferHevc: true,
    isHardwareGpu: true,
    checkSupported: async (cfg) => ({
      supported: typeof cfg.codec === 'string' && cfg.codec.startsWith('avc1.'),
    }),
  });
  assert.ok(probedH264Fallback);
  assert.equal(probedH264Fallback.codec, 'h264');
  assert.deepEqual(probedH264Fallback.config.avc, { format: 'annexb' });

  const unsupported = await probeClientWebCodecsEncoder({
    width: 1920,
    height: 1080,
    fps: 30,
    isHardwareGpu: true,
    checkSupported: async () => ({ supported: false }),
  });
  assert.equal(unsupported, null);
});

test('planParallelGpuExportSegments splits multi-second exports across parallel GPU workers cleanly', () => {
  assert.equal(getRecommendedGpuWorkerCount(16), 4);
  assert.equal(getRecommendedGpuWorkerCount(4), 2);

  // 10s @ 60fps = 600 frames across 4 workers -> 4 contiguous 150-frame segments
  const segments = planParallelGpuExportSegments(600, 60, 4);
  assert.equal(segments.length, 4);
  assert.equal(segments[0].startFrame, 0);
  assert.equal(segments[3].endFrame, 600);
  const sum = segments.reduce((acc, s) => acc + s.frameCount, 0);
  assert.equal(sum, 600);
  for (let i = 1; i < segments.length; i++) {
    assert.equal(segments[i].startFrame, segments[i - 1].endFrame);
  }

  // Very short 1s @ 30fps clip stays on 1 worker to avoid startup overhead
  const shortSegments = planParallelGpuExportSegments(30, 30, 4);
  assert.equal(shortSegments.length, 1);
  assert.equal(shortSegments[0].frameCount, 30);
});

test('selectExportGpuPipelineMode routes between parallel WebCodecs, Server NVENC, and CPU cleanly', () => {
  assert.equal(
    selectExportGpuPipelineMode({
      gpuAccelerated: false,
      hasWebCodecs: true,
      serverBackend: 'nvenc',
      preference: 'auto',
    }),
    'cpu'
  );

  assert.equal(
    selectExportGpuPipelineMode({
      gpuAccelerated: true,
      hasWebCodecs: true,
      serverBackend: 'nvenc',
      preference: 'auto',
    }),
    'webcodecs-parallel'
  );

  assert.equal(
    selectExportGpuPipelineMode({
      gpuAccelerated: true,
      hasWebCodecs: true,
      serverBackend: 'nvenc',
      preference: 'server-nvenc',
    }),
    'server-gpu-parallel'
  );

  assert.equal(
    selectExportGpuPipelineMode({
      gpuAccelerated: true,
      hasWebCodecs: false,
      serverBackend: 'nvenc',
      preference: 'auto',
    }),
    'server-gpu-parallel'
  );
});

test('probeClientWebCodecsEncoder succeeds at 4K 16:9 60fps with Level 5.2 profiles, realtime mode, and CBR/bitrate fallback', async () => {
  // Simulate Windows MFT NVENC at 3840x2160 @ 60fps that rejects L5.1 and variable bitrateMode
  // and requires L5.2 (avc1.640034) + constant bitrateMode + <= 30 Mbps.
  const probed4k = await probeClientWebCodecsEncoder({
    width: 3840,
    height: 2160,
    fps: 60,
    preferHevc: true,
    isHardwareGpu: true,
    checkSupported: async (cfg) => ({
      supported:
        cfg.codec === 'avc1.640034' &&
        cfg.bitrateMode === 'constant' &&
        typeof cfg.bitrate === 'number' &&
        cfg.bitrate <= 30_000_000,
    }),
  });
  assert.ok(probed4k);
  assert.equal(probed4k.codec, 'h264');
  assert.equal(probed4k.codecString, 'avc1.640034');
  assert.equal(probed4k.config.latencyMode, 'realtime');
  assert.equal(probed4k.config.bitrateMode, 'constant');
  assert.equal(probed4k.bitrate, 28_000_000);

  // Verify HEVC L5.2 realtime is preferred when supported at 4K 60fps
  const probed4kHevc = await probeClientWebCodecsEncoder({
    width: 3840,
    height: 2160,
    fps: 60,
    preferHevc: true,
    isHardwareGpu: true,
    checkSupported: async (cfg) => ({
      supported: cfg.codec === 'hev1.1.6.L156.B0',
    }),
  });
  assert.ok(probed4kHevc);
  assert.equal(probed4kHevc.codec, 'hevc');
  assert.equal(probed4kHevc.config.latencyMode, 'realtime');
});

test('getExportRingBufferSize and getExportMjpegQuality tune 4K VRAM & transfer without changing 1080p', () => {
  assert.equal(getExportRingBufferSize(1080, 1920, 'webcodecs'), 4);
  assert.equal(getExportRingBufferSize(3840, 2160, 'webcodecs'), 2);
  assert.equal(getExportRingBufferSize(3840, 2160, 'mjpeg'), 3);
  assert.equal(getExportMjpegQuality(1080, 1920), 0.92);
  assert.equal(getExportMjpegQuality(3840, 2160), 0.88);
});

