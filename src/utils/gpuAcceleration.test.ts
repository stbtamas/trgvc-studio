import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTargetVideoBitrate,
  extractGpuAdapterName,
  isLikelyHardwareWebGl,
  probeClientWebCodecsEncoder,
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
