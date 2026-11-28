import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyHardwareOptimizationToConfig,
  evaluateSystemHardwareOptimization,
  isSoftwareWebglRenderer,
  type ClientHardwareSnapshot,
  type HostHardwareSnapshot,
} from './systemHardwareOptimizer';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';

const WORKSTATION_CLIENT: ClientHardwareSnapshot = {
  logicalCores: 16,
  deviceMemoryGb: 8, // Browsers cap navigator.deviceMemory at 8 GB
  devicePixelRatio: 2,
  webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Direct3D11 vs_5_0 ps_5_0)',
  webglVendor: 'Google Inc. (NVIDIA)',
  isSoftwareGpu: false,
  maxTextureSize: 16384,
  supportsOffscreenCanvas: true,
  supportsWebCodecs: true,
};

const WORKSTATION_HOST: HostHardwareSnapshot = {
  cpuCores: 16,
  cpuModel: 'AMD Ryzen 9 7950X',
  totalRamGb: 64,
  freeRamGb: 42.5,
  freeTempDiskGb: 420,
  gpuAvailable: true,
  gpuBackend: 'nvenc',
  gpuLabel: 'NVIDIA NVENC (Hardware)',
  platform: 'win32',
  arch: 'x64',
};

const BALANCED_CLIENT: ClientHardwareSnapshot = {
  logicalCores: 8,
  deviceMemoryGb: 8,
  devicePixelRatio: 1.5,
  webglRenderer: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)',
  webglVendor: 'Google Inc. (Intel)',
  isSoftwareGpu: false,
  maxTextureSize: 8192,
  supportsOffscreenCanvas: true,
  supportsWebCodecs: true,
};

const BALANCED_HOST: HostHardwareSnapshot = {
  cpuCores: 8,
  cpuModel: 'Intel Core i7-1260P',
  totalRamGb: 16,
  freeRamGb: 7.2,
  freeTempDiskGb: 85,
  gpuAvailable: false,
  gpuBackend: 'cpu',
  gpuLabel: 'CPU Software (libx264/libx265)',
  platform: 'win32',
  arch: 'x64',
};

const LOW_SPEC_CLIENT: ClientHardwareSnapshot = {
  logicalCores: 4,
  deviceMemoryGb: 4,
  devicePixelRatio: 1,
  webglRenderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))',
  webglVendor: 'Google Inc.',
  isSoftwareGpu: true,
  maxTextureSize: 4096,
  supportsOffscreenCanvas: true,
  supportsWebCodecs: false,
};

const LOW_SPEC_HOST: HostHardwareSnapshot = {
  cpuCores: 4,
  cpuModel: 'Intel Core i3',
  totalRamGb: 4,
  freeRamGb: 1.1,
  freeTempDiskGb: 5.5,
  gpuAvailable: false,
  gpuBackend: 'cpu',
  gpuLabel: 'CPU Software',
  platform: 'linux',
  arch: 'x64',
};

test('isSoftwareWebglRenderer distinguishes SwiftShader/llvmpipe from discrete GPUs', () => {
  assert.equal(isSoftwareWebglRenderer('Google SwiftShader'), true);
  assert.equal(isSoftwareWebglRenderer('llvmpipe (LLVM 15.0.7, 256 bits)'), true);
  assert.equal(isSoftwareWebglRenderer('Microsoft Basic Render Driver'), true);
  assert.equal(isSoftwareWebglRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 4080)'), false);
  assert.equal(isSoftwareWebglRenderer('Apple M3 Max'), false);
  assert.equal(isSoftwareWebglRenderer(null), false);
});

test('evaluateSystemHardwareOptimization unlocks Workstation Max on high-spec NVENC PC', () => {
  const report = evaluateSystemHardwareOptimization(WORKSTATION_CLIENT, WORKSTATION_HOST, 1000);
  assert.equal(report.tier, 'workstation');
  assert.equal(report.configPatch.gpuPerformanceProfile, 'performance');
  assert.equal(report.configPatch.exportGpuAcceleration, true);
  assert.equal(report.configPatch.exportSafeMode, false);
  assert.equal(report.effectiveCpuCores, 16);
  assert.equal(report.effectiveRamGb, 64);
  assert.ok(report.performanceScore >= 90);
  assert.ok(report.recommendedWorkers >= 4);
  assert.ok(report.optimizationsApplied.length >= 3);
});

test('evaluateSystemHardwareOptimization selects Balanced Studio on mid-range 8-core laptop', () => {
  const report = evaluateSystemHardwareOptimization(BALANCED_CLIENT, BALANCED_HOST, 2000);
  assert.equal(report.tier, 'balanced');
  assert.equal(report.configPatch.gpuPerformanceProfile, 'balanced');
  assert.equal(report.configPatch.exportGpuAcceleration, true);
  assert.equal(report.configPatch.exportSafeMode, false);
  assert.equal(report.previewMaxLongEdge, 1280);
  assert.ok(report.performanceScore >= 50 && report.performanceScore < 90);
});

test('evaluateSystemHardwareOptimization arms Eco + Safe Export on low-RAM / SwiftShader machine', () => {
  const report = evaluateSystemHardwareOptimization(LOW_SPEC_CLIENT, LOW_SPEC_HOST, 3000);
  assert.equal(report.tier, 'eco');
  assert.equal(report.configPatch.gpuPerformanceProfile, 'eco');
  assert.equal(report.configPatch.exportGpuAcceleration, false);
  assert.equal(report.configPatch.exportSafeMode, true);
  assert.equal(report.configPatch.exportSafeModeMaxRes, '720p');
  assert.equal(report.recommendedWorkers, 1);
  assert.ok(
    report.optimizationsApplied.some((msg) => msg.includes('Low temporary disk space')),
    'should warn about low temp disk headroom'
  );
});

test('applyHardwareOptimizationToConfig updates performance settings while preserving creative settings', () => {
  const report = evaluateSystemHardwareOptimization(WORKSTATION_CLIENT, WORKSTATION_HOST, 1000);
  const base = {
    ...DEFAULT_STUDIO_CONFIG,
    trackTitle: 'Neon Horizon',
    template: 'cyber-grid' as const,
    gpuPerformanceProfile: 'eco' as const,
    exportSafeMode: true,
  };
  const updated = applyHardwareOptimizationToConfig(base, report);
  assert.equal(updated.gpuPerformanceProfile, 'performance');
  assert.equal(updated.exportGpuAcceleration, true);
  assert.equal(updated.exportSafeMode, false);
  // Creative settings preserved
  assert.equal(updated.trackTitle, 'Neon Horizon');
  assert.equal(updated.template, 'cyber-grid');
});
