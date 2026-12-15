import { ShieldCheck } from 'lucide-react';
import {
  MEMORY_GUARD_SENSITIVITY_ORDER,
  MEMORY_GUARD_SENSITIVITY_PROFILES,
  saveGuardSensitivity,
  type LosslessExportResourceBudget,
  type MemoryGuardSensitivity,
  type ServerSystemMemorySnapshot,
} from '../../utils/exportResourceGuard';
import { getOffscreenTextureRegistryStats } from '../../utils/renderPerfCache';
import {
  prepareSafeExportGpuMemory,
  type SafeExportGcReport,
} from '../../utils/safeExportGc';

export interface MemoryGuardPanelProps {
  guardSensitivity: MemoryGuardSensitivity;
  onChangeGuardSensitivity: (level: MemoryGuardSensitivity) => void;
  onForceServerGpuPipeline: () => void;
  resourceBudget: LosslessExportResourceBudget;
  serverMemory: ServerSystemMemorySnapshot | null;
  recoveredFromExportCrash: boolean;
  isBusy: boolean;
  workerRecycleCount: number;
  memoryPauseCount: number;
  lastGcReport: SafeExportGcReport | null;
  onChangeLastGcReport: (report: SafeExportGcReport) => void;
  isPurgingGpuCache: boolean;
  onChangeIsPurgingGpuCache: (purging: boolean) => void;
}

