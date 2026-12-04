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
  stripAnnexBEosNalUnits,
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

test('computeTargetVideoBitrate returns exact CBR targets (15M HD / 30M FHD / 40M 2K / 50M 4K) for both horizontal and vertical', () => {
  assert.equal(computeTargetVideoBitrate(1280, 720, 30, 'hevc'), 15_000_000);
  assert.equal(computeTargetVideoBitrate(1920, 1080, 60, 'hevc'), 30_000_000);
  assert.equal(computeTargetVideoBitrate(1080, 1920, 30, 'hevc'), 30_000_000);
  assert.equal(computeTargetVideoBitrate(2560, 1440, 30, 'hevc'), 40_000_000);
  assert.equal(computeTargetVideoBitrate(1440, 2560, 60, 'h264'), 40_000_000);
  assert.equal(computeTargetVideoBitrate(3840, 2160, 60, 'h264'), 50_000_000);
  assert.equal(computeTargetVideoBitrate(2160, 3840, 30, 'hevc'), 50_000_000);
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

test('probeClientWebCodecsEncoder prefers constant bitrate (CBR) at full 50M 4K before fallback bitrates', async () => {
  // Full 50 Mbps CBR HEVC L5.2 should be chosen first when supported at 4K 60fps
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
  assert.equal(probed4kHevc.bitrate, 50_000_000);
  assert.equal(probed4kHevc.config.bitrateMode, 'constant');
  assert.equal(probed4kHevc.config.latencyMode, 'realtime');

  // If HEVC rejects 50M but H.264 L5.2 accepts 50M CBR, prefer full 50M CBR H.264 before dropping bitrate
  const probed4kFullH264 = await probeClientWebCodecsEncoder({
    width: 3840,
    height: 2160,
    fps: 60,
    preferHevc: true,
    isHardwareGpu: true,
    checkSupported: async (cfg) => ({
      supported: cfg.codec === 'avc1.640034' && cfg.bitrateMode === 'constant',
    }),
  });
  assert.ok(probed4kFullH264);
  assert.equal(probed4kFullH264.codec, 'h264');
  assert.equal(probed4kFullH264.bitrate, 50_000_000);
  assert.equal(probed4kFullH264.config.bitrateMode, 'constant');

  // Graceful fallback if an older driver caps 4K MFT bitrate <= 30 Mbps
  const probed4kCapped = await probeClientWebCodecsEncoder({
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
  assert.ok(probed4kCapped);
  assert.equal(probed4kCapped.codec, 'h264');
  assert.equal(probed4kCapped.bitrate, 28_000_000);
  assert.equal(probed4kCapped.config.bitrateMode, 'constant');
});

test('probeClientWebCodecsEncoder falls back to driver-default latencyMode when realtime and quality are rejected', async () => {
  const probedDefaultLatency = await probeClientWebCodecsEncoder({
    width: 3840,
    height: 2160,
    fps: 60,
    preferHevc: true,
    isHardwareGpu: true,
    checkSupported: async (cfg) => ({
      supported: cfg.codec === 'hvc1.1.6.L153.B0' && cfg.latencyMode === undefined,
    }),
  });
  assert.ok(probedDefaultLatency);
  assert.equal(probedDefaultLatency.codec, 'hevc');
  assert.equal(probedDefaultLatency.config.latencyMode, undefined);
});

test('getExportRingBufferSize and getExportMjpegQuality tune 4K VRAM ring and 4:2:0 JPEG quality cleanly', () => {
  assert.equal(getExportRingBufferSize(1080, 1920, 'webcodecs'), 2);
  assert.equal(getExportRingBufferSize(3840, 2160, 'webcodecs'), 1);
  assert.equal(getExportRingBufferSize(3840, 2160, 'mjpeg'), 1);
  assert.equal(getExportRingBufferSize(1920, 1080, 'mjpeg'), 2);
  assert.equal(getExportMjpegQuality(1080, 1920), 0.94);
  assert.equal(getExportMjpegQuality(2560, 1440), 0.91);
  assert.equal(getExportMjpegQuality(3840, 2160), 0.88);
  assert.equal(getExportMjpegQuality(3840, 2160, 'max-gpu'), 0.8);
  assert.equal(getExportMjpegQuality(2560, 1440, 'max-gpu'), 0.85);
  assert.equal(getExportMjpegQuality(1920, 1080, 'max-gpu'), 0.9);
});

test('stripAnnexBEosNalUnits removes H.264 EOS/EOB (10/11) and HEVC EOS/EOB (36/37) NAL units while keeping video NALs intact', () => {
  // H.264: 4-byte SPS (0x67 -> type 7), 3-byte IDR (0x65 -> type 5), 4-byte EOS (0x0A -> type 10), 3-byte EOB (0x0B -> type 11)
  const h264WithEos = new Uint8Array([
    0x00, 0x00, 0x00, 0x01, 0x67, 0x42, 0x00,
    0x00, 0x00, 0x01, 0x65, 0x88, 0x84,
    0x00, 0x00, 0x00, 0x01, 0x0a,
    0x00, 0x00, 0x01, 0x0b,
  ]);
  const h264Clean = stripAnnexBEosNalUnits(h264WithEos, 'h264');
  assert.deepEqual(
    Array.from(h264Clean),
    [0x00, 0x00, 0x00, 0x01, 0x67, 0x42, 0x00, 0x00, 0x00, 0x01, 0x65, 0x88, 0x84]
  );

  // HEVC: 4-byte VPS (type 32 -> 0x40 0x01), 4-byte IDR_W_RADL (type 19 -> 0x26 0x01),
  // 4-byte EOS_NUT (type 36 -> 0x48 0x01), 3-byte EOB_NUT (type 37 -> 0x4A 0x01), 3-byte TRAIL_R (type 1 -> 0x02 0x01)
  const hevcWithEos = new Uint8Array([
    0x00, 0x00, 0x00, 0x01, 0x40, 0x01, 0xaa,
    0x00, 0x00, 0x00, 0x01, 0x26, 0x01, 0xbb,
    0x00, 0x00, 0x00, 0x01, 0x48, 0x01,
    0x00, 0x00, 0x01, 0x4a, 0x01,
    0x00, 0x00, 0x01, 0x02, 0x01, 0xcc,
  ]);
  const hevcClean = stripAnnexBEosNalUnits(hevcWithEos, 'hevc');
  assert.deepEqual(Array.from(hevcClean), [
    0x00, 0x00, 0x00, 0x01, 0x40, 0x01, 0xaa,
    0x00, 0x00, 0x00, 0x01, 0x26, 0x01, 0xbb,
    0x00, 0x00, 0x01, 0x02, 0x01, 0xcc,
  ]);

  // Fast-path: stream without EOS/EOB NAL units returns byte-for-byte unchanged
  const cleanOnly = new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x26, 0x01, 0x11, 0x22]);
  assert.deepEqual(Array.from(stripAnnexBEosNalUnits(cleanOnly, 'hevc')), Array.from(cleanOnly));
});


