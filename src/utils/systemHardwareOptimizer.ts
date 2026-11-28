import type {
  GpuPerformanceProfile,
  SafeModeResolutionCap,
  VisualizerConfig,
} from '../types';
import { getGpuProfileSpec } from './gpuResourceOptimizer';

export interface HostHardwareSnapshot {
  cpuCores: number;
  cpuModel: string;
  totalRamGb: number;
  freeRamGb: number;
  freeTempDiskGb: number | null;
  gpuAvailable: boolean;
  gpuBackend: string;
  gpuLabel: string;
  platform: string;
  arch: string;
}

export interface ClientHardwareSnapshot {
  logicalCores: number;
  deviceMemoryGb: number | null;
  devicePixelRatio: number;
  webglRenderer: string | null;
  webglVendor: string | null;
  isSoftwareGpu: boolean;
  maxTextureSize: number | null;
  supportsOffscreenCanvas: boolean;
  supportsWebCodecs: boolean;
}

export type SystemPerformanceTier = 'workstation' | 'balanced' | 'eco';

export interface SystemOptimizationConfigPatch {
  gpuPerformanceProfile: GpuPerformanceProfile;
  exportGpuAcceleration: boolean;
  exportSafeMode: boolean;
  exportSafeModeMaxRes: SafeModeResolutionCap;
}

export interface SystemHardwareReport {
  scannedAt: number;
  tier: SystemPerformanceTier;
  tierLabel: string;
  performanceScore: number; // 0..100
  effectiveCpuCores: number;
  effectiveRamGb: number | null;
  freeRamGb: number | null;
  freeTempDiskGb: number | null;
  cpuModel: string;
  gpuRendererLabel: string;
  videoEncoderLabel: string;
  hasHardwareVideoEncoder: boolean;
  isSoftwareGpu: boolean;
  recommendedWorkers: number;
  previewMaxLongEdge: number;
  previewTargetFps: number;
  configPatch: SystemOptimizationConfigPatch;
  optimizationsApplied: string[];
  summary: string;
  host: HostHardwareSnapshot | null;
  client: ClientHardwareSnapshot;
}