export function MemoryGuardPanel({
  guardSensitivity,
  onChangeGuardSensitivity,
  onForceServerGpuPipeline,
  resourceBudget,
  serverMemory,
  recoveredFromExportCrash,
  isBusy,
  workerRecycleCount,
  memoryPauseCount,
  lastGcReport,
  onChangeLastGcReport,
  isPurgingGpuCache,
  onChangeIsPurgingGpuCache,
}: MemoryGuardPanelProps) {
  const activeGuardProfile = MEMORY_GUARD_SENSITIVITY_PROFILES[guardSensitivity];

  return (
    <div
      data-testid="export-memory-guard-card"
      className="p-2.5 rounded-md border border-emerald-400/25 bg-emerald-500/[0.045] space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f5f5f8] select-none">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>RAM &amp; GPU Memory Guard</span>
        </div>
        <span className="text-[10px] font-mono tabular-nums text-emerald-300/95 shrink-0">
          Limit {resourceBudget.systemRamCeilingPct}% RAM
        </span>
      </div>

      {/* Manual Sensitivity Selector: Aggressive / Standard / Relaxed */}
      <div
        className="grid grid-cols-3 gap-1 bg-[#070a10] p-0.5 rounded border border-[rgba(234,241,255,0.12)]"
        role="radiogroup"
        aria-label="RAM and GPU Memory Guard sensitivity"
      >
        {MEMORY_GUARD_SENSITIVITY_ORDER.map((level) => {
          const prof = MEMORY_GUARD_SENSITIVITY_PROFILES[level];
          const active = guardSensitivity === level;
          return (
            <button
              key={level}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={isBusy}
              data-testid={`export-guard-sensitivity-${level}`}
              title={prof.description}
              onClick={() => {
                onChangeGuardSensitivity(level);
                saveGuardSensitivity(level);
                if (level === 'aggressive') {
                  onForceServerGpuPipeline();
                }
              }}
              className={`py-1 px-1.5 rounded text-[10.5px] font-medium transition-colors whitespace-nowrap disabled:opacity-45 ${
                active
                  ? level === 'aggressive'
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/55'
                    : level === 'standard'
                      ? 'bg-[var(--studio-accent)]/15 text-[#8cecff] border border-[var(--studio-accent)]/50'
                      : 'bg-amber-500/15 text-amber-200 border border-amber-400/45'
                  : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
              }`}
            >
              {prof.label}
            </button>
          );
        })}
      </div>

      <p
        data-testid="export-guard-sensitivity-desc"
        className="text-[10px] text-[#9aa3b5] leading-snug"
      >
        {activeGuardProfile.description}
      </p>

      {/* Live PC System RAM & Hard Ceiling Meter */}
      {serverMemory && (
        <div data-testid="export-memory-guard-meter" className="space-y-1 pt-0.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums">
            <span className="text-[#c5cde0]">
              PC RAM: {(serverMemory.usedMb / 1024).toFixed(1)} /{' '}
              {(serverMemory.totalMb / 1024).toFixed(1)} GB (
              {Math.round(serverMemory.usedRatio * 100)}%)
            </span>
            <span
              className={
                resourceBudget.systemPressureLevel === 'critical'
                  ? 'text-rose-300'
                  : resourceBudget.systemPressureLevel === 'elevated'
                    ? 'text-amber-300'
                    : 'text-emerald-300/90'
              }
            >
              {(serverMemory.freeMb / 1024).toFixed(1)} GB free
            </span>
          </div>
          <div className="relative h-1.5 w-full rounded-full bg-[#090d14] border border-[rgba(234,241,255,0.1)] overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                resourceBudget.systemPressureLevel === 'critical'
                  ? 'bg-rose-400'
                  : resourceBudget.systemPressureLevel === 'elevated'
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
              }`}
              style={{
                width: `${Math.min(100, Math.max(4, Math.round(serverMemory.usedRatio * 100)))}%`,
              }}
            />
            <div
              aria-hidden="true"
              title={`Memory Guard pause ceiling: ${resourceBudget.systemRamCeilingPct}%`}
              className="absolute top-0 bottom-0 w-0.5 bg-[#f5f5f8]/80"
              style={{ left: `${resourceBudget.systemRamCeilingPct}%` }}
            />
          </div>
        </div>
      )}

      {recoveredFromExportCrash && (
        <div
          data-testid="export-crash-recovery-notice"
          className="text-[10px] text-amber-300/95 leading-snug border-l-2 border-amber-400/70 pl-2"
        >
          Crash recovery active: Aggressive Guard &amp; Server GPU/FFmpeg encoder engaged at full requested quality.
        </div>
      )}

      <div
        data-testid="export-memory-guard-budget"
        className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] font-mono tabular-nums text-emerald-300/95"
      >
        <span>
          {resourceBudget.maxWorkers}w · {resourceBudget.ringBufferSize} ring ·{' '}
          {resourceBudget.chunkFrameCount}f burst · {resourceBudget.workerRecycleFrames}f recycle
        </span>
        <span className="shrink-0">
          {isBusy && (workerRecycleCount > 0 || memoryPauseCount > 0)
            ? `Recycled ${workerRecycleCount}×${memoryPauseCount > 0 ? ` · Guard ${memoryPauseCount}×` : ''}`
            : `~${resourceBudget.estimatedPeakBufferMb} MB peak`}
        </span>
      </div>

      <div className="pt-2 border-t border-[var(--studio-border)] flex items-center justify-between gap-2">
        <div
          data-testid="export-gc-status"
          className="text-[10px] text-[var(--studio-ink-muted)] truncate min-w-0 flex-1"
        >
          {lastGcReport ? (
            <span className="text-emerald-300">{lastGcReport.summary}</span>
          ) : (
            (() => {
              const stats = getOffscreenTextureRegistryStats();
              return `GPU GC ready (${stats.textureCount} cached)`;
            })()
          )}
        </div>
        <button
          type="button"
          data-testid="export-purge-gpu-btn"
          disabled={isBusy || isPurgingGpuCache}
          onClick={async () => {
            onChangeIsPurgingGpuCache(true);
            try {
              const report = await prepareSafeExportGpuMemory({ yieldTicks: 2 });
              onChangeLastGcReport(report);
            } finally {
              onChangeIsPurgingGpuCache(false);
            }
          }}
          className="px-2 py-0.5 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[10px] font-medium text-[var(--studio-ink)] disabled:opacity-45 whitespace-nowrap shrink-0 transition-colors"
        >
          {isPurgingGpuCache ? 'Purging...' : 'Purge GPU Cache'}
        </button>
      </div>
    </div>
  );
}
