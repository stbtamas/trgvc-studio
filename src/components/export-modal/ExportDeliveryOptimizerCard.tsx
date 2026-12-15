import { useMemo } from 'react';
import { Sliders, Zap } from 'lucide-react';
import type { ExportFps, ExportResolutionId, ExportVideoFormatId } from '../../types';
import {
  planHardwareEncodingOptimization,
  VIDEO_DELIVERY_PROFILES,
} from '../../utils/audioVideoProEngine';
import { solveBitrateForTargetSize } from '../../utils/exportOptimizer';

export interface ExportDeliveryOptimizerCardProps {
  isBusy: boolean;
  showAvOptimizer: boolean;
  onToggleShowAvOptimizer: () => void;
  clipStart: number;
  clipEnd: number;
  exportTargetMb: number;
  onChangeExportTargetMb: (mb: number) => void;
  dimensions: { width: number; height: number };
  exportFps: ExportFps;
  hasWebCodecs: boolean;
  hasServerGpu: boolean;
  onChangeResolution: (res: ExportResolutionId) => void;
  onChangeFps: (fps: ExportFps) => void;
  onChangeVideoFormat: (fmt: ExportVideoFormatId) => void;
}

const QUICK_DELIVERY_IDS = [
  'yt-4k60',
  'yt-1080p60',
  'tiktok-hd60',
  'discord-10mb',
  'discord-50mb',
  'broadcast-rec709',
] as const;

export function ExportDeliveryOptimizerCard({
  isBusy,
  showAvOptimizer,
  onToggleShowAvOptimizer,
  clipStart,
  clipEnd,
  exportTargetMb,
  onChangeExportTargetMb,
  dimensions,
  exportFps,
  hasWebCodecs,
  hasServerGpu,
  onChangeResolution,
  onChangeFps,
  onChangeVideoFormat,
}: ExportDeliveryOptimizerCardProps) {
  const clipLenSec = Math.max(1, clipEnd - clipStart);
  const sizePlan = useMemo(
    () =>
      showAvOptimizer
        ? solveBitrateForTargetSize({
            targetMb: exportTargetMb,
            durationSec: clipLenSec,
            fps: exportFps,
          })
        : null,
    [showAvOptimizer, exportTargetMb, clipLenSec, exportFps]
  );
  const hwPlan = useMemo(
    () =>
      showAvOptimizer
        ? planHardwareEncodingOptimization({
            width: dimensions.width,
            height: dimensions.height,
            fps: exportFps,
            cpuCores: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8,
            hasWebCodecs,
            hasServerGpu,
            darkBackground: true,
          })
        : null,
    [showAvOptimizer, dimensions.width, dimensions.height, exportFps, hasWebCodecs, hasServerGpu]
  );

  return (
    <div
      data-testid="export-av-optimizer-card"
      className="p-2.5 rounded-md border border-[rgba(234,241,255,0.1)] bg-[var(--studio-bg)] space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f5f5f8]">
          <Sliders className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <span>Delivery Presets &amp; Size Solver</span>
        </div>
        <button
          type="button"
          data-testid="export-av-optimizer-toggle"
          disabled={isBusy}
          onClick={onToggleShowAvOptimizer}
          className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#141821] hover:bg-[#1c2333] border border-[rgba(234,241,255,0.14)] text-[var(--studio-accent-strong)] transition-colors"
        >
          {showAvOptimizer ? 'Hide' : 'Open'}
        </button>
      </div>

      {showAvOptimizer && sizePlan && hwPlan && (
        <div
          data-testid="export-av-optimizer-body"
          className="space-y-2 pt-2 border-t border-[rgba(234,241,255,0.09)]"
        >
          <div className="grid grid-cols-3 gap-1">
            {QUICK_DELIVERY_IDS.map((id) => {
              const prof = VIDEO_DELIVERY_PROFILES.find((p) => p.id === id);
              if (!prof) return null;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={isBusy}
                  data-testid={`export-quick-delivery-${id}`}
                  onClick={() => {
                    onChangeResolution(prof.exportResolution);
                    onChangeFps(prof.exportFps);
                    if (prof.codec === 'hevc') onChangeVideoFormat('mp4-hevc');
                    else if (prof.codec === 'vp9') onChangeVideoFormat('webm-vp9');
                    else onChangeVideoFormat('mp4-h264');
                    if (prof.maxFileMb) onChangeExportTargetMb(prof.maxFileMb);
                  }}
                  className="px-1.5 py-1 rounded bg-[#0c101a] hover:bg-[#141b2c] border border-[rgba(234,241,255,0.1)] hover:border-[var(--studio-accent)]/45 text-left transition-colors"
                >
                  <div className="text-[10.5px] font-medium text-[#f5f5f8] truncate">
                    {prof.name}
                  </div>
                  <div className="text-[9px] font-mono text-[#8d96aa] truncate">
                    {prof.exportResolution.toUpperCase()} · {prof.exportFps}fps
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-2 rounded bg-[#0b0e16] border border-[rgba(234,241,255,0.09)] space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] font-mono uppercase text-[#8d96aa]">
                Size Cap ({Math.round(clipLenSec)}s)
              </span>
              <div className="flex items-center gap-1">
                {[10, 25, 50, 100].map((mb) => (
                  <button
                    key={mb}
                    type="button"
                    onClick={() => onChangeExportTargetMb(mb)}
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono border ${
                      exportTargetMb === mb
                        ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)]/50 text-[var(--studio-accent-strong)]'
                        : 'bg-[#111521] border-[rgba(234,241,255,0.1)] text-[#98a1b5]'
                    }`}
                  >
                    {mb}MB
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums text-[#cbd3e3]">
              <span>
                <strong className="text-[var(--studio-accent-strong)]">{sizePlan.videoBitrateMbps} Mbps</strong> ·{' '}
                <strong className="text-[#f5f5f8]">
                  {sizePlan.recommendedResolution.toUpperCase()} {sizePlan.recommendedFps}p
                </strong>
              </span>
              <button
                type="button"
                disabled={isBusy}
                data-testid="export-av-apply-size-btn"
                onClick={() => {
                  onChangeResolution(sizePlan.recommendedResolution);
                  onChangeFps(sizePlan.recommendedFps);
                }}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--studio-accent)] hover:bg-[#3a8ff2] text-white text-[9.5px] font-sans font-semibold transition-colors shrink-0"
              >
                <Zap className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Apply</span>
              </button>
            </div>
            <p className="text-[9.5px] text-[#8d96aa] leading-snug">
              Advisor: {hwPlan.recommendedWorkers}w · {hwPlan.ringBufferFrames}f buffer (~
              {hwPlan.estimatedFrameMemoryMb} MB) · Thermal: {hwPlan.thermalRisk}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