const SOFTWARE_GPU_REGEX =
  /swiftshader|llvmpipe|softpipe|software|microsoft basic render|mesa offscreen|angle \(google|cpu rasterizer/i;

const MANUAL_OVERRIDE_STORAGE_KEY = 'trgvc_hardware_auto_opt_manual_override_v1';

export function isSoftwareWebglRenderer(renderer: string | null | undefined): boolean {
  if (!renderer) return false;
  return SOFTWARE_GPU_REGEX.test(renderer);
}

/**
 * Pure deterministic hardware evaluator that combines host PC resources (CPU, RAM,
 * GPU video encoder, temp disk space) and browser WebGL/hardware telemetry to compute
 * the optimal runtime performance configuration.
 */
export function evaluateSystemHardwareOptimization(
  client: ClientHardwareSnapshot,
  host: HostHardwareSnapshot | null,
  scannedAt = Date.now()
): SystemHardwareReport {
  const effectiveCpuCores = Math.max(
    1,
    Math.round(host?.cpuCores && host.cpuCores > 0 ? host.cpuCores : client.logicalCores || 4)
  );
  const effectiveRamGb =
    host && Number.isFinite(host.totalRamGb) && host.totalRamGb > 0
      ? Number(host.totalRamGb.toFixed(1))
      : client.deviceMemoryGb !== null && Number.isFinite(client.deviceMemoryGb)
        ? Number(client.deviceMemoryGb.toFixed(1))
        : null;
  const freeRamGb =
    host && Number.isFinite(host.freeRamGb) && host.freeRamGb >= 0
      ? Number(host.freeRamGb.toFixed(1))
      : null;
  const freeTempDiskGb =
    host && typeof host.freeTempDiskGb === 'number' && Number.isFinite(host.freeTempDiskGb)
      ? Number(host.freeTempDiskGb.toFixed(1))
      : null;

  const isSoftwareGpu = client.isSoftwareGpu || isSoftwareWebglRenderer(client.webglRenderer);
  const hasHardwareVideoEncoder = Boolean(host?.gpuAvailable && host.gpuBackend !== 'cpu');

  // Score components (0..100)
  let score = 0;
  // CPU score (up to 35)
  if (effectiveCpuCores >= 16) score += 35;
  else if (effectiveCpuCores >= 12) score += 30;
  else if (effectiveCpuCores >= 8) score += 24;
  else if (effectiveCpuCores >= 6) score += 18;
  else if (effectiveCpuCores >= 4) score += 12;
  else score += 6;

  // RAM score (up to 30)
  if (effectiveRamGb === null) score += 16;
  else if (effectiveRamGb >= 32) score += 30;
  else if (effectiveRamGb >= 16) score += 24;
  else if (effectiveRamGb >= 8) score += 16;
  else if (effectiveRamGb >= 6) score += 10;
  else score += 5;

  // Live GPU / WebGL score (up to 20)
  if (!isSoftwareGpu) {
    score += client.maxTextureSize && client.maxTextureSize >= 16384 ? 20 : 16;
  } else {
    score += 3;
  }

  // Hardware video encoder score (up to 15)
  if (hasHardwareVideoEncoder) {
    score += 15;
  } else if (client.supportsWebCodecs) {
    score += 7;
  } else {
    score += 3;
  }

  // Penalize low free memory pressure (< 2 GB free)
  if (freeRamGb !== null && freeRamGb < 2) {
    score = Math.max(15, score - 18);
  }

  const performanceScore = Math.max(0, Math.min(100, Math.round(score)));

  let tier: SystemPerformanceTier;
  let gpuPerformanceProfile: GpuPerformanceProfile;
  let exportSafeMode: boolean;
  let exportSafeModeMaxRes: SafeModeResolutionCap;

  const severeConstraint =
    isSoftwareGpu ||
    effectiveCpuCores <= 4 ||
    (effectiveRamGb !== null && effectiveRamGb <= 4) ||
    (freeRamGb !== null && freeRamGb < 1.5);

  const workstationReady =
    !isSoftwareGpu &&
    effectiveCpuCores >= 10 &&
    (effectiveRamGb === null || effectiveRamGb >= 16) &&
    (freeRamGb === null || freeRamGb >= 4) &&
    (hasHardwareVideoEncoder || effectiveCpuCores >= 12);

  if (severeConstraint) {
    tier = 'eco';
    gpuPerformanceProfile = 'eco';
    exportSafeMode = true;
    exportSafeModeMaxRes =
      effectiveRamGb !== null && effectiveRamGb <= 4 ? '720p' : '1080p';
  } else if (workstationReady) {
    tier = 'workstation';
    gpuPerformanceProfile = 'performance';
    exportSafeMode = false;
    exportSafeModeMaxRes = '1080p';
  } else {
    tier = 'balanced';
    gpuPerformanceProfile = 'balanced';
    exportSafeMode = false;
    exportSafeModeMaxRes = '1080p';
  }

  const exportGpuAcceleration: boolean = hasHardwareVideoEncoder || !isSoftwareGpu;

  const recommendedWorkers =
    tier === 'eco'
      ? 1
      : tier === 'workstation'
        ? Math.max(2, Math.min(6, Math.floor(effectiveCpuCores / 2)))
        : Math.max(2, Math.min(4, Math.floor(effectiveCpuCores / 2)));

  const gpuSpec = getGpuProfileSpec(gpuPerformanceProfile);
  const tierLabel =
    tier === 'workstation'
      ? 'Workstation Max'
      : tier === 'balanced'
        ? 'Balanced Studio'
        : 'Eco / Low-VRAM';

  const rawHostModel = host?.cpuModel?.trim() || '';
  const cpuModel =
    rawHostModel && !/^unknown$/i.test(rawHostModel)
      ? rawHostModel
      : `${effectiveCpuCores}-Thread ${host?.arch || 'System'} Processor`;
  const gpuRendererLabel = client.webglRenderer
    ? client.webglRenderer.replace(/^ANGLE \((.+)\)$/i, '$1').slice(0, 72)
    : isSoftwareGpu
      ? 'Software Rasterizer'
      : 'Standard WebGL GPU';
  const videoEncoderLabel = host?.gpuLabel || (hasHardwareVideoEncoder ? 'Hardware GPU Encoder' : 'CPU x264 / x265');

  const optimizationsApplied: string[] = [
    `Live canvas preview tuned to ${gpuSpec.label} (${gpuSpec.previewMaxLongEdge}p max, ${gpuSpec.activeFpsCap} fps, ${gpuSpec.maxCanvasDpr}× DPR cap).`,
    hasHardwareVideoEncoder
      ? `Hardware video encoder (${videoEncoderLabel}) enabled for accelerated exports & H.264 proxies.`
      : isSoftwareGpu
        ? 'Software GPU detected — bypassed live heavy bloom/motion-blur passes and routed encoder to CPU.'
        : 'Adaptive auto video encoder active with balanced GPU fill-rate (~55% lower live load).',
    exportSafeMode
      ? `Safe Export Mode armed (${exportSafeModeMaxRes} cap) to protect system memory and prevent crashes.`
      : `Full-resolution export pipeline unlocked with ${recommendedWorkers} parallel render worker${recommendedWorkers > 1 ? 's' : ''}.`,
  ];

  if (freeTempDiskGb !== null && freeTempDiskGb < 8) {
    optimizationsApplied.push(
      `Low temporary disk space (${freeTempDiskGb} GB free) — prefer Desktop Zero-Copy for very large raw video files.`
    );
  }

  const ramText = effectiveRamGb !== null ? `${effectiveRamGb} GB RAM` : 'System RAM';
  const summary = `Auto-optimized for ${effectiveCpuCores} threads · ${ramText} → ${tierLabel} (${gpuSpec.shortLabel})`;

  return {
    scannedAt,
    tier,
    tierLabel,
    performanceScore,
    effectiveCpuCores,
    effectiveRamGb,
    freeRamGb,
    freeTempDiskGb,
    cpuModel,
    gpuRendererLabel,
    videoEncoderLabel,
    hasHardwareVideoEncoder,
    isSoftwareGpu,
    recommendedWorkers,
    previewMaxLongEdge: gpuSpec.previewMaxLongEdge,
    previewTargetFps: gpuSpec.activeFpsCap,
    configPatch: {
      gpuPerformanceProfile,
      exportGpuAcceleration,
      exportSafeMode,
      exportSafeModeMaxRes,
    },
    optimizationsApplied,
    summary,
    host,
    client,
  };
}

/**
 * Applies a computed hardware optimization patch onto VisualizerConfig without
 * mutating creative user settings (template, palette, lyrics, track metadata).
 */
export function applyHardwareOptimizationToConfig(
  current: VisualizerConfig,
  report: SystemHardwareReport
): VisualizerConfig {
  return {
    ...current,
    gpuPerformanceProfile: report.configPatch.gpuPerformanceProfile,
    exportGpuAcceleration: report.configPatch.exportGpuAcceleration,
    exportSafeMode: report.configPatch.exportSafeMode,
    exportSafeModeMaxRes: report.configPatch.exportSafeModeMaxRes,
  };
}

/**
 * Safely probes browser-side CPU, memory, WebGL GPU renderer, and capability flags.
 * Immediately destroys the temporary WebGL context so it consumes zero GPU memory.
 */
export function detectClientHardwareSnapshot(): ClientHardwareSnapshot {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const logicalCores =
    nav && typeof nav.hardwareConcurrency === 'number' && Number.isFinite(nav.hardwareConcurrency)
      ? Math.max(1, Math.round(nav.hardwareConcurrency))
      : 4;
  const rawMem =
    nav && 'deviceMemory' in nav
      ? Number((nav as Navigator & { deviceMemory?: number }).deviceMemory)
      : NaN;
  const deviceMemoryGb = Number.isFinite(rawMem) && rawMem > 0 ? rawMem : null;
  const devicePixelRatio =
    typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0
      ? window.devicePixelRatio
      : 1;

  let webglRenderer: string | null = null;
  let webglVendor: string | null = null;
  let maxTextureSize: number | null = null;

  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const gl =
        (canvas.getContext('webgl2', { powerPreference: 'high-performance' }) as WebGL2RenderingContext | null) ||
        (canvas.getContext('webgl', { powerPreference: 'high-performance' }) as WebGLRenderingContext | null);
      if (gl) {
        const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
        if (debugExt) {
          const r = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
          const v = gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL);
          if (typeof r === 'string' && r.trim()) webglRenderer = r.trim();
          if (typeof v === 'string' && v.trim()) webglVendor = v.trim();
        }
        if (!webglRenderer) {
          const fallbackR = gl.getParameter(gl.RENDERER);
          if (typeof fallbackR === 'string' && fallbackR.trim()) webglRenderer = fallbackR.trim();
        }
        const tex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
        if (typeof tex === 'number' && Number.isFinite(tex) && tex > 0) {
          maxTextureSize = tex;
        }
        const loseCtx = gl.getExtension('WEBGL_lose_context');
        loseCtx?.loseContext();
      }
      canvas.width = 0;
      canvas.height = 0;
    } catch {
      // Ignore WebGL probe failures in locked-down browsers
    }
  }

  return {
    logicalCores,
    deviceMemoryGb,
    devicePixelRatio,
    webglRenderer,
    webglVendor,
    isSoftwareGpu: isSoftwareWebglRenderer(webglRenderer),
    maxTextureSize,
    supportsOffscreenCanvas: typeof OffscreenCanvas !== 'undefined',
    supportsWebCodecs:
      typeof window !== 'undefined' &&
      'VideoEncoder' in window &&
      'VideoFrame' in window,
  };
}

