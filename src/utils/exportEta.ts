import type {
  ExportAudioFormatId,
  ExportStreamMode,
  ExportVideoFormatId,
} from '../types';
import { getAudioFormatSpec, getVideoFormatSpec } from './exportFormats';

export type ExportEtaPhase = 'idle' | 'upscaling' | 'rendering' | 'encoding' | 'done' | 'error';

export interface ExportTimingEstimateInput {
  totalFrames: number;
  width: number;
  height: number;
  gpuAccelerated: boolean;
  hasWebCodecs?: boolean;
  hasServerGpu?: boolean;
  streamMode?: ExportStreamMode;
  videoFormat?: ExportVideoFormatId;
  audioFormat?: ExportAudioFormatId;
  clipDurationSec?: number;
  hasAudioMastering?: boolean;
  aiUpscaleExtraSec?: number;
}

export interface ExportTimingEstimate {
  estimatedUpscaleSec?: number;
  estimatedRenderSec: number;
  estimatedEncodeSec: number;
  estimatedTotalSec: number;
  upscaleWeight?: number;
  renderWeight: number;
  encodeWeight: number;
  pipelineLabel: string;
}

export interface LiveExportProgressInput {
  status: ExportEtaPhase;
  currentFrame: number;
  totalFrames: number;
  elapsedRenderSec: number;
  elapsedEncodeSec: number;
  estimate: ExportTimingEstimate;
  upscaleCompleted?: number;
  upscaleTotal?: number;
}

export interface LiveExportProgressState {
  progressPct: number;
  remainingSec: number;
  etaLabel: string;
}

/**
 * Estimates total export duration and render/encode phase weights using the user's
 * GPU Acceleration toggle as the primary performance factor, scaled by pixel count and frames.
 */
