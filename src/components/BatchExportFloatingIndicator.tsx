import { CheckCircle2, FolderArchive, Layers, Loader2, Pause, Play, X } from 'lucide-react';
import type { BatchExportController } from '../hooks/useBatchExportQueue';

interface BatchExportFloatingIndicatorProps {
  controller: BatchExportController;
  isModalOpen: boolean;
  onOpenBatchQueue: () => void;
}

/**
 * Compact docked background-queue monitor shown while StudioProToolsModal is closed
 * so users can keep editing in Audio/Video/Picture/AI studios while batch renders run.
 */
export function BatchExportFloatingIndicator({
  controller,
  isModalOpen,
  onOpenBatchQueue,
}: BatchExportFloatingIndicatorProps) {
  const { summary } = controller;
  const shouldShow =
    !isModalOpen &&
    summary.total > 0 &&
    (summary.isRunning || summary.queued > 0 || summary.completed > 0);

  if (!shouldShow) return null;

  return (
    <aside
      role="status"
      aria-label="Background Batch Export Queue"
      data-testid="batch-export-floating-indicator"
      className="fixed bottom-11 right-4 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl p-3 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {summary.isRunning && !summary.isPaused ? (
            <Loader2 className="w-3.5 h-3.5 text-[var(--studio-accent)] animate-spin shrink-0" aria-hidden="true" />
          ) : summary.completed === summary.total && summary.total > 0 ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
          ) : (
            <Layers className="w-3.5 h-3.5 text-[var(--studio-accent)] shrink-0" aria-hidden="true" />
          )}
          <span className="text-xs font-semibold text-[var(--studio-ink)] truncate">
            {summary.isRunning
              ? summary.isPaused
                ? 'Batch Export Paused'
                : 'Background Batch Export'
              : summary.completed === summary.total
                ? 'Batch Export Ready'
                : 'Batch Queue Pending'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {summary.isRunning && (
            <button
              type="button"
              onClick={summary.isPaused ? controller.resumeQueue : controller.pauseQueue}
              aria-label={summary.isPaused ? 'Resume batch export' : 'Pause batch export'}
              className="p-1 rounded text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-elevated)] transition-colors"
            >
              {summary.isPaused ? (
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          {!summary.isRunning && (
            <button
              type="button"
              onClick={controller.clearCompleted}
              aria-label="Dismiss completed batch indicator"
              className="p-1 rounded text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-elevated)] transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
        <span className="truncate max-w-[190px]">
          {summary.activeJobTitle || `${summary.completed}/${summary.total} tracks complete`}
        </span>
        <span>
          {summary.completed}/{summary.total} · {summary.overallProgressPct}%
        </span>
      </div>

      <div className="h-1.5 w-full rounded-full bg-[var(--studio-bg)] overflow-hidden">
        <div
          className={`h-full transition-all duration-200 ${
            summary.completed === summary.total && !summary.isRunning
              ? 'bg-emerald-400'
              : 'bg-[var(--studio-accent)]'
          }`}
          style={{ width: `${summary.overallProgressPct}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          data-testid="floating-open-batch-queue-btn"
          onClick={onOpenBatchQueue}
          className="text-[11px] font-medium text-[var(--studio-accent)] hover:underline whitespace-nowrap"
        >
          Open Batch Queue
        </button>

        {summary.completed > 0 && (
          <button
            type="button"
            onClick={() => void controller.downloadAllCompletedZip()}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
          >
            <FolderArchive className="w-3 h-3" aria-hidden="true" />
            <span>Download ({summary.completed})</span>
          </button>
        )}
      </div>
    </aside>
  );
}
