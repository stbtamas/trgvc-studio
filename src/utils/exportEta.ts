export type ExportEtaPhase = 'idle' | 'rendering' | 'encoding' | 'done' | 'error';

export interface ExportTimingEstimateInput {
  totalFrames: number;
  width: number;
  height: number;
  gpuAccelerated: boolean;
  hasWebCodecs?: boolean;
  hasServerGpu?: boolean;
}

export interface ExportTimingEstimate {
  estimatedRenderSec: number;
  estimatedEncodeSec: number;
  estimatedTotalSec: number;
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

  const gpuAccelerated = Boolean(input.gpuAccelerated);
  const hasWebCodecs = gpuAccelerated && Boolean(input.hasWebCodecs);
  const hasServerGpu = gpuAccelerated && Boolean(input.hasServerGpu);

  let renderFpsAtScale: number;
  let estimatedEncodeSec: number;
  let pipelineLabel: string;

  if (gpuAccelerated) {
    if (hasWebCodecs) {
      renderFpsAtScale = 95 / Math.pow(pixelScale, 0.72);
      estimatedEncodeSec = 0.6 + safeFrames / 1200;
      pipelineLabel = 'GPU WebCodecs + Copy Mux';
    } else if (hasServerGpu) {
      renderFpsAtScale = 52 / Math.pow(pixelScale, 0.75);
      const nvencFps = 105 / Math.pow(pixelScale, 0.6);
      estimatedEncodeSec = 0.6 + safeFrames / nvencFps;
      pipelineLabel = 'GPU Canvas + Hardware NVENC';
    } else {
      renderFpsAtScale = 44 / Math.pow(pixelScale, 0.75);
      const serverCpuFps = 26 / Math.pow(pixelScale, 0.75);
      estimatedEncodeSec = 0.7 + safeFrames / serverCpuFps;
      pipelineLabel = 'GPU Canvas + Server Encode';
    }
  } else {
    renderFpsAtScale = 20 / Math.pow(pixelScale, 0.8);
    const cpuEncodeFps = 16 / Math.pow(pixelScale, 0.8);
    estimatedEncodeSec = 0.8 + safeFrames / cpuEncodeFps;
    pipelineLabel = 'CPU Software Render + libx265';
  }

  const estimatedRenderSec = Math.max(0.4, safeFrames / Math.max(2, renderFpsAtScale));
  const estimatedTotalSec = Math.max(0.8, estimatedRenderSec + estimatedEncodeSec);

  const rawRenderWeight = estimatedRenderSec / estimatedTotalSec;
  const renderWeight = Math.min(0.92, Math.max(0.35, Number(rawRenderWeight.toFixed(3))));
  const encodeWeight = Number((1 - renderWeight).toFixed(3));

  return {
    estimatedRenderSec: Number(estimatedRenderSec.toFixed(2)),
    estimatedEncodeSec: Number(estimatedEncodeSec.toFixed(2)),
    estimatedTotalSec: Number(estimatedTotalSec.toFixed(2)),
    renderWeight,
    encodeWeight,
    pipelineLabel,
  };
}

export function formatEtaDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '< 1s';
  const rounded = Math.ceil(seconds);
  if (rounded < 60) {
    return `~${rounded}s`;
  }
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return secs > 0 ? `~${mins}m ${secs}s` : `~${mins}m`;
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
      Math.round(estimate.renderWeight * 100),
      Math.max(0, Math.round(frameRatio * estimate.renderWeight * 100))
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
    Math.round((estimate.renderWeight + clampedEncRatio * estimate.encodeWeight) * 100)
  );
  const remainingSec = Math.max(0, safeEncDuration - safeElapsedEnc);

  return {
    progressPct,
    remainingSec: Number(remainingSec.toFixed(1)),
    etaLabel:
      safeElapsedEnc >= safeEncDuration ? 'Finalizing .mp4...' : formatEtaRemaining(remainingSec),
  };
}