export function estimateExportTiming(
  input: ExportTimingEstimateInput
): ExportTimingEstimate {
  const safeFrames = Math.max(1, Math.round(Number.isFinite(input.totalFrames) ? input.totalFrames : 1));
  const safeW = Math.max(320, Math.round(Number.isFinite(input.width) ? input.width : 1920));
  const safeH = Math.max(240, Math.round(Number.isFinite(input.height) ? input.height : 1080));
  const pixelScale = Math.max(0.25, (safeW * safeH) / (1920 * 1080));

  const streamMode = input.streamMode ?? 'both';
  if (streamMode === 'audio-only') {
    const audioSpec = getAudioFormatSpec(input.audioFormat ?? 'wav');
    const safeDur = Math.max(1, Number.isFinite(input.clipDurationSec) ? (input.clipDurationSec as number) : 20);
    const masterPenalty = input.hasAudioMastering ? 1.35 : 1.0;
    const speedFactor = Math.max(0.5, audioSpec.speedMultiplier);
    const estimatedEncodeSec = Math.max(0.8, (0.6 + (safeDur / 45) * masterPenalty) / speedFactor);
    const estimatedRenderSec = 0;
    const estimatedTotalSec = Number(estimatedEncodeSec.toFixed(2));
    return {
      estimatedRenderSec,
      estimatedEncodeSec: estimatedTotalSec,
      estimatedTotalSec,
      renderWeight: 0,
      encodeWeight: 1,
      pipelineLabel: `Audio Engine · ${audioSpec.shortLabel}${input.hasAudioMastering ? ' + Master FX' : ''}`,
    };
  }

  const videoSpec = getVideoFormatSpec(input.videoFormat ?? 'mp4-hevc');
  const formatSpeed = Math.max(0.35, videoSpec.encodeSpeedFactor);
  const canUseWebCodecs = Boolean(input.hasWebCodecs) && videoSpec.supportsWebCodecsCopy;

  const gpuAccelerated = Boolean(input.gpuAccelerated);
  const hasWebCodecs = gpuAccelerated && canUseWebCodecs;
  const hasServerGpu = gpuAccelerated && Boolean(input.hasServerGpu) && videoSpec.id !== 'webm-vp9';
  const silentBoost = streamMode === 'video-only' ? 0.94 : 1.0;

  let renderFpsAtScale: number;
  let estimatedEncodeSec: number;
  let pipelineLabel: string;

  if (gpuAccelerated) {
    if (hasWebCodecs) {
      renderFpsAtScale = 95 / Math.pow(pixelScale, 0.72);
      estimatedEncodeSec = (0.6 + safeFrames / 1200) * silentBoost;
      pipelineLabel = `GPU WebCodecs · ${videoSpec.shortLabel}`;
    } else if (hasServerGpu) {
      renderFpsAtScale = 68 / Math.pow(pixelScale, 0.72);
      // Live NVENC encodes segments concurrently during rendering; post-render phase is tail flush + lossless concat mux
      estimatedEncodeSec = (1.2 + (safeFrames / (850 * formatSpeed))) * silentBoost;
      pipelineLabel = `GPU Canvas + Live NVENC · ${videoSpec.shortLabel}`;
    } else {
      renderFpsAtScale = 52 / Math.pow(pixelScale, 0.74);
      const serverCpuFps = (30 * formatSpeed) / Math.pow(pixelScale, 0.75);
      estimatedEncodeSec = (0.8 + safeFrames / serverCpuFps) * silentBoost;
      pipelineLabel = `GPU Canvas + Live Server · ${videoSpec.shortLabel}`;
    }
  } else {
    renderFpsAtScale = 20 / Math.pow(pixelScale, 0.8);
    const cpuEncodeFps = (16 * formatSpeed) / Math.pow(pixelScale, 0.8);
    estimatedEncodeSec = (0.8 + safeFrames / cpuEncodeFps) * silentBoost;
    pipelineLabel = `CPU Render · ${videoSpec.shortLabel}`;
  }

  const estimatedRenderSec = Math.max(0.4, safeFrames / Math.max(2, renderFpsAtScale));
  const aiUpscaleSec =
    typeof input.aiUpscaleExtraSec === 'number' &&
    Number.isFinite(input.aiUpscaleExtraSec) &&
    input.aiUpscaleExtraSec > 0
      ? Number(input.aiUpscaleExtraSec.toFixed(2))
      : 0;
  const baseVideoTotal = Math.max(0.8, estimatedRenderSec + estimatedEncodeSec);
  const estimatedTotalSec = Number((baseVideoTotal + aiUpscaleSec).toFixed(2));

  const upscaleWeight =
    aiUpscaleSec > 0
      ? Math.min(0.45, Math.max(0.12, Number((aiUpscaleSec / estimatedTotalSec).toFixed(3))))
      : 0;
  const remainingWeight = 1 - upscaleWeight;
  const rawRenderShare = estimatedRenderSec / baseVideoTotal;
  const clampedRenderShare = Math.min(0.92, Math.max(0.35, rawRenderShare));
  const renderWeight = Number((clampedRenderShare * remainingWeight).toFixed(3));
  const encodeWeight = Number((remainingWeight - renderWeight).toFixed(3));

  return {
    ...(aiUpscaleSec > 0 ? { estimatedUpscaleSec: aiUpscaleSec, upscaleWeight } : {}),
    estimatedRenderSec: Number(estimatedRenderSec.toFixed(2)),
    estimatedEncodeSec: Number(estimatedEncodeSec.toFixed(2)),
    estimatedTotalSec,
    renderWeight,
    encodeWeight,
    pipelineLabel: aiUpscaleSec > 0 ? `AI 4K Keyframes + ${pipelineLabel}` : pipelineLabel,
  };
}

export function formatEtaDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '< 1s';
  const rounded = Math.ceil(seconds);
  if (rounded < 60) {
    return `~${rounded}s`;
  }
  const hours = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;
  if (hours > 0) {
    return mins > 0 ? `~${hours}h ${mins}m` : `~${hours}h`;
  }
  return secs > 0 ? `~${mins}m ${secs}s` : `~${mins}m`;
}

/**
 * Verbose human-readable duration explicitly showing seconds, minutes, and hours
 * (e.g. "45 sec", "4 min 12 sec", "1 hr 15 min").
 */
export function formatMinutesHoursDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0 sec';
  const rounded = Math.ceil(seconds);
  if (rounded < 60) {
    return `${rounded} sec`;
  }
  const hours = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;
  if (hours > 0) {
    if (mins > 0) return `${hours} hr ${mins} min`;
    return `${hours} hr`;
  }
  return secs > 0 ? `${mins} min ${secs} sec` : `${mins} min`;
}

/**
 * Formats an elapsed or total clock duration cleanly in mm:ss or hh:mm:ss tabular format.
 */
export function formatElapsedClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatEtaRemaining(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0.5) return '< 1s left';
  return `${formatEtaDuration(seconds)} left`;
}

