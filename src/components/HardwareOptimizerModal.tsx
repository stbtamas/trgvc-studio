import { Cpu, Gauge, HardDrive, MemoryStick, RefreshCw, ShieldCheck, Sparkles, X, Zap } from 'lucide-react';
import type { GpuPerformanceProfile } from '../types';
import { GPU_PERFORMANCE_PROFILES } from '../utils/gpuResourceOptimizer';
import type { SystemHardwareReport } from '../utils/systemHardwareOptimizer';

interface HardwareOptimizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: SystemHardwareReport | null;
  isScanning: boolean;
  activeGpuProfile: GpuPerformanceProfile;
  isAutoManaged: boolean;
  onRescanAndOptimize: () => void;
  onSelectManualProfile: (profile: GpuPerformanceProfile) => void;
}

export function HardwareOptimizerModal({
  isOpen,
  onClose,
  report,
  isScanning,
  activeGpuProfile,
  isAutoManaged,
  onRescanAndOptimize,
  onSelectManualProfile,
}: HardwareOptimizerModalProps) {
  if (!isOpen) return null;

  const score = report?.performanceScore ?? 0;
  const scoreColorClass =
    score >= 80
      ? 'bg-emerald-500'
      : score >= 50
        ? 'bg-[var(--studio-accent)]'
        : 'bg-amber-500';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PC Hardware & Performance Optimizer"
      data-testid="hardware-optimizer-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--studio-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--studio-accent)]/15 border border-[var(--studio-accent)]/35 flex items-center justify-center shrink-0">
              <Gauge className="w-4 h-4 text-[var(--studio-accent)]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--studio-ink)] truncate">
                PC Hardware &amp; Performance Optimizer
              </h2>
              <p className="text-[11px] text-[var(--studio-ink-muted)]">
                Auto-tunes preview resolution, GPU fill-rate, and export workers on startup.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close hardware optimizer"
            className="p-1.5 rounded-lg text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-elevated)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[72vh] overflow-y-auto studio-scroll">
          {/* Performance Tier & Score */}
          <div className="rounded-xl bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                <span className="text-xs font-semibold text-[var(--studio-ink)]">
                  {report ? report.tierLabel : 'Scanning PC hardware...'}
                </span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--studio-elevated)] text-[var(--studio-ink-muted)]">
                  {isAutoManaged ? 'Auto-Tuned' : 'Manual Profile'}
                </span>
              </div>
              <span
                data-testid="hardware-perf-score"
                className="font-mono text-xs font-semibold text-[var(--studio-ink)] tabular-nums"
              >
                {report ? `${report.performanceScore} / 100` : '—'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-[var(--studio-elevated)] overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${scoreColorClass}`}
                style={{ width: `${score}%` }}
              />
            </div>
            {report && (
              <p className="mt-2 text-[11px] text-[var(--studio-ink-muted)]">
                {report.summary}
              </p>
            )}
          </div>

          {/* Detected Hardware Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-[var(--studio-elevated)]/45 border border-[var(--studio-border)] p-3">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--studio-ink-muted)] mb-1">
                <Cpu className="w-3 h-3 text-[var(--studio-accent)]" aria-hidden="true" />
                Processor
              </div>
              <div className="text-xs font-semibold text-[var(--studio-ink)] tabular-nums">
                {report ? `${report.effectiveCpuCores} Logical Threads` : 'Detecting...'}
              </div>
              <div className="text-[11px] text-[var(--studio-ink-muted)] truncate mt-0.5">
                {report?.cpuModel ?? '—'}
              </div>
            </div>

            <div className="rounded-xl bg-[var(--studio-elevated)]/45 border border-[var(--studio-border)] p-3">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--studio-ink-muted)] mb-1">
                <MemoryStick className="w-3 h-3 text-[var(--studio-accent)]" aria-hidden="true" />
                System Memory
              </div>
              <div className="text-xs font-semibold text-[var(--studio-ink)] tabular-nums">
                {report?.effectiveRamGb != null ? `${report.effectiveRamGb} GB RAM` : 'Browser-managed'}
              </div>
              <div className="text-[11px] text-[var(--studio-ink-muted)] tabular-nums mt-0.5">
                {report?.freeRamGb != null
                  ? `${report.freeRamGb} GB currently available`
                  : 'Automatic memory protection'}
              </div>
            </div>

            <div className="rounded-xl bg-[var(--studio-elevated)]/45 border border-[var(--studio-border)] p-3">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--studio-ink-muted)] mb-1">
                <Zap className="w-3 h-3 text-[var(--studio-accent)]" aria-hidden="true" />
                GPU &amp; Video Encoder
              </div>
              <div className="text-xs font-semibold text-[var(--studio-ink)] truncate">
                {report?.videoEncoderLabel ?? 'Probing encoder...'}
              </div>
              <div className="text-[11px] text-[var(--studio-ink-muted)] truncate mt-0.5">
                {report?.gpuRendererLabel ?? '—'}
              </div>
            </div>

            <div className="rounded-xl bg-[var(--studio-elevated)]/45 border border-[var(--studio-border)] p-3">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--studio-ink-muted)] mb-1">
                <HardDrive className="w-3 h-3 text-[var(--studio-accent)]" aria-hidden="true" />
                Scratch Disk &amp; Workers
              </div>
              <div className="text-xs font-semibold text-[var(--studio-ink)] tabular-nums">
                {report?.freeTempDiskGb != null
                  ? `${report.freeTempDiskGb} GB Free Temp`
                  : 'Local Disk Ready'}
              </div>
              <div className="text-[11px] text-[var(--studio-ink-muted)] tabular-nums mt-0.5">
                {report
                  ? `${report.recommendedWorkers} render worker${report.recommendedWorkers > 1 ? 's' : ''} · ${report.previewMaxLongEdge}p @ ${report.previewTargetFps}fps`
                  : '—'}
              </div>
            </div>
          </div>

          {/* Active Optimizations */}
          {report && report.optimizationsApplied.length > 0 && (
            <div className="rounded-xl bg-[var(--studio-bg)] border border-[var(--studio-border)] p-3.5">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--studio-ink-muted)] mb-2">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                Applied Studio Optimizations
              </div>
              <ul className="space-y-1.5 text-[11.5px] text-[var(--studio-ink-secondary)]">
                {report.optimizationsApplied.map((line, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-[var(--studio-accent)] shrink-0" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Profile Switcher */}
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--studio-ink-muted)] mb-2">
              Performance Profile
            </div>
            <div className="grid grid-cols-3 gap-2">
              {GPU_PERFORMANCE_PROFILES.map((prof) => {
                const active = activeGpuProfile === prof.id;
                const recommended = report?.configPatch.gpuPerformanceProfile === prof.id;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    data-testid={`hardware-profile-${prof.id}`}
                    aria-pressed={active}
                    onClick={() => onSelectManualProfile(prof.id)}
                    className={`rounded-lg p-2.5 text-left border transition-colors ${
                      active
                        ? 'bg-[var(--studio-accent)]/14 border-[var(--studio-accent)]/55 text-[var(--studio-ink)]'
                        : 'bg-[var(--studio-elevated)]/40 border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:border-[var(--studio-border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold">{prof.shortLabel}</span>
                      {recommended && (
                        <span className="font-mono text-[9px] uppercase text-[var(--studio-accent)]">
                          Best
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[10px] text-[var(--studio-ink-muted)] mt-0.5">
                      {prof.previewMaxLongEdge}p · {prof.activeFpsCap}fps
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-3">
          <button
            type="button"
            data-testid="hardware-rescan-optimize-btn"
            disabled={isScanning}
            onClick={onRescanAndOptimize}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--studio-accent)] text-white text-xs font-medium hover:brightness-110 disabled:opacity-60 transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isScanning ? 'Scanning Hardware...' : 'Re-Scan & Auto-Optimize'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-elevated)] transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