export async function fetchHostHardwareSnapshot(
  forceRefresh = false
): Promise<HostHardwareSnapshot | null> {
  if (typeof fetch === 'undefined') return null;
  try {
    const url = forceRefresh ? '/api/system/hardware?refresh=1' : '/api/system/hardware';
    const resp = await fetch(url, { cache: 'no-store' });
    if (!resp.ok) return null;
    const data = (await resp.json()) as Partial<HostHardwareSnapshot>;
    if (!data || typeof data.cpuCores !== 'number') return null;
    return {
      cpuCores: Math.max(1, Math.round(data.cpuCores)),
      cpuModel: typeof data.cpuModel === 'string' ? data.cpuModel : 'Host CPU',
      totalRamGb: typeof data.totalRamGb === 'number' ? data.totalRamGb : 0,
      freeRamGb: typeof data.freeRamGb === 'number' ? data.freeRamGb : 0,
      freeTempDiskGb:
        typeof data.freeTempDiskGb === 'number' ? data.freeTempDiskGb : null,
      gpuAvailable: Boolean(data.gpuAvailable),
      gpuBackend: typeof data.gpuBackend === 'string' ? data.gpuBackend : 'cpu',
      gpuLabel: typeof data.gpuLabel === 'string' ? data.gpuLabel : 'CPU Software',
      platform: typeof data.platform === 'string' ? data.platform : 'unknown',
      arch: typeof data.arch === 'string' ? data.arch : 'unknown',
    };
  } catch {
    return null;
  }
}

export function hasManualGpuProfileOverride(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(MANUAL_OVERRIDE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setManualGpuProfileOverride(isManual: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (isManual) {
      window.localStorage.setItem(MANUAL_OVERRIDE_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(MANUAL_OVERRIDE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / private-mode errors
  }
}