/**
 * Computes unified export progress (0..100%) and remaining ETA across rendering & encoding phases.
 */
export function computeLiveExportProgress(
  input: LiveExportProgressInput
): LiveExportProgressState {
  const { status, currentFrame, totalFrames, elapsedRenderSec, elapsedEncodeSec, estimate } = input;
  const safeTotal = Math.max(1, Math.round(Number.isFinite(totalFrames) ? totalFrames : 1));
  const safeCurrent = Math.min(safeTotal, Math.max(0, Math.round(Number.isFinite(currentFrame) ? currentFrame : 0)));

  if (status === 'done') {
    return { progressPct: 100, remainingSec: 0, etaLabel: 'Complete' };
  }

  if (status === 'idle' || status === 'error') {
    return {
      progressPct: 0,
      remainingSec: estimate.estimatedTotalSec,
      etaLabel: formatEtaRemaining(estimate.estimatedTotalSec),
    };
  }

  const upscaleWeight = estimate.upscaleWeight ?? 0;

  if (status === 'upscaling') {
    const safeUpTotal = Math.max(1, Math.round(input.upscaleTotal ?? 1));
    const safeUpDone = Math.min(safeUpTotal, Math.max(0, Math.round(input.upscaleCompleted ?? 0)));
    const upRatio = safeUpDone / safeUpTotal;
    const upEst = Math.max(1, estimate.estimatedUpscaleSec ?? safeUpTotal * 8);
    const remainingSec = Math.max(
      0,
      upEst * (1 - upRatio) + estimate.estimatedRenderSec + estimate.estimatedEncodeSec
    );
    const activeWeight = upscaleWeight > 0 ? upscaleWeight : 0.25;
    const progressPct = Math.min(
      Math.max(1, Math.round(activeWeight * 100)),
      Math.max(1, Math.round(upRatio * activeWeight * 100))
    );
    return {
      progressPct,
      remainingSec: Number(remainingSec.toFixed(1)),
      etaLabel: formatEtaRemaining(remainingSec),
    };
  }

  if (status === 'rendering') {
    const frameRatio = safeCurrent / safeTotal;
    const priorSecPerFrame = estimate.estimatedRenderSec / safeTotal;
    let effectiveSecPerFrame = priorSecPerFrame;

    if (safeCurrent >= 4 && Number.isFinite(elapsedRenderSec) && elapsedRenderSec >= 0.25) {
      const observedSecPerFrame = elapsedRenderSec / safeCurrent;
      const blendWeight = Math.min(0.85, frameRatio * 2.5);
      effectiveSecPerFrame =
        priorSecPerFrame * (1 - blendWeight) + observedSecPerFrame * blendWeight;
    }

    const remainingRenderSec = Math.max(0, (safeTotal - safeCurrent) * effectiveSecPerFrame);
    const remainingSec = remainingRenderSec + estimate.estimatedEncodeSec;
    const progressPct = Math.min(
      Math.round((upscaleWeight + estimate.renderWeight) * 100),
      Math.max(
        Math.round(upscaleWeight * 100),
        Math.round((upscaleWeight + frameRatio * estimate.renderWeight) * 100)
      )
    );

    return {
      progressPct,
      remainingSec: Number(remainingSec.toFixed(1)),
      etaLabel: formatEtaRemaining(remainingSec),
    };
  }

  // status === 'encoding'
  const safeEncDuration = Math.max(0.8, estimate.estimatedEncodeSec);
  const safeElapsedEnc = Math.max(0, Number.isFinite(elapsedEncodeSec) ? elapsedEncodeSec : 0);
  const encRatio =
    safeElapsedEnc <= safeEncDuration
      ? (safeElapsedEnc / safeEncDuration) * 0.92
      : 0.92 + 0.06 * (1 - Math.exp(-(safeElapsedEnc - safeEncDuration) / safeEncDuration));
  const clampedEncRatio = Math.min(0.98, Math.max(0, encRatio));

  const progressPct = Math.min(
    99,
    Math.round((upscaleWeight + estimate.renderWeight + clampedEncRatio * estimate.encodeWeight) * 100)
  );
  const remainingSec = Math.max(0, safeEncDuration - safeElapsedEnc);

  return {
    progressPct,
    remainingSec: Number(remainingSec.toFixed(1)),
    etaLabel:
      safeElapsedEnc >= safeEncDuration ? 'Finalizing .mp4...' : formatEtaRemaining(remainingSec),
  };
}
